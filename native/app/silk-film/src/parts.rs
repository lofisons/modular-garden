//! What the instruments share: their face, their keys, their screens and their
//! controls. Nothing on them moves by itself: a key goes down because its note
//! sounds, a needle goes where the song's own control was taken.
use crate::{
    film::{Film, Part, Played, rise},
    letters::Face,
    pen::{P, Pen, Rgb, Trace, W, joined},
};
use std::f64::consts::TAU;

/// `TALL` is as high as an instrument is on an upright sheet, where each has an arrangement of its own.
pub const WIDE: f64 = 1100.;
pub const HIGH: f64 = 780.;
pub const TALL: f64 = 1190.;
pub const IN: f64 = 530.;
pub const OUT: f64 = 704.;
pub type Box4 = [f64; 4];
/// When it is drawn, and how.
#[derive(Copy, Clone)]
pub struct Now<'a> {
    pub film: &'a Film,
    pub t: f64,
    /// Nothing travels and nothing swings.
    pub still: bool,
    pub tall: bool,
}
pub const NAMES: [&str; 4] = ["BATERÍA", "BAJO", "ACORDES", "MELODÍA"];
pub const LOW: i32 = 48;
pub const KEYS: Box4 = [48., 562., 1004., 188.];
const WHITE: [i32; 7] = [0, 2, 4, 5, 7, 9, 11];
const N: usize = 21;
const DX: f64 = KEYS[2] / N as f64;
pub fn fold(p: i32) -> i32 {
    if (LOW..LOW + 36).contains(&p) {
        return p;
    }
    // the nearest octave that is on it
    if p < LOW { LOW + (p - LOW).rem_euclid(12) } else { LOW + 24 + (p - LOW).rem_euclid(12) }
}
fn white(p: i32) -> bool {
    WHITE.contains(&(p % 12))
}
pub fn key_at(p: i32) -> f64 {
    let slot = (p - LOW) / 12 * 7 + WHITE.iter().position(|w| *w >= p % 12).unwrap_or(0) as i32;
    KEYS[0] + (slot as f64 + if white(p) { 0.5 } else { 0. }) * DX
}
pub const DRUMS: [i32; 3] = [36, 38, 42];
pub fn row(p: i32) -> usize {
    match p {
        36 => 0,
        38 | 39 => 1,
        _ => 2,
    }
}
pub fn face(p: &mut Pen, name: &str, kana: &str, about: &str, tall: bool) {
    let (high, i) = (if tall { TALL } else { HIGH }, p.inks);
    p.plate(WIDE, high);
    p.line(25., 0., 25., high, i.edge, 1.5);
    p.line(1075., 0., 1075., high, i.edge, 1.5);
    p.word(name, 48., 57., 39., W.face(Face::Loud));
    p.word(kana, 250., 53., 18., W.face(Face::Kana).ink(i.soft));
    p.word(about, 1052., 51., 16., W.right().ink(i.soft).max(420.));
    p.line(48., 74., 1052., 74., i.edge, 2.)
}
pub fn keys(p: &mut Pen, Now { film, t, .. }: Now, y: f64, h: f64) {
    let i = p.inks;
    let (light, line) = if i.dark { (i.ink, i.ground) } else { (i.plate, i.ink) };
    let mut down: [Option<(f64, Played)>; 36] = [None; 36];
    for part in [Part::Bass, Part::Chords, Part::Lead] {
        for n in film.between(part, t - 8., t) {
            let Some(k) = film.key(n.pitch, t, false).filter(|k| k.note == *n) else { continue };
            let at = &mut down[(fold(n.pitch) - LOW) as usize];
            if at.is_none_or(|a| a.0 < k.down) {
                *at = Some((k.down, *n))
            }
        }
    }
    let one = |p: &mut Pen, q: i32, x: f64, w: f64, tall: f64, high: f64, color: Rgb, side: Rgb| {
        let k = down[(q - LOW) as usize];
        let d = k.map_or(0., |k| k.0.min(1.));
        let top = tall - high * (1. - d.max(-0.25) * 0.8);
        p.fill(x, y, w, tall, side);
        p.fill(x, y, w, top, color);
        // the ink rises as far as the key was struck
        if let Some((_, n)) = k.filter(|_| d > 0.01) {
            let up = top * (0.3 + 0.62 * n.force) * d;
            p.fill(x, y + top - up, w, up, p.of(n.part));
            p.fill(x, y + top - up - 3., w, 3., i.ground)
        }
        p.border(x, y, w, tall, line, 2.)
    };
    for k in 0..N {
        let q = LOW + (k / 7) as i32 * 12 + WHITE[k % 7];
        one(p, q, KEYS[0] + k as f64 * DX, DX, h, 11., light, if i.dark { i.soft } else { i.edge });
        if q % 12 == 0 {
            let c = if i.dark { i.ground } else { i.ink };
            p.word(&format!("C{}", q / 12 - 1), KEYS[0] + (k as f64 + 0.5) * DX, y + h - 20., 13., W.mid().ink(c))
        }
    }
    let (cap, side) = if i.dark { (i.cap, i.side) } else { (i.ink, i.soft) };
    for q in (LOW..LOW + 36).filter(|q| !white(*q)) {
        one(p, q, key_at(q) - 14., 28., h * 0.61, 9., cap, side)
    }
    p.border(KEYS[0], y, KEYS[2], h, i.edge, 2.)
}
pub fn to_key(n: &Played, at: f64, y: f64) -> Vec<P> {
    let x = key_at(fold(n.pitch));
    vec![[0., at], [x, at], [x, y]]
}

