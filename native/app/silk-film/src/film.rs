//! Motion that can be asked for at any second. Nothing here steps: each spring
//! is worked out from when it was struck, so the same second is always the same
//! picture, forwards, backwards or a frame at a time into a file.
use std::{
    collections::HashMap,
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
    },
};

#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Feel {
    pub omega: f64,
    pub zeta: f64,
}
const fn feel(omega: f64, zeta: f64) -> Feel {
    Feel { omega, zeta }
}
pub const SWAY: Feel = feel(7.4, 0.14);
pub const KNOCK: Feel = feel(26., 0.3);
pub const PRESS: Feel = feel(62., 1.);
pub const BACK: Feel = feel(30., 0.62);
/// The camera: it leaves early and lands on the bar.
pub const CAMERA: Feel = feel(3.1, 1.);
pub const HAND: Feel = feel(15., 0.8);
const SLOW: Feel = feel(7., 1.);

/// How far a spring has gone, 0 to 1, `t` seconds after it was let go.
pub fn rise(t: f64, Feel { omega: w, zeta: z }: Feel) -> f64 {
    if t <= 0. {
        return 0.;
    }
    if z >= 1. {
        return 1. - (-w * t).exp() * (1. + w * t);
    }
    let d = w * (1. - z * z).sqrt();
    1. - (-z * w * t).exp() * ((d * t).cos() + z * w / d * (d * t).sin())
}
/// A thing at rest, struck: how far it is out of its place. Its first swing reaches 1.
pub fn ring(t: f64, Feel { omega: w, zeta: z }: Feel) -> f64 {
    if t <= 0. {
        return 0.;
    }
    let k = (1. - z * z).sqrt();
    (-z * w * t).exp() * (w * k * t).sin() / ((-z / k * z.acos()).exp() * k)
}
/// How long until nobody sees it move.
pub fn calm(f: Feel) -> f64 {
    6. / (f.omega * f.zeta)
}
/// A value told where to go, more than once: each order adds its own way there.
pub fn went(told: &[(f64, f64)], t: f64, feel: Feel) -> f64 {
    let Some(first) = told.first() else { return 0. };
    told.windows(2).take_while(|w| w[1].0 < t).fold(first.1, |v, w| v + (w[1].1 - w[0].1) * rise(t - w[1].0, feel))
}
/// Something that happens at a second.
pub trait At {
    fn at(&self) -> f64;
}
impl At for (f64, f64) {
    fn at(&self) -> f64 {
        self.0
    }
}
/// The first of a sorted list that is after `t`.
pub fn after<T: At>(list: &[T], t: f64) -> usize {
    list.partition_point(|x| x.at() <= t)
}

#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash)]
pub enum Part {
    Drums,
    Bass,
    Chords,
    Lead,
}
pub const PARTS: [Part; 4] = [Part::Drums, Part::Bass, Part::Chords, Part::Lead];
/// What was played, as it is heard: seconds, a MIDI pitch, 0 to 1.
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Played {
    pub at: f64,
    pub long: f64,
    pub pitch: i32,
    pub force: f64,
    pub part: Part,
}
#[derive(Clone, Debug, PartialEq)]
pub struct Section {
    pub at: f64,
    pub name: String,
}
#[derive(Clone, Debug)]
pub struct Chord {
    pub at: f64,
    pub pitches: Vec<i32>,
}
macro_rules! at {
    ($($t:ty),*) => {$(impl At for $t { fn at(&self) -> f64 { self.at } })*};
}
at!(Played, Section, Chord, Cue);

/// How a song sounds: what the scope, the meters and the groove are drawn from.
#[derive(Clone)]
pub struct Sound {
    pub rate: f64,
    pub left: Arc<Vec<f32>>,
    pub right: Arc<Vec<f32>>,
}
/// What a hand did to a control, 0 to 1: when and where it was taken, or its place at any second.
#[derive(Clone)]
pub enum Control {
    Told(Vec<(f64, f64)>),
    By(Arc<dyn Fn(f64) -> f64 + Send + Sync>),
}
#[derive(Clone, Default)]
pub struct Music {
    pub title: String,
    pub artist: String,
    pub seconds: f64,
    pub bpm: f64,
    /// The second its first bar begins.
    pub first: f64,
    pub notes: Vec<Played>,
    pub sections: Vec<Section>,
    pub sound: Option<Sound>,
    pub controls: HashMap<String, Control>,
}

