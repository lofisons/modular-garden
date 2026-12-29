use crate::{
    drums::{Sample, Strike},
    platter::{Turn, pressed},
    synth::{Cmd, Knob, Note, Synth, Take, What},
    tape::Tape,
};
use garden_core::{
    bank,
    decks::{Disc, Sound},
    harmony::sustained,
    motion::{Point, SAMPLES_PER_STEP, locate},
    music::{Env, Patch, Timbre, hz},
    polyphony::{Budget, drum_time, release_time},
    rhythm::unpack,
    roots::{Chord, Garden},
    score::{Origin, Performance, Voice, modulation, plan},
};
use std::{
    collections::{BTreeMap, BTreeSet, HashMap},
    sync::{Arc, LazyLock, OnceLock},
};

/// What sounded, for the memory and for whoever draws it.
#[derive(Copy, Clone, Debug)]
pub struct Played {
    pub key: u64,
    pub id: usize,
    pub n: i32,
    pub v: f64,
    pub at: f64,
    pub end: f64,
    pub tune: Option<f64>,
    pub decay: Option<f64>,
    pub audible: bool,
}
struct Pending {
    key: u64,
    id: usize,
    n: i32,
    at: f64,
    end: f64,
}
/// Where a disc is: at `pos` seconds at the time `at`, turning at `pace`.
struct Head {
    disc: Disc,
    at: f64,
    pos: f64,
    pace: f64,
}
impl Head {
    fn place(&self, time: f64) -> f64 {
        around(&self.disc, self.pos + (time - self.at) * self.pace)
    }
}
fn around(d: &Disc, pos: f64) -> f64 {
    d.from + (pos - d.from).rem_euclid(d.to - d.from)
}
/// The recorded note nearest to this one, ready to be played at any pitch.
fn take(t: Timbre, n: i32) -> Option<Take> {
    type Notes = Vec<Vec<OnceLock<Arc<[f32]>>>>;
    static READY: LazyLock<Notes> = LazyLock::new(|| {
        Timbre::ALL.iter().map(|t| bank::zones(t.name()).iter().map(|_| OnceLock::new()).collect()).collect()
    });
    let (i, z) = bank::zones(t.name()).iter().enumerate().min_by_key(|(_, z)| (z.root - n).abs())?;
    let ready = &READY[Timbre::ALL.iter().position(|x| *x == t)?][i];
    let pcm = ready.get_or_init(|| bank::floats(bank::unsqueeze(&bank::BYTES[z.at..], z.n)).into()).clone();
    Some(Take { pcm, rate: bank::BANK.rate as f64, root: hz(z.root as f64), gain: z.gain * 2.4, turn: z.turn })
}
/// The hands on the machine. It only writes commands, each with its time.
pub struct Rack {
    pub patch: Arc<Patch>,
    offline: bool,
    keys: u64,
    pub out: Vec<Cmd>,
    pub played: Vec<Played>,
    /// Notes cut short after they were reported: which and when.
    pub cut: Vec<(u64, f64)>,
    pub overload: bool,
    budget: Budget,
    warned: f64,
    pub active: Option<Chord>,
    parts: [Vec<i32>; 5],
    velocity: f64,
    resume: BTreeSet<usize>,
    pending: Vec<Pending>,
    sounding: BTreeMap<(usize, i32), u64>,
    held: HashMap<i32, u64>,
    shown: Vec<(u64, f64)>,
    hand: Option<Point>,
    /// What is being written now belongs to the hands on the keys.
    yours: bool,
    beat: i64,
    samples: HashMap<String, Arc<[f32]>>,
    heads: [Option<Head>; 2],
    /// Discs under a hand.
    gripped: [bool; 2],
    /// The sound of what turns, so the one who plays never has to free it.
    discs: HashMap<String, Arc<Sound>>,
}
impl Rack {
    pub fn new(patch: Arc<Patch>, now: f64, offline: bool) -> Self {
        let mut r = Self {
            patch: patch.clone(),
            offline,
            keys: 0,
            out: vec![],
            played: vec![],
            cut: vec![],
            overload: false,
            budget: Budget::default(),
            warned: f64::NEG_INFINITY,
            active: None,
            parts: Default::default(),
            velocity: 0.9,
            resume: BTreeSet::new(),
            pending: vec![],
            sounding: BTreeMap::new(),
            held: HashMap::new(),
            shown: vec![],
            hand: None,
            yours: false,
            beat: 0,
            samples: HashMap::new(),
            heads: [None, None],
            gripped: [false; 2],
            discs: HashMap::new(),
        };
        r.settle(patch, now, true);
        r
    }
    fn say(&mut self, at: f64, what: What) {
        self.out.push(Cmd { at, what })
    }
    pub fn update(&mut self, patch: Arc<Patch>, at: f64) {
        self.settle(patch, at, false)
    }
    fn settle(&mut self, patch: Arc<Patch>, at: f64, initial: bool) {
        let before = std::mem::replace(&mut self.patch, patch.clone());
        let p = &*patch;
        let m = modulation(p, if initial { 0 } else { self.beat }, false, None, self.hand);
        let mut set = |k: Knob, v: f64| {
            let what = if initial { What::Snap(k, v as f32) } else { What::Set(k, v as f32) };
            self.out.push(Cmd { at, what })
        };
        set(Knob::Cutoff, m.cutoff);
        set(Knob::Detune, p.tune);
        set(Knob::Q, p.q);
        set(Knob::Delay, 45. / p.bpm);
        set(Knob::Echo, m.echo * 0.009);
        set(Knob::Room, p.room * 0.018);
        set(Knob::Master, p.volume * 0.011);
        if let Some(d) = &p.decks {
            for (i, gain) in d.gains().into_iter().enumerate() {
                let (high, low) = d.sides[i].filters();
                set(Knob::DiscGain(i), gain);
                set(Knob::DiscEcho(i), d.sides[i].echo / 100.);
                set(Knob::DiscHigh(i), high);
                set(Knob::DiscLow(i), low)
            }
        } else if initial {
            for i in 0..2 {
                set(Knob::DiscHigh(i), 18000.);
                set(Knob::DiscLow(i), 20.)
            }
        }
        let g = p.roots();
        for i in 0..5 {
            if p.focus().is_some() {
                set(Knob::Pan(i), 0.);
                set(Knob::Bus(i), if p.audible(i) { 0.8 } else { 0. });
                for j in 0..4 {
                    set(Knob::Send(i, j), if j == 3 { 1. } else { 0. })
                }
                continue;
            }
            set(Knob::Pan(i), g.tracks[i].pan / 100.);
            set(Knob::Bus(i), if g.open(i) { p.level(i) / 100. } else { 0. });
            let dest = if i == 4 { 2 } else { p.routes[i] };
            for j in 0..4 {
                set(Knob::Send(i, j), (dest == j as i32) as i32 as f64)
            }
        }
        for id in 0..2 {
            if before.wave[id] != p.wave[id] {
                self.say(at, What::Wave(id, p.wave[id]))
            }
        }
        for d in p.decks.iter().flat_map(|d| &d.sides).filter_map(|s| s.clip.as_ref()) {
            self.press(d);
        }
        if let Some(kit) = &p.kit {
            for clip in kit.rows.iter().filter_map(|r| r.clip.as_ref()) {
                if !self.samples.contains_key(&clip.hash) {
                    let pcm = unpack(&clip.pcm).unwrap_or_default();
                    self.samples.insert(clip.hash.clone(), pcm.into());
                }
            }
        }
    }
    fn press(&mut self, d: &Disc) -> Option<Arc<Sound>> {
        if let Some(s) = self.discs.get(&d.hash) {
            return Some(s.clone());
        }
        let s = pressed(d)?;
        self.discs.insert(d.hash.clone(), s.clone());
        Some(s)
    }
    fn lay(&mut self, i: usize, d: &Disc, pos: f64, pace: f64, at: f64) {
        let Some(sound) = self.press(d) else { return };
        let turn = Turn::Lay { sound, from: d.from, to: d.to, pos, pace, once: false };
        self.say(at, What::Disc(i, turn));
        self.heads[i] = Some(Head { disc: d.clone(), at, pos, pace })
    }
    fn lift(&mut self, i: usize, at: f64, brake: bool) {
        if self.heads[i].take().is_some() {
            self.say(at, What::Disc(i, Turn::Lift { brake }))
        }
    }
    /// The turntables, one sixteenth: each disc in its place.
    fn spin(&mut self, tick: i64, at: f64) {
        let p = self.patch.clone();
        for i in 0..2 {
            if self.gripped[i] {
                continue;
            }
            let side = p.decks.as_ref().map(|d| &d.sides[i]).filter(|s| s.on);
            let Some((s, d)) = side.and_then(|s| Some((s, s.clip.as_ref()?))) else {
                self.lift(i, at, true);
                continue;
            };
            let pace = s.pace(p.bpm);
            let Some(head) = self.heads[i].as_ref().filter(|h| h.disc.same(d)) else {
                // It comes in on the beat. In place of another, at once.
                if self.heads[i].is_some() || tick % 4 == 0 {
                    self.lift(i, at, false);
                    self.lay(i, d, if s.sync { d.place(tick) } else { d.from }, pace, at)
                }
                continue;
            };
            let now = head.place(at);
            let goal = if s.sync { d.place(tick) } else { now };
            let gap = (now - goal).abs();
            if gap.min(d.to - d.from - gap) > 0.006 * pace {
                self.lift(i, at, false);
                self.lay(i, d, goal, pace, at)
            } else {
                if pace != head.pace {
                    self.say(at, What::Disc(i, Turn::Pace(pace)))
                }
                let head = self.heads[i].as_mut().expect("it turns");
                (head.at, head.pos, head.pace) = (at, goal, pace)
            }
        }
    }
    /// A hand on the disc. It moves the sound itself, and when it lets go the
    /// disc goes back to its place in the music.
    pub fn grab(&mut self, i: usize, now: f64) {
        let Some(d) = self.patch.decks.as_ref().and_then(|d| d.sides[i].clip.clone()) else { return };
        self.gripped[i] = true;
        self.say(now, What::Disc(i, Turn::Clear));
        let pos = self.heads[i].as_ref().filter(|h| h.disc.same(&d)).map_or(d.from, |h| h.place(now));
        self.lift(i, now, false);
        self.lay(i, &d, pos, 0., now)
    }
    /// It moved this many seconds of the disc in `dt`.
    pub fn drag(&mut self, i: usize, seconds: f64, dt: f64, now: f64) {
        if !self.gripped[i] {
            return;
        }
        let Some(h) = &mut self.heads[i] else { return };
        // The hand says where it is. The sound only follows it.
        h.pos = around(&h.disc, h.pos + seconds);
        h.at = now;
        self.say(now, What::Disc(i, Turn::Spin((seconds / dt.max(0.004)).clamp(-6., 6.))))
    }
    pub fn free(&mut self, i: usize, turning: bool, now: f64) {
        if !std::mem::take(&mut self.gripped[i]) {
            return;
        }
        let p = self.patch.clone();
        let side = p.decks.as_ref().map(|d| &d.sides[i]).filter(|s| s.on && turning);
        let pos = self.heads[i].as_ref().map(|h| h.pos);
        // In time, it goes on where it is until the next step takes it to its
        // place. Out of time, it stays under the hand.
        match side.and_then(|s| Some((s, s.clip.as_ref()?, pos?))) {
            Some((s, d, pos)) => {
                self.lift(i, now, false);
                self.lay(i, d, pos, s.pace(p.bpm), now)
            }
            None => self.lift(i, now, false),
        }
    }
    /// Seconds into the disc, or nothing while it is still.
    pub fn turning(&self, i: usize, now: f64) -> Option<f64> {
        self.heads[i].as_ref().map(|h| h.place(now))
    }
    /// Try a disc by ear before it goes on a side, or stop trying.
    pub fn hear(&mut self, d: Option<&Disc>, now: f64) {
        self.say(now, What::Disc(2, Turn::Lift { brake: false }));
        if let Some(d) = d
            && let Some(sound) = self.press(d)
        {
            let turn = Turn::Lay { sound, from: d.from, to: d.to, pos: d.from, pace: 1., once: true };
            self.say(now, What::Disc(2, turn))
        }
    }
    /// A finger on the flower. None lets the written path go on.
    pub fn touch(&mut self, point: Option<Point>, now: f64) {
        self.hand = point;
        let m = modulation(&self.patch, self.beat, false, self.active.as_ref(), point);
        for (k, v) in [(Knob::Cutoff, m.cutoff), (Knob::Echo, m.echo * 0.009)] {
            self.say(now, What::Cancel(k));
            self.say(now, What::Set(k, v as f32));
        }
    }
    /// The wheels: pitch from -1 to 1, two semitones each way, and vibrato
    /// from 0 to 1.
    pub fn lean(&mut self, pitch: f64, sway: f64, now: f64) {
        self.say(now, What::Set(Knob::Bend, (pitch.clamp(-1., 1.) * 200.) as f32));
        self.say(now, What::Set(Knob::Sway, (sway.clamp(0., 1.).powf(1.5) * 60.) as f32));
    }
    /// The cutoff in hertz and the echo in percent, with all that moves them.
    pub fn colour(&self) -> (f64, f64) {
        let m = modulation(&self.patch, self.beat, false, self.active.as_ref(), self.hand);
        (m.cutoff, m.echo)
    }
    #[allow(clippy::too_many_arguments)]
    fn sound(
        &mut self,
        id: usize,
        n: i32,
        v: f64,
        at: f64,
        len: Option<f64>,
        tune: Option<f64>,
        decay: Option<f64>,
    ) -> u64 {
        let p = self.patch.clone();
        if v == 0. || self.offline && !p.audible(id) {
            return 0;
        }
        self.keys += 1;
        let key = self.keys;
        let audible = p.volume != 0. && p.audible(id);
        let mut end = len.map_or(f64::INFINITY, |l| at + l);
        if id == 3 {
            let index = n as usize;
            let clip = p.kit.as_ref().and_then(|k| k.rows.get(index)?.clip.as_ref());
            let (tune, decay) = (tune.unwrap_or(0.), decay.unwrap_or(1.));
            let tail = drum_time(index, tune, decay, clip);
            end = at + tail;
            let sample = clip.and_then(|c| {
                Some(Sample { pcm: self.samples.get(&c.hash)?.clone(), from: c.from })
            });
            self.say(at, What::Drum(Strike { index, v, tune, decay, tail, sample }));
        } else {
            let n = n.clamp(0, 127);
            let env = if id == 4 {
                Env { attack: 0.65, decay: 0.38, sustain: 0.7, release: 0.96 }
            } else {
                p.env
            };
            let note = Note {
                key,
                id,
                freq: hz(n as f64),
                vol: [0.26, 0.15, 0.38, 0., 0.13][id] * v,
                v: v.clamp(0.04, 1.),
                timbre: p.timbre(id),
                wave: if id >= 2 { 0 } else { p.wave[id] },
                env,
                release: release_time(&p, id),
                end: len.map(|l| at + l.max(0.003)),
                hand: self.yours,
                take: take(p.timbre(id), n),
            };
            self.say(at, What::On(note));
        }
        self.played.push(Played { key, id, n, v, at, end, tune, decay, audible });
        key
    }
    fn off(&mut self, key: u64, now: f64) {
        if key != 0 {
            self.say(now, What::Off(key));
            self.cut.push((key, now));
        }
    }
    pub fn pad(&mut self, index: usize, v: f64, now: f64) {
        let row = self.patch.kit.as_ref().map(|k| (k.rows[index].volume, k.rows[index].pitch));
        let (volume, pitch) = row.map_or((100., None), |(v, p)| (v, Some(p)));
        self.sound(3, index as i32, v * volume / 100., now, None, pitch, None);
    }
    pub fn audition(&mut self, id: usize, n: i32, now: f64) {
        if id == 3 {
            self.pad(n as usize, 0.8, now)
        } else {
            self.sound(id, n, 0.82, now, Some(0.3), None, None);
        }
    }
    /// Let a chord be heard for a second.
    pub fn preview(&mut self, chord: &Chord, now: f64) {
        for (key, end) in std::mem::take(&mut self.shown) {
            if end > now {
                self.off(key, now)
            }
        }
        for (j, &n) in chord.notes.iter().enumerate() {
            let late = j as f64 * chord.strum;
            let key = self.sound(1, n, 0.9, now + late, Some(1.15 - late), None, None);
            self.shown.push((key, now + 1.15));
        }
    }
    /// Hold a chord, change it or let it go.
    pub fn perform(&mut self, chord: Option<Chord>, bass: Option<i32>, velocity: f64, garden: Option<&Garden>, now: f64) {
        let patch = self.patch.clone();
        let garden = garden.unwrap_or(patch.roots());
        let parts = chord.as_ref().map(|c| sustained(garden, c, bass)).unwrap_or_default();
        if self.active.is_some() || chord.is_some() {
            for e in std::mem::take(&mut self.pending) {
                if e.end > now {
                    self.off(e.key, now)
                }
            }
            self.resume.extend([1, 2, 4]);
        }
        self.active = chord;
        self.velocity = velocity;
        let wanted: BTreeSet<(usize, i32)> =
            parts.iter().enumerate().flat_map(|(id, l)| l.iter().map(move |&n| (id, n))).collect();
        self.parts = parts;
        let gone: Vec<_> = self.sounding.keys().filter(|k| !wanted.contains(k)).copied().collect();
        for k in gone {
            let key = self.sounding.remove(&k).unwrap();
            self.off(key, now)
        }
        self.yours = true;
        for k in wanted {
            if !self.sounding.contains_key(&k) {
                let key = self.sound(k.0, k.1, velocity, now, None, None, None);
                self.sounding.insert(k, key);
            }
        }
        self.yours = false
    }
    pub fn play(&mut self, n: i32, v: f64, id: usize, now: f64) {
        self.release(n, now);
        self.yours = true;
        let key = self.sound(id, if id == 3 { n % 3 } else { n }, v, now, None, None, None);
        self.yours = false;
        self.held.insert(n, key);
    }
    pub fn release(&mut self, n: i32, now: f64) {
        if let Some(key) = self.held.remove(&n) {
            self.off(key, now)
        }
    }
    pub fn release_all(&mut self, now: f64) {
        for (_, key) in std::mem::take(&mut self.held) {
            self.off(key, now)
        }
    }
    pub fn click(&mut self, at: f64, first: bool) {
        self.say(at, What::Click(first))
    }
    /// Write one sixteenth. `now` is the soonest a note may start.
    pub fn schedule(&mut self, tick: i64, at: f64, now: f64, idle: bool) {
        self.pending.retain(|e| e.end > now);
        let p = self.patch.clone();
        let state = Performance {
            active: self.active.as_ref(),
            parts: Some(&self.parts),
            velocity: Some(self.velocity),
            idle,
            resume: std::mem::take(&mut self.resume),
        };
        let events: Vec<Voice> = plan(&p, tick, &state);
        let g = p.roots();
        self.resume =
            state.resume.into_iter().filter(|&id| tick % g.tracks[id].division as i64 != 0).collect();
        let seconds = 15. / p.bpm;
        self.beat = tick;
        let moving = p.motion.as_ref().is_some_and(|m| m.enabled);
        if p.links.as_ref().is_some_and(|l| !l.is_empty())
            || p.growth.as_ref().is_some_and(|g| g.drift != 0.)
            || moving
            || self.hand.is_some()
        {
            let kick = events.iter().any(|e| e.id == 3 && e.n == 0);
            let slices = if moving && self.hand.is_none() { SAMPLES_PER_STEP } else { 1 };
            for j in 0..slices {
                let part = j as f64 / slices as f64;
                let point = self.hand.unwrap_or_else(|| locate(p.motion.as_ref(), tick as f64 + part));
                let m = modulation(&p, tick, kick, self.active.as_ref(), Some(point));
                let when = at + part * seconds;
                self.say(when, What::Set(Knob::Cutoff, m.cutoff as f32));
                self.say(when, What::Set(Knob::Echo, (m.echo * 0.009) as f32));
                if j == 0 {
                    self.say(at, What::Set(Knob::Detune, m.tune as f32))
                }
            }
        }
        if !idle {
            self.spin(tick, at)
        }
        self.budget.begin(at);
        for e in events {
            if !self.budget.reserve(&p, &e, at) {
                if at - self.warned > 3. {
                    self.overload = true;
                    self.warned = at
                }
                break;
            }
            let when = (at + e.at * seconds).max(now);
            let len = e.len * seconds;
            self.yours = self.active.is_some() && e.origin != Origin::Loop;
            let key = self.sound(e.id, e.n, e.v, when, Some(len), e.tune, e.decay);
            self.yours = false;
            if e.origin != Origin::Loop && e.id != 3 && key != 0 && !self.offline {
                self.pending.push(Pending { key, id: e.id, n: e.n, at: when, end: when + len })
            }
        }
    }
    /// The notes each track is holding, for the keys on screen.
    pub fn monitor(&self, now: f64) -> [Vec<i32>; 5] {
        let mut parts = self.parts.clone();
        for e in &self.pending {
            if e.at <= now && now < e.end {
                parts[e.id].push(e.n)
            }
        }
        parts
    }
}
/// One section of a bounce: a patch and how many bars of it.
pub fn bounce(sections: &[(Arc<Patch>, i32)], rate: f64) -> Vec<[f32; 2]> {
    let total: f64 = sections.iter().map(|(p, bars)| *bars as f64 * 240. / p.bpm).sum();
    let frames = (rate * (total + 2.5)).ceil() as usize;
    let mut synth = Synth::new(Arc::new(Tape::new(rate, 1.)));
    let Some((first, _)) = sections.first() else { return vec![] };
    let mut rack = Rack::new(first.clone(), 0., true);
    let mut at = 0.015;
    for (i, (patch, bars)) in sections.iter().enumerate() {
        if i > 0 {
            rack.update(patch.clone(), at)
        }
        for tick in 0..*bars as i64 * 16 {
            rack.schedule(tick, at, 0., false);
            at += 15. / patch.bpm
        }
    }
    rack.out.push(Cmd { at: total + 0.75, what: What::Fade(0.26) });
    // In order, so the queue only ever grows at one end.
    rack.out.sort_by(|a, b| a.at.total_cmp(&b.at));
    let mut next = rack.out.into_iter().peekable();
    (0..frames)
        .map(|i| {
            let ahead = i as f64 / rate + 0.01;
            while let Some(cmd) = next.next_if(|c| c.at <= ahead) {
                synth.send(cmd)
            }
            synth.next()
        })
        .collect()
}
