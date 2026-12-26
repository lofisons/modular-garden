//! The two turntables. The rack says where each disc goes and when; here they
//! turn, at any speed and either way, and one more disc can be tried by ear.
use crate::{
    dsp::{Biquad, Shape, lean_rate},
    synth::Knob,
};
use garden_core::decks::{Disc, Sound, listen};
use std::sync::{Arc, Mutex};

/// A disc ready to turn. The last ones used stay ready.
pub fn pressed(d: &Disc) -> Option<Arc<Sound>> {
    static SHELF: Mutex<Vec<(String, Arc<Sound>)>> = Mutex::new(vec![]);
    let shelf = || SHELF.lock().unwrap_or_else(|e| e.into_inner());
    let mut kept = {
        let mut s = shelf();
        s.iter().position(|s| s.0 == d.hash).map(|i| s.remove(i))
    };
    // Reading a long one takes a moment. Nobody waits for it at the shelf.
    if kept.is_none() {
        kept = Some((d.hash.clone(), Arc::new(listen(d)?)))
    }
    let kept = kept?;
    let sound = kept.1.clone();
    let mut s = shelf();
    s.push(kept);
    if s.len() > 8 {
        s.remove(0);
    }
    Some(sound)
}
#[derive(Clone)]
pub enum Turn {
    /// A disc comes down at `pos`, in seconds. `once` does not turn around.
    Lay { sound: Arc<Sound>, from: f64, to: f64, pos: f64, pace: f64, once: bool },
    Lift { brake: bool },
    Pace(f64),
    /// A hand moves it at this pace, and stops unless it moves again.
    Spin(f64),
    /// Forget what is written for later on this side.
    Clear,
}
const BLINK: f64 = 0.004;
const BRAKE: f64 = 0.45;
struct Head {
    sound: Arc<Sound>,
    /// In samples of the disc.
    from: f64,
    to: f64,
    pos: f64,
    once: bool,
    pace: f64,
    /// Under a hand: the pace it goes to, how fast, and for how long.
    spin: Option<(f64, u32)>,
    age: f64,
    /// Since when it is leaving, for how long, and whether it brakes.
    gone: Option<(f64, f64, bool)>,
}
impl Head {
    fn next(&mut self, dt: f64, rates: [f32; 2], rate: f64) -> Option<[f32; 2]> {
        let mut gain = (self.age / BLINK).min(1.);
        self.age += dt;
        let mut pace = self.pace;
        if let Some((t, long, brake)) = &mut self.gone {
            if *t >= *long {
                return None;
            }
            let part = *t / *long;
            if *brake {
                pace *= 1. - part * 0.98;
                gain *= ((1. - part) / 0.3).min(1.)
            } else {
                gain *= 1. - part
            }
            *t += dt
        }
        if let Some((to, left)) = &mut self.spin {
            let k = if *left > 0 { rates[0] } else { rates[1] } as f64;
            if *left > 0 {
                *left -= 1
            } else {
                *to = 0.
            }
            self.pace += (*to - self.pace) * k
        }
        let size = self.to - self.from;
        let mut x = self.pos - self.from;
        if !(0. ..size).contains(&x) {
            if self.once {
                return None;
            }
            x = x.rem_euclid(size);
            self.pos = self.from + x
        }
        let (i, f) = (self.pos as usize, self.pos.fract() as f32);
        // The last sample joins the first one of the turn.
        let j = if (i + 1) as f64 >= self.to { self.from as usize } else { i + 1 };
        let y = self.sound.sides.each_ref().map(|s| {
            let at = |i: usize| s.get(i).copied().unwrap_or(0.);
            (at(i) * (1. - f) + at(j) * f) * gain as f32
        });
        self.pos += pace * self.sound.rate as f64 / rate;
        Some(y)
    }
}
#[derive(Default)]
struct Side {
    heads: Vec<Head>,
    tone: [[Biquad; 2]; 2],
    set: (f32, f32),
}
pub struct Platters {
    /// The third one is the ear's.
    sides: [Side; 3],
    rate: f64,
    spin: [f32; 2],
}
impl Platters {
    pub fn new(rate: f64) -> Self {
        let side = || Side { heads: Vec::with_capacity(32), ..Default::default() };
        Self {
            sides: [side(), side(), side()],
            rate,
            spin: [lean_rate(0.008, rate), lean_rate(0.02, rate)],
        }
    }
    pub fn clear(&mut self) {
        for s in &mut self.sides {
            s.heads.clear();
            s.tone.iter_mut().flatten().for_each(Biquad::clear)
        }
    }
    /// `late` is how long ago it had to happen, in seconds.
    pub fn obey(&mut self, side: usize, turn: Turn, late: f64) {
        let heads = &mut self.sides[side].heads;
        let last = heads.last_mut().filter(|h| h.gone.is_none());
        match turn {
            Turn::Lay { sound, from, to, pos, pace, once } => {
                if heads.len() == heads.capacity() {
                    return;
                }
                let rate = sound.rate as f64;
                let (from, to, pos) = (from * rate, to * rate, (pos + late * pace) * rate);
                heads.push(Head { sound, from, to, pos, once, pace, spin: None, age: late, gone: None })
            }
            Turn::Lift { brake } => {
                if let Some(h) = last {
                    h.gone = Some((late, if brake { BRAKE } else { BLINK }, brake))
                }
            }
            Turn::Pace(p) => {
                if let Some(h) = last {
                    h.pace = p;
                    h.spin = None
                }
            }
            Turn::Spin(p) => {
                if let Some(h) = last {
                    h.spin = Some((p, (self.rate * 0.05) as u32))
                }
            }
            Turn::Clear => (),
        }
    }
    /// What goes to the mix and what goes to the echo.
    pub fn next(&mut self, frame: u64, knob: impl Fn(Knob) -> f32) -> ([f32; 2], [f32; 2]) {
        let (mut dry, mut echo) = ([0f32; 2], [0f32; 2]);
        let dt = 1. / self.rate;
        for (i, side) in self.sides.iter_mut().enumerate() {
            let quiet = side.heads.is_empty();
            let mut y = [0f32; 2];
            side.heads.retain_mut(|h| match h.next(dt, self.spin, self.rate) {
                Some(x) => {
                    y = [y[0] + x[0], y[1] + x[1]];
                    true
                }
                None => false,
            });
            if i == 2 {
                dry = [0, 1].map(|c| dry[c] + 0.55 * y[c]);
                continue;
            }
            // The filters ring for a moment after the disc is gone.
            if quiet && side.tone[0][1].still() && side.tone[1][1].still() {
                continue;
            }
            let set = (knob(Knob::DiscHigh(i)), knob(Knob::DiscLow(i)));
            if frame % 16 == 0 && set != side.set {
                side.set = set;
                let [a, b] = &mut side.tone;
                a[0].set(Shape::Low, set.0, 1., self.rate as f32);
                a[1].set(Shape::High, set.1, 1., self.rate as f32);
                b[0].follow(&a[0]);
                b[1].follow(&a[1])
            }
            let (gain, send) = (knob(Knob::DiscGain(i)), knob(Knob::DiscEcho(i)));
            for c in [0, 1] {
                let [low, high] = &mut side.tone[c];
                let x = high.run(low.run(y[c])) * gain;
                dry[c] += x;
                echo[c] += x * send
            }
        }
        (dry, echo)
    }
}