#[derive(Copy, Clone, Debug)]
pub struct Needle {
    /// The second of its side, and which side.
    pub at: f64,
    pub side: i64,
    pub long: f64,
    /// How far down the arm is, and whether the disc turns.
    pub down: f64,
    pub turns: bool,
}
/// What the line of time says.
#[derive(Clone, Debug, Default)]
pub struct Place {
    pub now: f64,
    pub seconds: f64,
    pub marks: Vec<f64>,
}
#[derive(Copy, Clone)]
pub struct Key {
    /// How far down: a hair under 0 as it springs back.
    pub down: f64,
    pub note: Played,
}
#[derive(Copy, Clone, Default)]
pub struct Petal {
    /// How much its note has been played, and how open it is now.
    pub grown: f64,
    pub up: f64,
}

const LOUD: f64 = 60.;
/// A song, looked up: what is where at a second.
pub struct Film {
    pub music: Music,
    pub(crate) by: [Vec<Played>; 4],
    /// How long a bar is, and the second the first one begins.
    pub bar: f64,
    pub first: f64,
    /// When the last note ends.
    pub end: f64,
    /// Where to look.
    pub cues: Vec<Cue>,
    /// Its artist in katakana.
    pub kana: String,
    pub(crate) id: u64,
    pitches: Vec<Vec<Played>>,
    drums: Vec<Vec<Played>>,
    chords: Vec<Chord>,
    loud: Vec<f64>,
    gone: Vec<f64>,
    pub(crate) live: Option<Live>,
}
fn slot(pitch: i32) -> usize {
    pitch.clamp(0, 127) as usize
}
/// Loudness, 0 to 1 over 42 dB.
fn loudness(v: f64) -> f64 {
    (1. + (10. * (v + 1e-9).log10() + 3.) / 42.).clamp(0., 1.)
}
impl Film {
    fn bare(music: Music, kana: String) -> Self {
        static NEXT: AtomicU64 = AtomicU64::new(1);
        Self {
            bar: 240. / music.bpm,
            first: music.first,
            end: 0.,
            cues: vec![Cue { at: 0., on: Shot::Whole }],
            kana,
            id: NEXT.fetch_add(1, Ordering::Relaxed),
            by: Default::default(),
            pitches: vec![Vec::new(); 128],
            drums: vec![Vec::new(); 128],
            chords: Vec::new(),
            loud: Vec::new(),
            gone: Vec::new(),
            live: None,
            music,
        }
    }
    /// `kana`: the artist's name in katakana.
    pub fn new(music: Music, kana: String) -> Self {
        let mut f = Self::bare(music, kana);
        let mut notes = std::mem::take(&mut f.music.notes);
        notes.sort_by(|a, b| a.at.total_cmp(&b.at));
        for n in &notes {
            f.by[n.part as usize].push(*n);
            let keys = if n.part == Part::Drums { &mut f.drums } else { &mut f.pitches };
            keys[slot(n.pitch)].push(*n);
            if n.part != Part::Chords {
                continue;
            }
            match f.chords.last_mut().filter(|c| n.at - c.at < 0.09) {
                Some(c) => c.pitches.push(n.pitch),
                None => f.chords.push(Chord { at: n.at, pitches: vec![n.pitch] }),
            }
        }
        for c in &mut f.chords {
            c.pitches.sort_unstable();
            c.pitches.dedup()
        }
        f.end = notes.iter().fold(0f64, |e, n| e.max(n.at + n.long)).min(f.music.seconds);
        f.music.notes = notes;
        let n = (f.music.seconds * LOUD).ceil() as usize + 2;
        let mut loud: Vec<f64> = match &f.music.sound {
            Some(s) => (0..n).map(|i| {
                let a = ((i as f64 - 0.5) / LOUD * s.rate).floor();
                let to = ((a + (s.rate / LOUD).floor()).max(0.) as usize).min(s.left.len());
                let (mut sum, mut c) = (0., 0.);
                for k in (a.max(0.) as usize..to).step_by(3) {
                    sum += (s.left[k] as f64).powi(2) + (s.right[k] as f64).powi(2);
                    c += 2.
                }
                (sum / f64::max(1., c)).sqrt()
            }).collect(),
            None => (0..n).map(|i| PARTS.iter().map(|p| f.level(*p, i as f64 / LOUD) / 4.).sum()).collect(),
        };
        let top = loud.iter().fold(1e-4, |m: f64, v| m.max(*v));
        let mut all = 0.;
        for v in &mut loud {
            *v /= top;
            all += *v / LOUD;
            f.gone.push(all)
        }
        f.loud = loud;
        f.cues = directed(&f, 4);
        f
    }
    /// It is being made: what comes is not known.
    pub fn grows(&self) -> bool {
        self.live.is_some()
    }
    fn read(&self, a: &[f64], t: f64) -> f64 {
        if let Some(l) = &self.live {
            return l.lately(a, t);
        }
        let x = (t * LOUD).clamp(0., a.len() as f64 - 1.001);
        let i = x as usize;
        a[i] + (a[i + 1] - a[i]) * (x - i as f64)
    }
    /// 0 to 1: its loudest moment is 1.
    pub fn energy(&self, t: f64) -> f64 {
        self.read(&self.loud, t)
    }
    /// All the loudness so far, for what turns with the music.
    pub fn spent(&self, t: f64) -> f64 {
        self.read(&self.gone, t)
    }
    /// How loud one side is, 0 to 1 over 42 dB, in the `long` seconds before.
    pub fn side(&self, i: usize, t: f64, long: f64) -> f64 {
        if let Some(l) = &self.live {
            return l.sides[i];
        }
        let Some(s) = &self.music.sound else { return self.energy(t) };
        let a = if i > 0 { &s.right } else { &s.left };
        let (k, m) = ((t * s.rate).floor() as i64, (s.rate * long).floor() as i64);
        let (mut v, mut n) = (0., 0.);
        for j in ((k - m).max(0)..k).step_by((m / 600).max(1) as usize) {
            v += a.get(j as usize).map_or(0., |x| (*x as f64).powi(2));
            n += 1.
        }
        loudness(v / f64::max(1., n))
    }
    /// The lowest and the highest of the sound in each of `n` stretches from `a` to `b`.
    pub fn shape(&self, a: f64, b: f64, n: usize) -> Vec<[f64; 2]> {
        let w = (b - a) / n as f64;
        (0..n).map(|i| {
            let from = a + i as f64 * w;
            let Some(s) = &self.music.sound else {
                let e = self.energy(from);
                return [-e, e];
            };
            let (from, to) = ((from * s.rate).floor() as i64, ((from + w) * s.rate).floor() as i64);
            (from.max(0)..to).step_by(((to - from) / 40).max(1) as usize).fold([0f64, 0f64], |[lo, hi], k| {
                let of = |a: &[f32]| a.get(k as usize).copied().unwrap_or(0.) as f64;
                let v = (of(&s.left) + of(&s.right)) / 2.;
                [lo.min(v), hi.max(v)]
            })
        }).collect()
    }
    /// How loud one part is, from its notes.
    pub fn level(&self, part: Part, t: f64) -> f64 {
        let list = &self.by[part as usize];
        let mut v = 0f64;
        for (k, n) in list[..after(list, t)].iter().rev().take(12).enumerate() {
            let age = t - n.at;
            if age > n.long + 1. && k > 5 {
                break;
            }
            let gone = if age > n.long { (-(age - n.long) / 0.09).exp() } else { 1. };
            v = v.max(n.force * (-age / if part == Part::Drums { 0.13 } else { 1.6 }).exp() * gone)
        }
        v
    }
    /// The last note of a key, while it can be seen to move.
    pub fn key(&self, pitch: i32, t: f64, drum: bool) -> Option<Key> {
        let list = &if drum { &self.drums } else { &self.pitches }[slot(pitch)];
        let note = *list.get(after(list, t).checked_sub(1)?)?;
        let up = t - note.at - if drum { 0.07 } else { note.long };
        (up <= calm(BACK)).then(|| Key { down: rise(t - note.at, PRESS) - rise(up, BACK), note })
    }
    /// The sound of this moment as a scope draws it, -1 to 1, from where it goes up through nothing.
    pub fn wave(&self, t: f64, n: usize) -> Vec<f64> {
        if let Some(l) = &self.live {
            return l.wave(n);
        }
        let Some(s) = &self.music.sound else {
            let e = self.energy(t) * 0.6;
            return (0..=n).map(|i| (i as f64 * 0.11).sin() * e).collect();
        };
        let of = |a: &[f32], k: i64| if k < 0 { 0. } else { a.get(k as usize).copied().unwrap_or(0.) as f64 };
        let (mut from, span, step) = ((t * s.rate).floor() as i64, (s.rate * 0.024) as i64, s.rate * 0.022 / n as f64);
        for _ in 0..span {
            if of(&s.left, from) <= 0. && of(&s.left, from + 1) > 0. {
                break;
            }
            from += 1
        }
        (0..=n).map(|i| {
            let k = from + (i as f64 * step) as i64;
            (-3..=3).map(|j| of(&s.left, k + j * 2) + of(&s.right, k + j * 2)).sum::<f64>() / 7. * 0.95
        }).collect()
    }
    pub fn needle(&self, t: f64) -> Needle {
        let long = self.music.seconds;
        if let Some(l) = &self.live {
            return l.needle(t, long);
        }
        let down = if self.first < 0.7 { 1. } else { rise(t - self.first + 1., SLOW) };
        Needle { at: t, side: 0, long, down: down - rise(t - self.end - 0.2, SLOW), turns: t > 0.02 && t < long - 0.02 }
    }
    pub fn place(&self, t: f64) -> Place {
        match &self.live {
            Some(l) => l.line.clone(),
            None => Place { now: t, seconds: self.music.seconds, marks: self.music.sections.iter().map(|s| s.at).collect() },
        }
    }
    /// Several blows at once on one thing that swings.
    pub fn shaken(&self, part: Part, t: f64, feel: Feel, only: Option<i32>) -> f64 {
        let (list, far) = (&self.by[part as usize], calm(feel));
        let all = list[..after(list, t)].iter().rev().take_while(|n| t - n.at < far);
        all.filter(|n| only.is_none_or(|p| p == n.pitch)).map(|n| n.force * ring(t - n.at, feel)).sum()
    }
    /// Each note of the scale, from C.
    pub fn petals(&self, t: f64) -> [Petal; 12] {
        if let Some(l) = &self.live {
            return l.petals(self, t);
        }
        let mut out = [Petal::default(); 12];
        for (pitch, list) in self.pitches.iter().enumerate() {
            let p = &mut out[pitch % 12];
            p.grown += list[..after(list, t)].iter().map(|n| rise(t - n.at, BACK) * n.force).sum::<f64>();
            if let Some(Key { note, .. }) = self.key(pitch as i32, t, false) {
                p.up = p.up.max(note.force * (rise(t - note.at, BACK) - rise(t - note.at - note.long, HAND)))
            }
        }
        for p in &mut out {
            p.grown = 1. - (-p.grown / 5.).exp()
        }
        out
    }
    /// What is played between two seconds.
    pub fn between(&self, part: Part, a: f64, b: f64) -> &[Played] {
        let l = &self.by[part as usize];
        let from = after(l, a);
        &l[from..after(l, b).max(from)]
    }
    /// The chord of now, the one before, and how old it is.
    pub fn chord_at(&self, t: f64) -> (Option<&Chord>, Option<&Chord>, f64) {
        let i = after(&self.chords, t);
        let of = |back: usize| i.checked_sub(back).map(|i| &self.chords[i]);
        (of(1), of(2), of(1).map_or(0., |c| t - c.at))
    }
    /// Which bar, and how far through it.
    pub fn beat(&self, t: f64) -> (i64, f64) {
        let b = (t - self.first) / self.bar;
        (b.floor() as i64, b - b.floor())
    }
    pub fn bar_at(&self, k: i64) -> f64 {
        self.first + k as f64 * self.bar
    }
    pub fn section(&self, t: f64) -> &str {
        let s = self.live.as_ref().map_or(&self.music.sections, |l| &l.names);
        after(s, t + 1e-4).checked_sub(1).map_or("", |i| &s[i].name)
    }
    pub fn control(&self, name: &str, t: f64, rest: f64) -> f64 {
        match self.music.controls.get(name) {
            Some(Control::By(f)) => f(t).clamp(0., 1.),
            Some(Control::Told(l)) if !l.is_empty() => went(l, t, HAND).clamp(0., 1.),
            _ => rest,
        }
    }
}