/// The light of a screen: a dot pattern that a kick runs through.
pub fn dots(p: &mut Pen, Now { film, t, still, .. }: Now, [x, y, w, h]: Box4) {
    const GAP: f64 = 11.;
    let kicks: Vec<(f64, f64)> = if still { Vec::new() } else { film.between(Part::Drums, t - 1.1, t).iter().filter(|n| n.pitch == 36).map(|n| (t - n.at, n.force)).collect() };
    let (mx, my, mut live, mut rest) = (x + w / 2., y + h / 2., Trace::default(), Trace::default());
    let mut j = y + GAP;
    while j < y + h - 4. {
        let mut i = x + GAP;
        while i < x + w - 4. {
            let d = (i - mx).hypot(j - my);
            let of = |(age, force): &(f64, f64)| {
                let off = (d - age * 420.) / 34.;
                if off.abs() < 3. { force * (-age * 2.4 - off * off).exp() * 3.4 } else { 0. }
            };
            let r: f64 = kicks.iter().map(of).sum();
            if r > 0.35 { live.dot(i, j, (0.8 + r).min(4.4)) } else { rest.rect(i - 0.7, j - 0.7, 1.4, 1.4) }
            i += GAP
        }
        j += GAP
    }
    p.shape(&rest.done(), p.inks.edge);
    p.shape(&live.done(), p.inks.edge)
}
const RINGS: usize = 4;
const FINE: usize = RINGS * 420;
fn flower(out: &mut Vec<P>, petals: f64, energy: f64, phase: f64) {
    out.clear();
    out.extend((0..FINE).map(|i| {
        let t = i as f64 / (FINE - 1) as f64 * TAU;
        let r = 0.62 + 0.09 * energy + (0.2 + 0.05 * energy) * (petals * t + phase).cos();
        let a = t + 0.39 * (petals * t - phase * 0.7).sin() + phase * 0.32;
        [r * a.cos(), r * a.sin()]
    }))
}
/// The plain proportion of an interval, in semitones: a fifth is 2 to 3.
fn ratio(semis: i32) -> (f64, f64) {
    const JUST: [(f64, f64); 12] = [(1., 1.), (15., 16.), (8., 9.), (5., 6.), (4., 5.), (3., 4.), (5., 7.), (2., 3.), (5., 8.), (3., 5.), (4., 7.), (8., 15.)];
    if semis > 0 && semis % 12 == 0 { (1., 2f64.powi(semis / 12)) } else { JUST[semis.rem_euclid(12) as usize] }
}
/// Each interval is two pendulums going round against each other: 2 to 3 closes in five petals, 8 to 15 in twenty-three.
fn rosette(out: &mut Vec<P>, shape: &[i32], energy: f64, phase: f64) {
    let (all, n) = (if shape.len() > 1 { &shape[1..shape.len().min(RINGS + 1)] } else { &[12][..] }, FINE / RINGS);
    out.clear();
    for k in 0..RINGS {
        let r = if k < all.len() { [1., 0.7, 0.46, 0.28][k] } else { 0. };
        let ((a, b), swing) = (all.get(k).map_or((1., 1.), |s| ratio(*s)), 0.24 + 0.14 * energy);
        let odd = if k % 2 > 0 { -1. } else { 1. };
        let turn = phase * 0.22 * odd;
        out.extend((0..n).map(|i| {
            let t = i as f64 / (n - 1) as f64 * TAU;
            let (u, v) = (a * t + turn, -b * t + turn - phase * 0.3 * odd);
            [r * ((1. - swing) * u.cos() + swing * v.cos()), r * ((1. - swing) * u.sin() + swing * v.sin())]
        }))
    }
}
#[derive(Copy, Clone, PartialEq)]
pub enum Kind {
    Rosette,
    Flower,
}
/// What the chord looks like. One becomes the next: the line itself goes.
fn figure(p: &mut Pen, Now { film, t, still, .. }: Now, [x, y, w, h]: Box4, kind: Kind) {
    let (now, was, age) = film.chord_at(t);
    let bloom = kind == Kind::Flower;
    let (e, k) = ((film.energy(t) * 1.1).min(1.), if still { 1. } else { rise(age, crate::film::Feel { omega: 8., zeta: 0.8 }) });
    let shape = |c: Option<&crate::film::Chord>| c.map_or(vec![0], |c| c.pitches.iter().map(|n| n - c.pitches[0]).collect());
    let (r, mx, my) = (w.min(h) / 2. - 12., x + w / 2., y + h / 2.);
    let first = if now.is_none() { 0. } else if was.is_some() { 1. } else { k };
    let make = |out: &mut Vec<P>, s: &[i32], phase: f64| if bloom { flower(out, (s.len() as f64 + 1.).max(3.), e, phase) } else { rosette(out, s, e, phase) };
    if first == 0. {
        return;
    }
    let held = p.save();
    p.clip_rect(x, y, w, h);
    let (mut a, mut b) = (Vec::new(), Vec::new());
    let (now, was) = (shape(now), was.map(|c| shape(Some(c))));
    for j in (0..if still { 1 } else { 4 }).rev() {
        let phase = 0.4 + film.spent(t) * 1.5 - j as f64 * 0.07 * e;
        make(&mut a, &now, phase);
        if let Some(was) = was.as_ref().filter(|_| k < 1.) {
            make(&mut b, was, phase);
            for (a, b) in a.iter_mut().zip(&b) {
                *a = [0, 1].map(|d| b[d] + (a[d] - b[d]) * k)
            }
        }
        let [u, v] = if bloom { [1.12, 1.06] } else { [1., 1.] };
        let mut line = Trace::default();
        for (i, q) in a.iter().enumerate() {
            let q = [mx + q[0] * r * first * u, my + q[1] * r * first * v];
            if !bloom && i % (FINE / RINGS) == 0 { line.go(q[0], q[1]) } else { line.to(q[0], q[1]) }
        }
        let (c, weight) = if j > 0 { (p.inks.tone, 1.4) } else { (p.inks.ink, if bloom { 3. } else { 2. }) };
        p.alpha = if j > 0 { 0.7 - j as f32 * 0.16 } else { 1. };
        p.smooth(&line.done(), c, weight);
        p.alpha = 1.
    }
    p.back(held)
}
pub fn screen(p: &mut Pen, now: Now, b: Box4, kind: Kind) {
    let ([x, y, w, h], i) = (b, p.inks);
    p.box_(x, y, w, h, i.edge, 3., i.well);
    dots(p, now, b);
    figure(p, now, [x, y + 14., w, h - 20.], kind);
    let (chord, name) = (now.film.chord_at(now.t).0.map_or(String::new(), |c| chord_name(&c.pitches)), now.film.section(now.t).to_uppercase());
    let tag = |p: &mut Pen, s: &str, x: f64, right: bool, face: Face, size: f64| {
        if s.is_empty() {
            return;
        }
        let long = p.wide(s, size, face);
        p.fill(if right { x - long - 5. } else { x - 5. }, y + 9., long + 10., 25., i.well);
        let w = W.face(face).ink(if face == Face::Read { i.soft } else { i.ink });
        p.word(s, x, y + 28., size, if right { w.right() } else { w })
    };
    tag(p, &chord, x + 14., false, Face::Pixel, 22.);
    tag(p, &name, x + w - 14., true, Face::Read, 14.)
}
#[allow(clippy::too_many_arguments)]
pub fn fader(p: &mut Pen, x: f64, y: f64, h: f64, v: f64, level: f64, name: &str, color: Rgb) {
    let i = p.inks;
    p.fill(x - 19., y - 28., 48., 5., color);
    p.line(x, y, x, y + h, i.edge, 3.);
    for k in 0..=10 {
        let (long, at) = (k % 5 == 0, y + k as f64 * h / 10.);
        p.line(x - if long { 17. } else { 12. }, at, x - 7., at, if long { i.edge } else { i.hair }, 1.3)
    }
    p.line(x, y + h * (1. - v), x, y + h, i.tone, 3.);
    let n = (h / 7.).floor();
    for k in 0..n as i32 {
        let k = k as f64;
        p.fill(x + 21., y + h - 5. - k * 7., 9., 4.8, if k >= level * n { i.hair } else if k > n * 0.88 { i.tone } else { i.live })
    }
    let top = p.cap(x - 14., y + h * (1. - v) - 9., 28., 19., 5., 5., i.cap, i.edge, 2.);
    p.line(x - 13., top + 7., x + 13., top + 7., i.ink, 2.);
    p.word(name, x + 5., y + h + 27., 12.5, W.mid().max(62.))
}
/// The faders of the four parts, 73 px apart.
pub fn faders(p: &mut Pen, Now { film, t, .. }: Now, y: f64, h: f64) {
    for (k, part) in crate::film::PARTS.into_iter().enumerate() {
        fader(p, 794. + k as f64 * 73., y, h, film.control(CONTROLS[k], t, 0.7), film.level(part, t), NAMES[k], p.of(part))
    }
}
/// The names a song keeps its four faders by.
pub const CONTROLS: [&str; 4] = ["drums", "bass", "chords", "lead"];
pub const DIALS: [(&str, &str); 6] = [("cutoff", "CORTE"), ("q", "RESON."), ("attack", "ATAQUE"), ("decay", "CAÍDA"), ("sustain", "SOSTÉN"), ("release", "SUELTA")];
/// One of the six controls: `drop` is where its name goes. The cutoff shows what the melody does to it.
pub fn dial(p: &mut Pen, Now { film, t, .. }: Now, k: usize, x: f64, y: f64, size: f64, (drop, words, color): (f64, f64, Option<Rgb>)) {
    let (key, name) = DIALS[k];
    let v = film.control(key, t, 0.5);
    p.knob(x, y, size, v, (k == 0).then(|| (v + film.level(Part::Lead, t) * 0.24).min(1.)));
    p.word(name, x, y + drop, words, crate::pen::Word { color, ..W.mid() })
}
/// The envelope of the melody, and where its last note is on it.
pub fn contour(p: &mut Pen, Now { film, t, .. }: Now, [x, y, w, h]: Box4) {
    let (c, i) = (|k: &str| film.control(k, t, 0.5), p.inks);
    let (a, d, s, r) = (0.04 + 0.2 * c("attack"), 0.06 + 0.24 * c("decay"), 0.12 + 0.76 * c("sustain"), 0.08 + 0.26 * c("release"));
    let (px, py) = (|u: f64| x + 8. + u * (w - 16.), |v: f64| y + h - 8. - v * (h - 18.));
    let hold = 1. - r;
    let all = [[0., 0.], [a, 1.], [a + d, s], [hold, s], [1., 0.]];
    p.box_(x, y, w, h, i.edge, 2., i.well);
    p.smooth(&joined(all.map(|[u, v]| [px(u), py(v)])), i.tone, 2.5);
    for [u, v] in &all[1..4] {
        p.fill(px(*u) - 3., py(*v) - 3., 6., 6., i.ink)
    }
    let Some(n) = film.between(Part::Lead, t - 4., t).last() else { return };
    let age = t - n.at;
    let u = if age < n.long { hold.min(age * 1.1) } else { hold + (age - n.long) * 1.4 };
    let Some(w) = all.windows(2).find(|w| u <= w[1][0]).filter(|_| u < 1.) else { return };
    let k = (u - w[0][0]) / (w[1][0] - w[0][0]).max(1e-6);
    p.round(px(u), py(w[0][1] + (w[1][1] - w[0][1]) * k), 6., i.ground, 2., p.of(Part::Lead))
}
/// A drum's blow as it is seen on what it struck: how far down, 0 when it is another that shows.
pub fn blow(film: &Film, n: &Played, t: f64) -> f64 {
    film.key(n.pitch, t, true).filter(|k| k.note == *n).map_or(0., |k| k.down)
}
/// The blows of a sixteenth, as it is written.
pub fn sixteenth(film: &Film, at: f64) -> &[Played] {
    let six = film.bar / 16.;
    film.between(Part::Drums, at - six * 0.5, at + six * 0.62)
}
/// What goes through a cable of the instrument: where each note is, and its force.
pub fn running(Now { film, t, still, .. }: Now, part: Part, long: f64) -> Vec<(f64, f64)> {
    if still {
        return Vec::new();
    }
    film.between(part, t - 0.6, t).iter().map(|n| ((t - n.at) * (long / 0.32), n.force)).collect()
}
/// A cable's two sockets, and it over them.
pub fn cord(p: &mut Pen, now: Now, part: Part, [a, z, y]: [f64; 3], (sag, spread): (f64, f64)) {
    let (i, c) = (p.inks, p.of(part));
    let move_ = if now.still { 0. } else { now.film.shaken(part, now.t, crate::film::SWAY, None) };
    let sag = sag + (z - a).abs() * spread + move_ * 7.;
    let w = crate::pen::way(crate::pen::curve([a, y], [a + move_ * 9., y + sag], [z + move_ * 9., y + sag], [z, y]));
    p.vein(&w, 0., w.long, 7.5, 2.25, c, &running(now, part, w.long));
    for x in [a, z] {
        p.round(x, y, 10., i.edge, 2., c);
        p.round(x, y, 4., i.edge, 1.5, i.well)
    }
}
pub fn socket(p: &mut Pen, x: f64, y: f64, name: &str, up: f64) {
    let i = p.inks;
    p.word(name, x, y - up, 13., W.mid());
    p.round(x, y, 14., i.edge, 2., i.cap);
    p.round(x, y, 8., i.edge, 1.5, i.well)
}

