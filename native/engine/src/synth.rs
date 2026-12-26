use crate::{
    compressor::Compressor,
    platter::{Platters, Turn},
    drums::{Part, Strike, noise, strike},
    dsp::{Biquad, Lean, Shape, lean_rate},
    reverb::Reverb,
    tape::Tape,
    waves::Waves,
};
use garden_core::music::{Env, Timbre};
use std::sync::{Arc, atomic::Ordering::Relaxed};

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum Knob {
    Cutoff,
    Q,
    Echo,
    Room,
    Delay,
    Master,
    Detune,
    Pan(usize),
    Bus(usize),
    Send(usize, usize),
    /// The two wheels: cents up or down, and cents of vibrato. They move only
    /// what follows the hand.
    Bend,
    Sway,
    /// Each turntable: its fader, its echo, and what it loses above and below.
    DiscGain(usize),
    DiscEcho(usize),
    DiscHigh(usize),
    DiscLow(usize),
}
impl Knob {
    fn slot(self) -> usize {
        match self {
            Knob::Cutoff => 0,
            Knob::Q => 1,
            Knob::Echo => 2,
            Knob::Room => 3,
            Knob::Delay => 4,
            Knob::Master => 5,
            Knob::Detune => 6,
            Knob::Pan(i) => 7 + i,
            Knob::Bus(i) => 12 + i,
            Knob::Send(i, j) => 17 + i * 4 + j,
            Knob::Bend => 37,
            Knob::Sway => 38,
            Knob::DiscGain(i) => 39 + i,
            Knob::DiscEcho(i) => 41 + i,
            Knob::DiscHigh(i) => 43 + i,
            Knob::DiscLow(i) => 45 + i,
        }
    }
}
const KNOBS: usize = 47;
#[derive(Clone)]
pub struct Note {
    pub key: u64,
    pub id: usize,
    pub freq: f64,
    pub vol: f64,
    pub v: f64,
    pub timbre: Timbre,
    pub wave: usize,
    pub env: Env,
    pub release: f64,
    pub end: Option<f64>,
    /// Played or followed by a hand, so the wheels reach it.
    pub hand: bool,
    pub take: Option<Take>,
}
/// A recorded note, instead of an oscillator.
#[derive(Clone)]
pub struct Take {
    pub pcm: Arc<[f32]>,
    pub rate: f64,
    /// The pitch it was played at, in hertz.
    pub root: f64,
    pub gain: f64,
    /// Where the held part begins, in samples.
    pub turn: Option<usize>,
}
#[derive(Clone)]
pub enum What {
    On(Note),
    Off(u64),
    Drum(Strike),
    Set(Knob, f32),
    /// Set at once, without leaning.
    Snap(Knob, f32),
    /// Forget what is written for later on this knob.
    Cancel(Knob),
    Wave(usize, usize),
    Disc(usize, Turn),
    Click(bool),
    /// The end of a song: fade with this time constant.
    Fade(f64),
    /// Fade in a blink and leave everything empty.
    Hush,
}
#[derive(Clone)]
pub struct Cmd {
    pub at: f64,
    pub what: What,
}
struct Voice {
    note: Note,
    start: f64,
    end: f64,
    /// Level where the release began.
    from: f64,
    phase: f64,
    other: f64,
    /// A slow sway, for the voice that needs its twin and a sway too.
    third: f64,
    filter: Biquad,
    range: (usize, f32),
    twin: (usize, f32),
    step: u32,
    attack: f64,
    decay: f64,
}
impl Voice {
    fn level(&self, t: f64) -> f64 {
        let n = &self.note;
        if t < self.attack {
            n.vol * t / self.attack
        } else {
            n.vol * (n.env.sustain + (1. - n.env.sustain) * (-(t - self.attack) / self.decay).exp())
        }
    }
    fn off(&mut self, time: f64) {
        self.from = self.level((time - self.start).max(0.));
        self.end = time;
    }
    /// None once its tail is over.
    fn next(&mut self, now: f64, rate: f64, waves: &Waves, detune: f64, wheel: f64) -> Option<f32> {
        let t = (now - self.start).max(0.);
        let n = &self.note;
        let amp = if now < self.end {
            self.level(t)
        } else {
            let past = now - self.end;
            if past >= n.release * 1.5 || self.from <= 0. {
                return None;
            }
            self.from * (-past * 5. / n.release).exp()
        };
        if let Some(take) = &n.take {
            let len = take.pcm.len();
            let mut i = self.phase as usize;
            if i >= len {
                let from = take.turn?;
                self.phase = from as f64 + (self.phase - from as f64) % (len - from) as f64;
                i = self.phase as usize
            }
            let f = self.phase.fract() as f32;
            let next = match take.pcm.get(i + 1) {
                Some(y) => *y,
                None => take.turn.map_or(0., |t| take.pcm[t]),
            };
            let y = take.pcm[i] * (1. - f) + next * f;
            let bend = if detune == 0. { 1. } else { 2f64.powf(detune / 1200.) };
            let freq = if n.hand { n.freq * wheel } else { n.freq } * bend;
            self.phase += freq / take.root * take.rate / rate;
            return Some(self.filter.run(y) * (amp * take.gain) as f32);
        }
        let table = waves.table(n.timbre, n.wave);
        let base = if n.hand { n.freq * wheel } else { n.freq };
        let mut freq = base;
        let mut cents = detune;
        let sin = |x: f64| (std::f64::consts::TAU * x).sin();
        let mut gain = 1.;
        match n.timbre {
            Timbre::Junco | Timbre::Cristal | Timbre::Cajita => {
                // How the hammer rings: ratio, depth at the strike and after, how
                // force counts, when it starts to fall and how fast. Then the body.
                let (ratio, high, low, force, from, fall, body) = match n.timbre {
                    Timbre::Junco => (1.998, 0.48, 0.024, 1.65, 0.003, 0.085, (1.3, 0.24, 1.4)),
                    Timbre::Cristal => (3.51, 1.65, 0.003, 1.65, 0.003, 0.22, (1.15, 0.06, 0.7)),
                    // A tine held at one end: its second mode is 6.27 times the first.
                    _ => (6.27, 2.7, 0.02, 1.4, 0.002, 0.045, (1.5, 0.05, 0.85)),
                };
                let high = high * n.v.powf(force);
                let deep = low + (high - low) * (-(t - from).max(0.) / fall).exp();
                freq += base * deep * sin(self.other);
                self.other = (self.other + base * ratio / rate).fract();
                let (top, rest, fall) = body;
                gain = rest + (top - rest) * (-(t - 0.005).max(0.) / fall).exp();
            }
            Timbre::Fieltro => gain = 0.2 + 1.25 * (-(t - 0.005).max(0.) / 1.1).exp(),
            Timbre::Lana => {
                cents += 6. * sin(self.third);
                self.third = (self.third + 0.23 / rate).fract();
            }
            Timbre::Madera => freq *= 1.014f64.powf((1. - t / 0.039).max(0.)),
            Timbre::Cinta => {
                cents += 4.5 * sin(self.other);
                self.other = (self.other + (0.43 + 0.2 * n.v) / rate).fract();
            }
            _ => (),
        }
        if cents != 0. {
            freq *= 2f64.powf(cents / 1200.)
        }
        if self.step % 16 == 0 {
            self.range = waves.range(freq as f32);
            let ratio = if n.timbre == Timbre::Fuelle { 2.0035 } else { 1. };
            self.twin = waves.range((base * ratio) as f32);
            if n.timbre == Timbre::Fieltro {
                let (rest, top) = (n.freq * 1.45, n.freq * (2. + 2.6 * n.v));
                let f = rest + (top - rest) * (-t / 0.26).exp();
                self.filter.set(Shape::Low, f.min(20000.) as f32, 1., rate as f32);
            }
            if n.timbre == Timbre::Madera {
                let (rest, top) = (n.freq * 2.35, (n.freq * (7. + 10. * n.v)).min(15000.));
                let f = rest + (top - rest) * (-t / 0.065).exp();
                self.filter.set(Shape::Low, f as f32, 1., rate as f32);
            }
        }
        self.step += 1;
        let mut y = table.read(self.phase as f32, self.range);
        self.phase = (self.phase + freq / rate).rem_euclid(1.);
        match n.timbre {
            Timbre::Bruma => {
                y = self.filter.run(0.72 * (y + table.read(self.other as f32, self.range)));
                self.other = (self.other + base * 1.0038 / rate).fract();
            }
            Timbre::Fieltro | Timbre::Lana | Timbre::Fuelle => {
                let (ratio, own, twin) = match n.timbre {
                    Timbre::Fieltro => (1.0011, 0.66, 0.66),
                    Timbre::Lana => (1.0046, 0.68, 0.68),
                    _ => (2.0035, 0.95, 0.95 * 0.3),
                };
                y = self.filter.run(own * y + twin * table.read(self.other as f32, self.twin));
                self.other = (self.other + base * ratio / rate).fract();
            }
            Timbre::Cinta => y = self.filter.run(1.05 * y),
            Timbre::Madera => y = self.filter.run(y),
            _ => (),
        }
        Some(y * (amp * gain) as f32)
    }
}
struct Click {
    t: f64,
    freq: f64,
}
pub struct Synth {
    rate: f64,
    frame: u64,
    waves: Waves,
    noise: Vec<f32>,
    voices: Vec<Voice>,
    drums: Vec<Part>,
    platters: Platters,
    clicks: Vec<Click>,
    knobs: [Lean; KNOBS],
    k: f32,
    filter: [Biquad; 2],
    delay: Vec<[f32; 2]>,
    delay_at: usize,
    room: Reverb,
    limiter: Compressor,
    /// Sorted by time, the next one last.
    queue: Vec<Cmd>,
    fade: Lean,
    /// Where the vibrato is on its way round.
    sway: f64,
    hush: Option<u64>,
    sums: [(f32, f32); 5],
    tape: Arc<Tape>,
}
const METER: u64 = 1024;
impl Synth {
    pub fn new(tape: Arc<Tape>) -> Self {
        let rate = tape.rate;
        let k = lean_rate(0.016, rate);
        Self {
            rate,
            frame: 0,
            waves: Waves::new(rate),
            noise: noise(rate),
            voices: Vec::with_capacity(512),
            drums: Vec::with_capacity(512),
            platters: Platters::new(rate),
            clicks: Vec::with_capacity(16),
            knobs: [Lean::new(0., k); KNOBS],
            k,
            filter: Default::default(),
            delay: vec![[0.; 2]; (rate * 2.) as usize],
            delay_at: 0,
            room: Reverb::new(rate),
            limiter: Compressor::new(rate as f32),
            queue: Vec::with_capacity(8192),
            fade: Lean::new(1., k),
            sway: 0.,
            hush: None,
            sums: [(0., 0.); 5],
            tape,
        }
    }
    pub fn send(&mut self, cmd: Cmd) {
        // Commands due at the same instant keep the order they came in.
        let i = self.queue.partition_point(|c| c.at > cmd.at);
        self.queue.insert(i, cmd);
    }
    fn clear(&mut self) {
        self.voices.clear();
        self.drums.clear();
        self.clicks.clear();
        self.platters.clear();
        self.delay.fill([0.; 2]);
        self.room.clear();
        self.limiter.clear();
        self.filter.iter_mut().for_each(Biquad::clear);
        self.fade.snap(1.);
        self.hush = None;
    }
    fn obey(&mut self, cmd: Cmd, now: f64) {
        if self.hush.is_some() && matches!(cmd.what, What::On(_) | What::Drum(_) | What::Disc(..)) {
            self.clear()
        }
        // A late command starts now. One due between two samples keeps its place.
        let start = if cmd.at < now - 1. / self.rate { now } else { cmd.at };
        match cmd.what {
            What::On(note) => {
                let quick = note.timbre.haste();
                let f = match note.timbre {
                    // Softer strikes are darker.
                    _ if note.take.is_some() => 2500. + 8000. * note.v,
                    Timbre::Bruma => (note.freq * (3. + note.v)).min(16000.),
                    Timbre::Cinta => (note.freq * (4. + 3. * note.v)).min(16000.),
                    Timbre::Lana => (note.freq * (1.8 + 0.9 * note.v)).min(16000.),
                    Timbre::Fuelle => (note.freq * (2.6 + 1.4 * note.v)).min(16000.),
                    _ => 1000.,
                };
                let mut voice = Voice {
                    start,
                    end: f64::INFINITY,
                    from: 0.,
                    phase: 0.,
                    other: 0.,
                    third: 0.,
                    filter: Biquad::new(Shape::Low, f as f32, 1., self.rate as f32),
                    range: (0, 0.),
                    twin: (0, 0.),
                    step: 0,
                    attack: 0.006 + note.env.attack.powi(2) * quick,
                    decay: 0.01 + note.env.decay.powi(2) * 0.55,
                    note,
                };
                if let Some(end) = voice.note.end {
                    voice.off(end.max(start + 0.003))
                }
                if self.voices.len() < self.voices.capacity() {
                    self.voices.push(voice)
                }
            }
            What::Off(key) => {
                for v in &mut self.voices {
                    if v.note.key == key && v.end > now {
                        v.off(now)
                    }
                }
            }
            What::Drum(s) => {
                if self.drums.len() + 4 < self.drums.capacity() {
                    strike(&s, start - now, self.rate, &mut self.drums)
                }
            }
            What::Set(knob, to) => {
                // A wheel has some weight. A key bends no faster than a hand.
                let k = if knob == Knob::Bend { lean_rate(0.03, self.rate) } else { self.k };
                self.knobs[knob.slot()].aim(to, k)
            }
            What::Snap(knob, to) => self.knobs[knob.slot()].snap(to),
            What::Cancel(knob) => {
                // Only what comes after it: the same hand may write again at once.
                self.queue.retain(|c| c.at <= cmd.at || !matches!(c.what, What::Set(k, _) if k == knob))
            }
            What::Disc(side, turn) => {
                if matches!(turn, Turn::Clear) {
                    self.queue.retain(|c| c.at <= cmd.at || !matches!(c.what, What::Disc(s, _) if s == side))
                }
                self.platters.obey(side, turn, (now - start).max(0.))
            }
            What::Wave(id, wave) => {
                for v in &mut self.voices {
                    if v.note.id == id && v.note.timbre == Timbre::Vco {
                        v.note.wave = wave
                    }
                }
            }
            What::Click(first) => {
                if self.clicks.len() < 16 {
                    self.clicks.push(Click { t: 0., freq: if first { 1320. } else { 880. } })
                }
            }
            What::Fade(tau) => self.fade.aim(0., lean_rate(tau, self.rate)),
            What::Hush => {
                self.fade.aim(0., lean_rate(0.012, self.rate));
                self.queue.retain(|c| matches!(c.what, What::Set(..) | What::Snap(..)));
                self.hush = Some(self.frame + (self.rate * 0.1) as u64);
            }
        }
    }
    #[inline]
    fn knob(&self, k: Knob) -> f32 {
        self.knobs[k.slot()].now
    }
    pub fn next(&mut self) -> [f32; 2] {
        let now = self.frame as f64 / self.rate;
        let half = 0.5 / self.rate;
        while self.queue.last().is_some_and(|c| c.at <= now + half) {
            let cmd = self.queue.pop().unwrap();
            self.obey(cmd, now)
        }
        if self.hush.is_some_and(|at| at <= self.frame) {
            self.clear()
        }
        for k in &mut self.knobs {
            k.next();
        }
        let mut bus = [0f32; 5];
        let detune = self.knob(Knob::Detune) as f64;
        let (waves, rate) = (&self.waves, self.rate);
        let (bend, sway) = (self.knob(Knob::Bend) as f64, self.knob(Knob::Sway) as f64);
        self.sway = (self.sway + 5.4 / rate).fract();
        let cents = bend + sway * (std::f64::consts::TAU * self.sway).sin();
        let wheel = if cents.abs() < 0.01 { 1. } else { 2f64.powf(cents / 1200.) };
        self.voices.retain_mut(|v| {
            let own = match v.note.id {
                1 => detune,
                4 => -9.,
                _ => 0.,
            };
            match v.next(now, rate, waves, own, wheel) {
                Some(y) => {
                    bus[v.note.id] += y;
                    true
                }
                None => false,
            }
        });
        let (noise, dt) = (&self.noise, 1. / self.rate);
        self.drums.retain_mut(|d| match d.next(noise, dt) {
            Some(y) => {
                bus[3] += y;
                true
            }
            None => false,
        });
        let mut mix = [[0f32; 2]; 4];
        for (id, x) in bus.iter().enumerate() {
            let x = x * self.knob(Knob::Bus(id));
            let sum = &mut self.sums[id];
            *sum = (sum.0 + x * x, sum.1.max(x.abs()));
            if x == 0. {
                continue;
            }
            let (r, l) =
                ((self.knob(Knob::Pan(id)) + 1.) * std::f32::consts::FRAC_PI_4).sin_cos();
            for (j, m) in mix.iter_mut().enumerate() {
                let s = x * self.knob(Knob::Send(id, j));
                m[0] += s * l;
                m[1] += s * r;
            }
        }
        let (discs, thrown) = self.platters.next(self.frame, |k| self.knobs[k.slot()].now);
        mix[3] = [0, 1].map(|c| mix[3][c] + discs[c]);
        if self.frame % 16 == 0 {
            let (f, q) = (self.knob(Knob::Cutoff), self.knob(Knob::Q));
            let [a, b] = &mut self.filter;
            a.set(Shape::Low, f, q, self.rate as f32);
            b.follow(a);
        }
        let len = self.delay.len();
        let back = (self.knob(Knob::Delay) * self.rate as f32).clamp(1., len as f32 - 2.);
        let (whole, part) = (back as usize, back.fract());
        let tap = |more: usize| {
            let a = self.delay[(self.delay_at + 2 * len - whole - more) % len];
            let b = self.delay[(self.delay_at + 2 * len - whole - more - 1) % len];
            [0, 1].map(|c| a[c] + (b[c] - a[c]) * part)
        };
        // A browser sends each repeat around one block later than the last.
        let (late, again) = (tap(0), tap(128));
        self.delay[self.delay_at] = [0, 1].map(|c| mix[1][c] + thrown[c] + again[c] * 0.32);
        self.delay_at = (self.delay_at + 1) % len;
        let hall = self.room.run(mix[2]);
        let (echo, room) = (self.knob(Knob::Echo), self.knob(Knob::Room));
        let gain = self.knob(Knob::Master) * self.fade.next();
        let sum = [0, 1].map(|c| {
            let dry = 0.85 * (mix[1][c] + mix[2][c] + mix[3][c]);
            gain * (self.filter[c].run(mix[0][c]) + dry + late[c] * echo + hall[c] * room)
        });
        let mut out = self.limiter.run(sum);
        self.clicks.retain_mut(|c| {
            let y = 0.065 * (0.0001f64 / 0.065).powf(c.t / 0.045);
            let y = (y * (std::f64::consts::TAU * c.freq * c.t).sin()) as f32;
            out[0] += y;
            out[1] += y;
            c.t += dt;
            c.t < 0.05
        });
        self.frame += 1;
        if self.frame % METER == 0 {
            for (id, sum) in self.sums.iter_mut().enumerate() {
                self.tape.meter(id, (sum.0 / METER as f32).sqrt(), sum.1);
                *sum = (0., 0.)
            }
            self.tape.cutoff.store(self.knob(Knob::Cutoff).to_bits(), Relaxed);
            self.tape.echo.store((echo / 0.009).to_bits(), Relaxed);
        }
        self.tape.push(out);
        out
    }
}