#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash)]
pub enum Shot {
    Whole,
    Disc,
    Leads,
    Screen,
    Beat,
    Keys,
    Master,
}
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Cue {
    pub at: f64,
    pub on: Shot,
}
/// Where to look, from the song itself: four bars of everything, then four near whatever has just come in.
pub fn directed(film: &Film, every: i64) -> Vec<Cue> {
    let star = |p: Part| [Shot::Beat, Shot::Leads, Shot::Screen, Shot::Keys][p as usize];
    let mut out = vec![Cue { at: 0., on: Shot::Whole }];
    let bars = ((film.end - film.first) / film.bar + 0.01).floor() as i64;
    let mut seen: HashMap<Shot, i32> = HashMap::new();
    let many = |p: Part, k: i64| film.between(p, film.bar_at(k) - 0.02, film.bar_at(k + every) - 0.02).iter().map(|n| n.force).sum::<f64>();
    let mut k = every;
    while k + every < bars {
        let (mut on, mut best) = (Shot::Disc, 0.);
        for p in PARTS {
            let v = (many(p, k) + 1.) / (many(p, k - every) + 1.) - 1. - seen.get(&star(p)).copied().unwrap_or(0) as f64 * 0.6;
            if v > best + 0.12 {
                (best, on) = (v, star(p))
            }
        }
        if on == Shot::Disc && seen.contains_key(&Shot::Disc) {
            on = if seen.contains_key(&Shot::Master) { Shot::Keys } else { Shot::Master }
        }
        *seen.entry(on).or_default() += 1;
        out.extend([Cue { at: film.bar_at(k), on }, Cue { at: film.bar_at(k + every), on: Shot::Whole }]);
        k += 2 * every
    }
    out
}
/// A stretch of the way a note goes, `tail` to `head` in px from its start; it gets to the end as it sounds.
pub fn on_way(n: &Played, t: f64, length: f64, speed: f64) -> Option<(f64, f64)> {
    let head = length - (n.at - t) * speed;
    let tail = head - n.long.min(0.16) * speed;
    (head > 0. && tail < length).then(|| (tail.max(0.), head.min(length)))
}