pub const NOTE: [&str; 12] = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
/// The name of what is held, whichever of its notes is the lowest.
pub fn chord_name(pitches: &[i32]) -> String {
    const KNOWN: [(&str, &[i32]); 24] = [("", &[0, 4, 7]), ("m", &[0, 3, 7]), ("maj7", &[0, 4, 7, 11]), ("m7", &[0, 3, 7, 10]), ("7", &[0, 4, 7, 10]), ("maj9", &[0, 2, 4, 7, 11]), ("m9", &[0, 2, 3, 7, 10]), ("9", &[0, 2, 4, 7, 10]), ("sus4", &[0, 5, 7]), ("sus2", &[0, 2, 7]), ("add9", &[0, 2, 4, 7]), ("m(add9)", &[0, 2, 3, 7]), ("6", &[0, 4, 7, 9]), ("m6", &[0, 3, 7, 9]), ("6/9", &[0, 2, 4, 7, 9]), ("dim", &[0, 3, 6]), ("m7♭5", &[0, 3, 6, 10]), ("aug", &[0, 4, 8]), ("7sus4", &[0, 5, 7, 10]), ("m11", &[0, 2, 3, 5, 7, 10]), ("maj7", &[0, 4, 11]), ("m7", &[0, 3, 10]), ("7", &[0, 4, 10]), ("5", &[0, 7])];
    let Some(low) = pitches.iter().min().map(|p| p.rem_euclid(12)) else { return String::new() };
    let note = |p: i32| NOTE[p.rem_euclid(12) as usize];
    let mut roots = vec![low];
    for p in pitches {
        let p = p.rem_euclid(12);
        if !roots.contains(&p) {
            roots.push(p)
        }
    }
    for root in &roots {
        let mut set: Vec<i32> = roots.iter().map(|p| (p - root).rem_euclid(12)).collect();
        set.sort_unstable();
        if let Some((n, _)) = KNOWN.iter().find(|k| k.1 == set) {
            let over = if *root == low { String::new() } else { format!("/{}", note(low)) };
            return format!("{}{n}{over}", note(*root));
        }
    }
    note(low).into()
}
