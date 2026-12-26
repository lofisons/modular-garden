//! The two that every scene has: the turntable, whose groove is the song
//! itself, and the master, which is what is heard.
use crate::{
    film::{Film, KNOCK, Part},
    letters::Face,
    parts::Now,
    pen::{Pen, Trace, W, joined},
};
use std::{cell::RefCell, collections::HashMap, f64::consts::TAU, sync::Arc};
use tiny_skia::{IntSize, Path, Pixmap};

const C: [f64; 2] = [220., 240.];
const PIVOT: [f64; 2] = [461., 103.];
const ARM: f64 = 262.;
/// Where round the disc the needle touches a groove `r` from the middle.
fn touch(r: f64) -> f64 {
    let (x, y) = (PIVOT[0] - C[0], PIVOT[1] - C[1]);
    let far = x.hypot(y);
    y.atan2(x) + ((far * far + r * r - ARM * ARM) / (2. * far * r)).acos()
}
/// Line: words on its label. Flower: its song has opened it.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash)]
pub enum Side {
    Line,
    Flower,
}
/// A square picture for the disc.
#[derive(Clone)]
pub struct Cover {
    print: Arc<Pixmap>,
    lit: Option<Path>,
    dark: Option<Path>,
}
impl Cover {
    /// `rgba`: a square of `n` × `n`, not premultiplied, already as it is to be seen.
    pub fn new(n: u32, mut rgba: Vec<u8>) -> Option<Self> {
        if n == 0 || rgba.len() != (n * n * 4) as usize {
            return None;
        }
        for p in rgba.as_chunks_mut::<4>().0 {
            let a = p[3] as u32;
            for c in &mut p[..3] {
                *c = (*c as u32 * a / 255) as u8
            }
        }
        // its light, at 56 × 56: each the mean of what it covers
        const M: usize = 56;
        let of = |i: usize, j: usize| {
            let (n, span) = (n as usize, |k: usize| (k * n as usize / M, ((k + 1) * n as usize / M).max(k * n as usize / M + 1)));
            let ((a, b), (c, d)) = (span(i), span(j));
            let all = (c..d.min(n)).flat_map(|y| (a..b.min(n)).map(move |x| (y * n + x) * 4));
            let (mut v, mut k) = (0., 0.);
            for o in all {
                v += 0.3 * rgba[o] as f64 + 0.59 * rgba[o + 1] as f64 + 0.11 * rgba[o + 2] as f64;
                k += 255.
            }
            if k > 0. { v / k } else { 0. }
        };
        let light: Vec<f64> = (0..M * M).map(|i| of(i % M, i / M)).collect();
        let mut all = light.clone();
        all.sort_by(f64::total_cmp);
        let lo = all[(all.len() as f64 * 0.04) as usize];
        let hi = all[(all.len() as f64 * 0.96) as usize].max(lo + 0.05);
        // through a screen at 45°: its light as dots, and its shadow
        let (gap, [mut lit, mut dark]) = (3.6 / 2f64.sqrt(), [Trace::default(), Trace::default()]);
        for j in -28..=28 {
            for i in (-28..=28).filter(|i| (i + j) % 2 == 0) {
                let (x, y) = (i as f64 * gap, j as f64 * gap);
                if x.hypot(y) > 72. {
                    continue;
                }
                let spot = |v: f64| ((v + 70.) / 140. * (M - 1) as f64).round().clamp(0., (M - 1) as f64) as usize;
                let v = ((light[spot(y) * M + spot(x)] - lo) / (hi - lo)).clamp(0., 1.);
                for (path, k) in [(&mut lit, v), (&mut dark, 1. - v)] {
                    let r = k.sqrt() * 2.35;
                    if r > 0.35 {
                        path.dot(x, y, r)
                    }
                }
            }
        }
        let print = Pixmap::from_vec(rgba, IntSize::from_wh(n, n)?)?;
        Some(Self { print: Arc::new(print), lit: lit.done(), dark: dark.done() })
    }
}
#[derive(Copy, Clone, Debug, PartialEq, Default)]
pub enum Print {
    /// As dots of ink.
    #[default]
    Dots,
    /// As it is.
    Photo,
}
/// What is on the disc: its words, whether they go below, and a picture.
#[derive(Clone)]
pub struct Label {
    /// Without any, the artist's name in katakana.
    pub words: String,
    pub under: bool,
    pub cover: Option<Cover>,
    pub print: Print,
}
impl Default for Label {
    fn default() -> Self {
        Self { words: String::new(), under: true, cover: None, print: Print::Dots }
    }
}