// ---- what is being played now

const KEPT: usize = 1 << 14;
const REMEMBERED: f64 = 14.;
/// A film of what is being played now. Nobody knows how it goes on, so its
/// notes come as they are planned or as a hand plays them, its groove is cut
/// while it sounds, and a side that is full is turned over.
pub(crate) struct Live {
    names: Vec<Section>,
    line: Place,
    heard: i64,
    top: f64,
    snap: Vec<f32>,
    sides: [f64; 2],
    done: f64,
    since: f64,
    on: bool,
    from: i64,
    seen: f64,
    /// What the side that turns has played of each note, and until when it was counted.
    grown: [f64; 12],
    side: i64,
    until: f64,
}
impl Live {
    fn run(&self, t: f64) -> f64 {
        let k = (t - self.since).max(0.);
        self.done + if self.on { k } else { (1. - (-4. * k).exp()) / 4. }
    }
    fn needle(&self, t: f64, long: f64) -> Needle {
        let (all, k) = (self.run(t), t - self.since);
        let side = (all / long).floor();
        let at = all - side * long;
        let down = if self.on {
            rise(k + 0.05, SLOW).min(rise(at + if side > 0. { 0. } else { 1. }, SLOW)) * (1. - rise(at - long + 0.9, SLOW))
        } else {
            1. - rise(k - 0.2, SLOW)
        };
        Needle { at, side: side as i64 + self.from * 1000, long, turns: self.on, down }
    }
    fn lately(&self, a: &[f64], t: f64) -> f64 {
        let x = (t * LOUD).min(self.heard as f64).max(0.);
        let i = (x as i64).max(self.heard - KEPT as i64 + 1);
        let of = |i: i64| a[i.rem_euclid(KEPT as i64) as usize];
        of(i) + (of(self.heard.min(i + 1)) - of(i)) * (x - i as f64)
    }
    fn wave(&self, n: usize) -> Vec<f64> {
        let (s, span) = (&self.snap, self.snap.len() / 2);
        if span == 0 {
            return vec![0.; n + 1];
        }
        let from = (0..span).find(|i| s[*i] <= 0. && s[i + 1] > 0.).unwrap_or(0);
        (0..=n).map(|i| s[from + i * (span - 1) / n] as f64 * 1.9).collect()
    }
    fn petals(&self, film: &Film, t: f64) -> [Petal; 12] {
        let mut out = self.grown.map(|g| Petal { grown: 1. - (-g / 5.).exp(), up: 0. });
        for pitch in (0..128).filter(|p| !film.pitches[*p as usize].is_empty()) {
            if let Some(k) = film.key(pitch, t, false) {
                let p = &mut out[pitch as usize % 12];
                p.up = p.up.max(k.note.force * k.down.clamp(0., 1.))
            }
        }
        out
    }
}
fn put<T: At>(l: &mut Vec<T>, x: T) {
    l.insert(after(l, x.at()), x)
}
impl Film {
    /// A film of what is being played now. `side`: how long a side of its disc is.
    pub fn live(title: &str, artist: &str, kana: String, bpm: f64, side: f64) -> Self {
        let mut f = Self::bare(Music { title: title.into(), artist: artist.into(), bpm, seconds: side, ..Music::default() }, kana);
        (f.loud, f.gone) = (vec![0.; KEPT], vec![0.; KEPT]);
        (f.first, f.end) = (1e9, -1.);
        f.live = Some(Live {
            names: Vec::new(),
            line: Place { now: 0., seconds: side, marks: Vec::new() },
            heard: 0,
            top: 0.08,
            snap: Vec::new(),
            sides: [0.; 2],
            done: -0.25,
            since: -1e9,
            on: false,
            from: 0,
            seen: 0.,
            grown: [0.; 12],
            side: 0,
            until: -1.,
        });
        f
    }
    fn alive(&mut self) -> &mut Live {
        self.live.as_mut().expect("a film that is being played")
    }
    /// The second its bar 0 would have begun, at this tempo.
    pub fn beat_from(&mut self, first: f64, bpm: f64) {
        (self.first, self.bar, self.music.bpm) = (first, 240. / bpm, bpm)
    }
    /// It turns, and the needle goes down.
    pub fn play(&mut self, t: f64, side: f64) {
        let same = side == self.music.seconds;
        let l = self.alive();
        if l.on {
            return;
        }
        l.done = if same { l.run(t) } else { 0. };
        l.from += i64::from(!same);
        (l.since, l.on) = (t, true);
        (self.music.seconds, self.end) = (side, f64::INFINITY)
    }
    /// It comes to a stop by itself, not at once.
    pub fn rest(&mut self, t: f64) {
        let l = self.alive();
        if !l.on {
            return;
        }
        (l.done, l.since, l.on) = (l.run(t), t, false);
        (self.end, self.first) = (t, 1e9);
        self.ahead(t, &[])
    }
    pub fn set_place(&mut self, p: Place) {
        self.alive().line = p
    }
    /// One note, as it was played.
    pub fn strike(&mut self, n: Played) {
        put(&mut self.by[n.part as usize], n);
        put(&mut if n.part == Part::Drums { &mut self.drums } else { &mut self.pitches }[slot(n.pitch)], n);
        if n.part != Part::Chords {
            return;
        }
        let i = after(&self.chords, n.at);
        let near = |i: &usize| self.chords.get(*i).is_some_and(|c| (c.at - n.at).abs() < 0.09);
        match i.checked_sub(1).filter(near).or(Some(i).filter(near)) {
            None => put(&mut self.chords, Chord { at: n.at, pitches: vec![n.pitch] }),
            Some(i) => {
                let p = &mut self.chords[i].pitches;
                if let Err(at) = p.binary_search(&n.pitch) {
                    p.insert(at, n.pitch)
                }
            }
        }
    }
    /// What will sound from `from` on, as it is known now: it takes the place of what was going to.
    pub fn ahead(&mut self, from: f64, notes: &[Played]) {
        for l in self.by.iter_mut().chain(&mut self.pitches).chain(&mut self.drums) {
            l.truncate(after(l, from))
        }
        self.chords.truncate(after(&self.chords, from));
        for n in notes.iter().filter(|n| n.at > from) {
            self.strike(*n)
        }
    }
    /// Whether that note is already in it.
    pub fn has(&self, part: Part, pitch: i32, at: f64) -> bool {
        self.between(part, at - 0.07, at + 0.07).iter().any(|n| n.pitch == pitch)
    }
    /// How long a note lasts, now that it is known: a held key has no end until it is let go.
    pub fn last(&mut self, part: Part, pitch: i32, at: f64, long: f64) {
        let keys = &mut if part == Part::Drums { &mut self.drums } else { &mut self.pitches }[slot(pitch)];
        for l in [&mut self.by[part as usize], keys] {
            let from = after(l, at - 0.07);
            for n in l[from..].iter_mut().take_while(|n| n.at <= at + 0.07).filter(|n| n.pitch == pitch && n.part == part) {
                n.long = long
            }
        }
    }
    /// What came out: how loud each side is as it is measured, and the wave of the moment.
    pub fn hear(&mut self, t: f64, left: f64, right: f64, wave: &[f32]) {
        let (Self { live, loud, gone, by, music, .. }, v) = (&mut *self, left.max(right));
        let l = live.as_mut().expect("a film that is being played");
        l.snap.clear();
        l.snap.extend(wave);
        l.sides = [left, right].map(|v| loudness(v * v));
        l.top = v.max(0.08).max(l.top * 0.9995);
        let to = (t * LOUD).floor() as i64;
        l.heard = l.heard.max(to - KEPT as i64);
        while l.heard < to {
            let was = gone[l.heard.rem_euclid(KEPT as i64) as usize];
            l.heard += 1;
            let i = l.heard.rem_euclid(KEPT as i64) as usize;
            loud[i] = v / l.top;
            gone[i] = was + v / l.top / LOUD
        }
        let side = l.needle(t, music.seconds).side;
        if side != l.side {
            (l.side, l.grown) = (side, [0.; 12])
        }
        for part in &by[1..] {
            for n in &part[after(part, l.until).min(after(part, t))..after(part, t)] {
                l.grown[slot(n.pitch) % 12] += n.force
            }
        }
        l.until = l.until.max(t);
        if t - l.seen >= 2. {
            l.seen = t;
            self.forget(t)
        }
    }
    fn forget(&mut self, t: f64) {
        for l in self.by.iter_mut().chain(&mut self.pitches).chain(&mut self.drums) {
            let k = l.iter().take_while(|n| n.at + n.long.min(60.) < t - REMEMBERED).count();
            l.drain(..k);
        }
        self.chords.drain(..self.chords.len().saturating_sub(40));
        let old = after(&self.cues, t - 8.).saturating_sub(1);
        self.cues.drain(..old);
        let names = &mut self.alive().names;
        names.drain(..after(names, t).saturating_sub(1));
    }
    /// What is on from here: a scene, a progression.
    pub fn name(&mut self, t: f64, name: &str) {
        let names = &mut self.alive().names;
        if names.last().is_none_or(|n| n.name != name) {
            names.push(Section { at: t, name: name.into() })
        }
    }
    /// A hand, or the plan, takes a control somewhere.
    pub fn turn(&mut self, name: &str, t: f64, value: f64) {
        let Control::Told(l) = self.music.controls.entry(name.into()).or_insert_with(|| Control::Told(Vec::new())) else { return };
        if l.last().is_some_and(|x| (x.1 - value).abs() < 1e-3) {
            return;
        }
        l.push((t, value));
        let old = l.iter().skip(1).take_while(|x| x.0 < t - 1.2).count().min(l.len().saturating_sub(2));
        l.drain(..old);
    }
    /// Where to look in the bar that comes: eight of everything, then eight near something that sounds. Asked once a bar.
    pub fn direct(&mut self, bar: i64, on: bool) {
        const LOOKS: [(Shot, Option<Part>); 6] =
            [(Shot::Screen, Some(Part::Chords)), (Shot::Beat, Some(Part::Drums)), (Shot::Keys, Some(Part::Lead)), (Shot::Leads, Some(Part::Bass)), (Shot::Disc, None), (Shot::Master, None)];
        let (next, was) = (bar + 1, self.cues.last().map(|c| c.on));
        let at = self.bar_at(next);
        if !on || next % 16 == 0 {
            if was != Some(Shot::Whole) {
                self.cues.push(Cue { at, on: Shot::Whole })
            }
        } else if next % 16 == 8 {
            let heard = |p: &Option<Part>| p.is_none_or(|p| self.by[p as usize].last().is_some_and(|n| n.at > at - self.bar * 2.));
            let all: Vec<Shot> = LOOKS.iter().filter(|l| heard(&l.1)).map(|l| l.0).collect();
            self.cues.push(Cue { at, on: all[(next / 16) as usize % all.len()] })
        }
    }
}
