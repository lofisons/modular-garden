//! A sampler: two bars of the song itself, cut in sixteen. A pad goes down
//! while its piece is the one that sounds, as hard as that piece is loud.
use crate::{
    film::{BACK, Film, PARTS, PRESS, Part, Played, rise},
    letters::Face,
    parts::{Box4, CONTROLS, DRUMS, IN, NAMES, Now, dial, face, fader},
    pen::{P, Pen, Rgb, Trace, W},
};
use std::{cell::RefCell, sync::Arc};

const X: f64 = 48.;
const Y: f64 = 94.;
const WIDE: f64 = 1004.;
/// How it is arranged, lying or upright.
struct Set {
    wave: f64,
    size: f64,
    at: P,
    lane: Box4,
}
const GAP: f64 = 12.;
const LAID: Set = Set { wave: 150., size: 109., at: [580., 268.], lane: [128., 590., 412., 36.] };
const STOOD: Set = Set { wave: 176., size: 154., at: [400., 296.], lane: [142., 1008., 910., 35.] };
fn set(tall: bool) -> &'static Set {
    if tall { &STOOD } else { &LAID }
}
/// The two bars that are in it.
#[derive(Copy, Clone)]
struct Cut {
    from: f64,
    two: f64,
    /// Which piece sounds.
    piece: i64,
    k: i64,
}
fn cut_at(film: &Film, t: f64) -> Cut {
    let two = film.bar * 2.;
    let k = ((t - film.first) / two).floor();
    let from = film.first + k * two;
    Cut { from, two, piece: ((t - from) / two * 16.) as i64, k: k as i64 }
}
/// From the foot, as they are played: 1 to 4 below, 13 to 16 on top.
fn place(i: usize, s: &Set) -> P {
    [s.at[0] + (i % 4) as f64 * (s.size + GAP), s.at[1] + (3 - i / 4) as f64 * (s.size + GAP)]
}
struct Pieces {
    of: (u64, i64),
    shape: Vec<[f64; 2]>,
    loud: [f64; 16],
    part: [Option<Part>; 16],
}
#[derive(Default)]
pub struct Kept(RefCell<Option<Arc<Pieces>>>);
fn pieces(film: &Film, c: Cut, kept: &Kept) -> Arc<Pieces> {
    let of = (film.id, c.k);
    // of one that is being played, its two bars are not whole yet
    if let Some(p) = kept.0.borrow().as_ref().filter(|p| p.of == of && !film.grows()) {
        return p.clone();
    }
    let shape = film.shape(c.from, c.from + c.two, 512);
    let top = shape.iter().map(|s| s[1] - s[0]).fold(0.05, f64::max);
    let part = std::array::from_fn(|i| {
        let a = c.from + i as f64 * c.two / 16.;
        let much = |p: Part| film.between(p, a - 0.03, a + c.two / 16. - 0.03).iter().map(|n| n.force).sum::<f64>() * [1.2, 1., 0.6, 1.][p as usize];
        PARTS.into_iter().fold((None, 0.), |best, p| if much(p) > best.1 { (Some(p), much(p)) } else { best }).0
    });
    let loud = std::array::from_fn(|i| shape[i * 32..i * 32 + 32].iter().map(|s| (s[1] - s[0]) / top).fold(0., f64::max));
    let out = Arc::new(Pieces { of, shape: shape.iter().map(|s| s.map(|v| v / top * 2.)).collect(), loud, part });
    *kept.0.borrow_mut() = Some(out.clone());
    out
}
/// How high and how low the notes of a part go.
pub fn span(list: &[Played]) -> (f64, f64) {
    list.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(lo, hi), n| (lo.min(n.pitch as f64), hi.max(n.pitch as f64)))
}
pub fn draw(p: &mut Pen, now: Now, kept: &Kept) {
    let (Now { film, t, still, tall }, i) = (now, p.inks);
    let s = set(tall);
    let (big, c) = (s.size / 109., cut_at(film, t));
    let (all, live, share) = (pieces(film, c, kept), t < film.end + 0.1 && c.k >= 0, (t - c.from) / c.two);
    face(p, "SP–16", "サンプラー", "TALLER DE CORTES", tall);
    // the two bars, with their cuts
    p.box_(X, Y, WIDE, s.wave, i.edge, 3., i.well);
    let (mid, half, dx) = (Y + s.wave / 2., s.wave / 2. - 12., (WIDE - 4.) / 512.);
    let wave = |p: &mut Pen, a: usize, b: usize, color: Rgb, [x, y]: P| {
        let mut q = Trace::default();
        for (k, [lo, hi]) in all.shape.iter().enumerate().take(b).skip(a) {
            q.rect(X + 2. + k as f64 * dx + x, mid - hi * half + y, dx * 0.62, ((hi - lo) * half).max(1.5))
        }
        p.shape(&q.done(), color)
    };
    let at = (share * 512.).clamp(0., 512.) as usize;
    let piece = usize::try_from(c.piece).ok().filter(|_| live);
    if let Some(k) = piece {
        p.fill(X + 2. + k as f64 * 32. * dx, Y + 2., 32. * dx, s.wave - 4., i.cap);
        if !still {
            wave(p, k * 32, at, i.tone, [2.5, 3.])
        }
    }
    wave(p, 0, at, i.ink, [0., 0.]);
    wave(p, at, 512, i.edge, [0., 0.]);
    for k in 1..16 {
        let x = X + 2. + k as f64 * 32. * dx;
        p.line(x, Y + 2., x, Y + s.wave - 2., if k % 4 > 0 { i.hair } else { i.edge }, 1.5)
    }
    if live {
        let x = X + 2. + share * 512. * dx;
        p.line(x, Y - 6., x, Y + s.wave + 6., i.tone, 3.)
    }
    // the pads: square, each with its own piece of the wave
    for k in 0..16 {
        let ([x, y], hot) = (place(k, s), piece == Some(k));
        let a = c.from + k as f64 * c.two / 16.;
        let on = if live && !still { rise(t - a, PRESS) - rise(t - a - c.two / 16. * 0.8, BACK) } else { f64::from(hot) };
        let down = on * (0.35 + 0.65 * all.loud[k]);
        let (face, edge) = if hot { (i.well, i.ink) } else { (i.cap, i.edge) };
        let top = p.cap(x, y, s.size, s.size, 10. * (1. - down * 0.85), 10., face, edge, 2.4);
        let mut q = Trace::default();
        for (j, [lo, hi]) in all.shape[k * 32..k * 32 + 32].iter().enumerate() {
            q.rect(x + (9. + j as f64 * 2.85) * big, top + (58. - hi * 30.) * big, 1.8 * big, ((hi - lo) * 30. * big).max(1.2))
        }
        let part = all.part[k].map(|q| p.of(q));
        p.shape(&q.done(), if hot { part.unwrap_or(i.ink) } else { i.soft });
        p.word(&format!("{:02}", k + 1), x + 9., top + 20. * big, 14. * big, W.face(Face::Pixel).ink(if hot { i.ink } else { i.soft }));
        if let Some(c) = part {
            p.fill(x + s.size - 19. * big, top + 9. * big, 10. * big, 10. * big, c)
        }
    }
    for k in 0..6 {
        let (f, g, h) = ((k % 2) as f64, (k % 3) as f64, k as i32);
        let [x, y] = if tall { [122. + f * 150., 348. + (h / 2) as f64 * 134.] } else { [91. + g * 88., 316. + (h / 3) as f64 * 122.] };
        dial(p, now, k, x, y, if tall { 88. } else { 70. }, if tall { (64., 13., None) } else { (52., 12., None) })
    }
    for (k, part) in PARTS.into_iter().enumerate() {
        let z = k as f64;
        let [x, y, h] = if tall { [78. + z * 80., 766., 170.] } else { [350. + z * 58., 302., 172.] };
        fader(p, x, y, h, film.control(CONTROLS[k], t, 0.7), film.level(part, t), "", p.of(part))
    }
    // the notes of those two bars, a line for each part
    let [lx, ly, lw, lh] = s.lane;
    let y = if tall { 974. } else { IN + 16. };
    p.line(48., y, if tall { 1052. } else { 556. }, y, i.edge, 2.);
    p.word("DOS COMPASES", 48., ly - 14., 13., W.ink(i.soft));
    if c.k >= 0 {
        p.word(&format!("{:02}–{:02}", c.k * 2 + 1, c.k * 2 + 2), lx + lw, ly - 13., 17., W.right().face(Face::Pixel).ink(i.soft))
    }
    for (j, part) in PARTS.into_iter().enumerate() {
        let y = ly + j as f64 * (lh + 5.);
        p.word(NAMES[j], 48., y + 23., 12.5, W.max(74.));
        p.box_(lx, y, lw, lh, i.edge, 1.5, i.well);
        let list = film.between(part, c.from - 1e-3, c.from + c.two - 1e-3);
        let (low, high) = span(list);
        for n in list {
            let x = lx + 2. + (n.at - c.from) / c.two * (lw - 4.);
            let row = if part == Part::Drums {
                if n.pitch == DRUMS[0] { 1. } else if n.pitch == DRUMS[2] { 0. } else { 0.5 }
            } else if high > low {
                (high - n.pitch as f64) / (high - low)
            } else {
                0.5
            };
            let w = (n.long / c.two * (lw - 4.) - 1.).min(lx + lw - 3. - x).max(4.);
            let color = if t < n.at { i.edge } else if t < n.at + n.long + 0.08 { p.of(part) } else { i.soft };
            p.fill(x, y + 5. + row * (lh - 15.), if part == Part::Drums { 5. } else { w }, 5., color)
        }
    }
    if live {
        let x = lx + 2. + share * (lw - 4.);
        p.line(x, ly - 4., x, ly + 4. * lh + 19., i.tone, 2.)
    }
}
pub fn route(n: &Played, film: &Film, tall: bool) -> Vec<P> {
    let s = set(tall);
    let [x, y] = place(cut_at(film, n.at + film.bar / 48.).piece.clamp(0, 15) as usize, s);
    let (top, side, mid) = (if tall { 283. } else { IN }, s.at[0] - 12., x + s.size / 2.);
    vec![[0., top], [side, top], [side, y - GAP / 2.], [mid, y - GAP / 2.], [mid, y + 2.]]
}

#[cfg(test)]
#[test]
fn two_bars_in_sixteen_pieces() {
    let f = Film::new(crate::film::Music { seconds: 40., bpm: 120., first: 0.5, ..Default::default() }, String::new());
    let c = cut_at(&f, 0.5);
    assert_eq!((c.from, c.two, c.piece, c.k), (0.5, 4., 0, 0));
    assert_eq!(cut_at(&f, 4.4).piece, 15);
    assert_eq!((cut_at(&f, 4.51).k, cut_at(&f, 0.1).k), (1, -1))
}