/// The song as a groove: as wide as each moment is loud.
#[derive(Copy, Clone)]
struct Cut {
    turn: f64,
    pitch: f64,
    outer: f64,
    gap: f64,
    long: f64,
    start: f64,
}
impl Cut {
    fn new(side: Side, long: f64, start: f64) -> Self {
        let (inner, outer, gap) = if side == Side::Line { (100., 190., 3.6) } else { (152., 190., 2.5) };
        let turn = (long * gap / (outer - inner)).max(1.8);
        Self { turn, pitch: ((outer - inner) * turn / long).min(gap * 1.4), outer, gap, long, start }
    }
    fn radius(&self, s: f64) -> f64 {
        self.outer - s.clamp(0., self.long) / self.turn * self.pitch
    }
    fn ribbon(&self, film: &Film, from: f64, to: f64) -> Option<Path> {
        let n = ((to - from) / 1.8 * 170.).ceil().max(2.) as usize;
        let edge = |i: usize, way: f64| {
            let s = from + (to - from) * i as f64 / n as f64;
            let (r, w) = (self.radius(s), self.gap * (0.1 + 0.3 * film.energy(self.start + s)) * way);
            let a = touch(r) - s / self.turn * TAU;
            [a.cos() * (r + w), a.sin() * (r + w)]
        };
        joined((0..=n).map(|i| edge(i, 1.)).chain((0..=n).rev().map(|i| edge(i, -1.))))
    }
}
/// The turns of a groove that were already worked out.
#[derive(Default)]
pub struct Rings(RefCell<HashMap<Ring, Arc<Option<Path>>>>);
/// Which film, which side of the disc, which side of the song, and which turn.
type Ring = (u64, Side, i64, usize);
impl Rings {
    fn of(&self, key: Ring, make: impl FnOnce() -> Option<Path>) -> Arc<Option<Path>> {
        let mut all = self.0.borrow_mut();
        if all.len() > 4000 {
            all.clear()
        }
        all.entry(key).or_insert_with(|| Arc::new(make())).clone()
    }
}

pub fn deck(p: &mut Pen, now: Now, side: Side, words: &Label, rings: &Rings) {
    let (Now { film, t, still, .. }, i) = (now, p.inks);
    let n = film.needle(t);
    let c = Cut::new(side, n.long, t - n.at);
    let turn = n.at / c.turn * TAU;
    p.plate(536., 480.);
    p.round(C[0], C[1], 205., i.edge, 2., i.well);
    p.turned(C[0], C[1], if still { 0. } else { turn }, |p| {
        for k in 0..120 {
            let (a, long) = (k as f64 * TAU / 120., k % 5 == 0);
            let from = if long { 198.5 } else { 201. };
            p.line(a.cos() * from, a.sin() * from, a.cos() * 203.5, a.sin() * 203.5, if long { i.edge } else { i.hair }, 1.5)
        }
    });
    p.round(C[0], C[1], 195., i.edge, 2., i.plate);
    p.turned(C[0], C[1], turn, |p| {
        // what has not been made yet is a bare disc
        for k in 0..(n.long / c.turn).ceil() as usize {
            let from = k as f64 * c.turn;
            let to = n.long.min(from + c.turn);
            let (past, here) = (to <= n.at, from < n.at && n.at < to);
            if past || !film.grows() {
                let ring = rings.of((film.id, side, n.side, k), || c.ribbon(film, from, to));
                p.shape(&ring, if past { i.ink } else { i.edge })
            }
            if here {
                p.shape(&c.ribbon(film, from, n.at), i.ink)
            }
            if film.grows() && !past {
                break;
            }
        }
    });
    p.turned(C[0], C[1], if still { 0. } else { turn }, |p| if side == Side::Flower { bloom(p, now) } else { label(p, film, words) });
    // the arm: its needle is where the song is
    let r = c.radius(n.at);
    let a = touch(r);
    let aim = (C[1] + a.sin() * r - PIVOT[1]).atan2(C[0] + a.cos() * r - PIVOT[0]);
    let turn = 1.47 + (aim - 1.47) * n.down;
    let up = (1. - n.down) * 8. + if still { 0. } else { film.shaken(Part::Drums, t, KNOCK, Some(36)).max(0.) * 1.4 };
    p.round(PIVOT[0], PIVOT[1], 38., i.edge, 2., i.plate);
    p.circle(PIVOT[0], PIVOT[1], 30., i.hair, 1.5);
    p.box_(484., 236., 20., 10., i.edge, 2., i.cap);
    if up > 0.2 {
        p.turned(PIVOT[0], PIVOT[1] + up, turn, |p| p.line(0., 0., ARM, 0., i.side, 9.))
    }
    p.turned(PIVOT[0], PIVOT[1] - up * 0.4, turn, |p| {
        p.line(-58., 0., ARM - 26., 0., i.edge, 12.);
        p.line(-58., 0., ARM - 27., 0., i.cap, 8.);
        p.box_(-62., -16., 26., 32., i.edge, 2., i.cap);
        for k in 0..5 {
            let x = -57. + k as f64 * 4.;
            p.line(x, -15., x, 15., i.edge, 1.)
        }
        p.round(0., 0., 18., i.edge, 2., i.cap);
        p.disc(0., 0., 6., i.edge);
        p.translate(ARM - 28., 0.);
        p.box_(-6., -11., 40., 22., i.edge, 2., i.cap);
        p.fill(20., -6., 9., 12., if n.turns && n.down > 0.5 { i.tone } else { i.edge })
    });
    p.word("33", 30., 42., 22., W.face(Face::Loud));
    // no face of Silk's has a third
    p.word("1", 71., 34., 11., W);
    p.line(76., 41., 84., 27., i.ink, 1.5);
    p.word("3", 83., 42., 11., W);
    p.word("PHONO", 505., 38., 13., W.right().ink(i.soft));
    p.round(47., 428., 17., i.edge, 2., i.well);
    if n.turns { p.round(47., 428., 11., i.edge, 1.5, i.live) } else { p.round(47., 428., 12.5, i.edge, 1.5, i.cap) }
    p.word(&format!("{:.0}", film.music.bpm), 505., 446., 25., W.right().face(Face::Pixel));
    p.word("BPM", 505., 420., 13., W.right().ink(i.soft))
}
fn label(p: &mut Pen, film: &Film, l: &Label) {
    let (i, title) = (p.inks, film.music.title.as_str());
    let said = [&l.words, &film.kana, &film.music.artist].into_iter().find(|s| !s.is_empty()).map_or("", |s| s.as_str());
    let size = |most: f64, long: f64| most.min(long / (said.chars().count() as f64).max(5.));
    p.round(0., 0., 93., i.edge, 1.5, i.well);
    if let Some(c) = &l.cover {
        let held = p.save();
        let mut round = Trace::default();
        round.dot(0., 0., 70.);
        p.clip(&round.done().expect("a circle"));
        if l.print == Print::Photo {
            p.picture(c.print.as_ref().as_ref(), -70., -70., 140.)
        } else if i.dark {
            p.shape(&c.lit, i.ink)
        } else {
            p.fill(-70., -70., 140., 140., i.ground);
            p.shape(&c.dark, i.ink)
        }
        p.back(held);
        p.circle(0., 0., 70., i.edge, 1.5);
        p.ringed(said, 74., size(15., 260.), Face::Kana, i.ink, l.under)
    } else {
        p.circle(0., 0., 47., i.hair, 1.5);
        p.circle(0., 0., 41., i.hair, 1.5);
        p.ringed(title, 62., (270. / (title.chars().count() as f64).max(6.)).min(20.), Face::Loud, i.ink, !l.under);
        p.ringed(said, 62., size(16., 200.), Face::Kana, i.soft, l.under)
    }
    p.round(0., 0., 7., i.edge, 2., i.plate)
}
/// Twelve petals, one a note of the scale. Each grows with how much it has been played and opens when it sounds.
fn bloom(p: &mut Pen, Now { film, t, .. }: Now) {
    let (open, i) = (film.petals(t), p.inks);
    for k in 0..12 {
        // by fifths, so that the notes of one key are together
        let crate::film::Petal { grown, up } = open[k * 7 % 12];
        let (r, w) = (74. + 34. * grown + 30. * up, 8. + 7. * grown + 5. * up);
        p.turned(0., 0., k as f64 * TAU / 12., |p| {
            let mut leaf = Trace::default();
            leaf.to(0., -50.);
            leaf.curve([-w * 0.8, -62.], [-w * 1.7, -r + 16.], [0., -r]);
            leaf.curve([w * 1.7, -r + 16.], [w * 0.8, -62.], [0., -50.]);
            let leaf = leaf.done();
            p.shape(&leaf, if grown > 0. || up > 0.01 { i.channels[k % 8] } else { i.plate });
            p.stroke(&leaf, if up > 0.05 { i.ink } else { i.edge }, 2.);
            if grown > 0. {
                p.line(0., -58., 0., -r + 14., if i.dark { i.ground } else { i.ink }, 1.5)
            }
        })
    }
    p.round(0., 0., 47., i.edge, 2., i.well);
    p.circle(0., 0., 38., i.hair, 1.5);
    p.circle(0., 0., 29., i.hair, 1.5);
    p.disc(-34., 0., 3., i.tone);
    p.round(0., 0., 7., i.edge, 2., i.plate)
}
pub fn master(p: &mut Pen, Now { film, t, still, .. }: Now, w: f64, h: f64) {
    let (i, high) = (p.inks, h > 400.);
    let (x, y, wide, tall, end) = (30., 58., w - 60., h - if high { 206. } else { 134. }, w - 31.);
    p.plate(w, h);
    p.word("MASTER", 30., 41., 21., W.face(Face::Loud));
    p.word("ステレオ", 163., 40., 15., W.face(Face::Kana).ink(i.soft));
    p.word("L + R", end, 39., 14., W.right().ink(i.soft));
    p.box_(x, y, wide, tall, i.edge, 2., i.well);
    for k in 1..8 {
        let u = x + k as f64 * wide / 8.;
        p.line(u, y + 2., u, y + tall - 2., i.hair, 1.)
    }
    let mid = y + tall / 2.;
    p.line(x, mid, x + wide, mid, i.hair, 1.);
    let slip = if still { 0. } else { film.shaken(Part::Drums, t, KNOCK, None) * 5. + film.energy(t) * 1.5 };
    let wave: Vec<[f64; 2]> = film.wave(t, 238).into_iter().enumerate().map(|(k, v)| [x + k as f64 * wide / 238., mid - v.tanh() * (tall * 0.45).min(110.)]).collect();
    let held = p.save();
    p.clip_rect(x + 1., y + 1., wide - 2., tall - 2.);
    p.smooth(&joined(wave.iter().map(|q| [q[0] + slip * 0.7, q[1] + slip])), i.tone, 2.5);
    p.smooth(&joined(wave), i.ink, 2.5);
    p.back(held);
    let (place, name) = (film.place(t), film.section(t));
    let left = format!("−{}", clock((place.seconds - place.now).max(0.)));
    let (foot, bar, n) = if high { (h - 74., 17., ((end - 50.) / 8.).floor()) } else { (196., 13., 36.) };
    for k in 0..2 {
        let (y, v) = (foot + k as f64 * (bar + 7.), film.side(k, t, 0.05));
        p.word(["L", "R"][k], 30., y + bar - 2., 13., W.ink(i.soft));
        for k in 0..n as i32 {
            let k = k as f64;
            p.fill(50. + k * 8., y, 5.5, bar, if k >= v * n { i.hair } else if k > n * 0.9 { i.tone } else { i.live })
        }
    }
    let pixel = W.right().face(Face::Pixel);
    if high {
        p.word(&name.to_uppercase(), 30., h - 104., 17., W.max(wide - 110.).ink(i.soft));
        p.word(&left, end, h - 101., 28., pixel)
    } else {
        p.word(name, end, 208., 15., W.right().max(140.).ink(i.soft));
        p.word(&left, end, 231., 21., pixel)
    }
}
pub fn clock(s: f64) -> String {
    format!("{}:{:02}", (s / 60.) as i64, (s % 60.) as i64)
}
