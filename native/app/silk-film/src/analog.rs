//! A modular that is played by the song: an oscillator is the bass, the other
//! the melody, and the screen is the interval between them.
use crate::{
    film::{Feel, Film, Part, Played, after, rise},
    letters::Face,
    parts::{Box4, IN, NOTE, Now, blow, contour, cord, dial, dots, face, row, sixteenth, socket},
    pen::{P, Pen, W, joined},
};
use std::f64::consts::TAU;

/// Where each thing is, lying or upright.
struct Set {
    osc: [Box4; 2],
    scope: Box4,
    ring: [f64; 3],
    beat: P,
    row: f64,
    foot: P,
}
const LAID: Set = Set { osc: [[48., 108., 226., 104.], [48., 268., 226., 104.]], scope: [316., 92., 468., 300.], ring: [938., 260., 1.], beat: [830., 108.], row: 462., foot: [610., 122.] };
const STOOD: Set = Set { osc: [[48., 556., 490., 136.], [562., 556., 490., 136.]], scope: [48., 94., 640., 420.], ring: [880., 310., 1.42], beat: [712., 108.], row: 762., foot: [946., 204.] };
fn set(tall: bool) -> &'static Set {
    if tall { &STOOD } else { &LAID }
}
/// What each interval is, as two whole numbers: what a scope draws of it.
const RATIO: [(u32, u32); 12] = [(1, 1), (16, 15), (9, 8), (6, 5), (5, 4), (4, 3), (7, 5), (3, 2), (8, 5), (5, 3), (7, 4), (15, 8)];
/// The last note of a part, and the one before.
fn last(film: &Film, part: Part, t: f64) -> [Option<Played>; 2] {
    let l = &film.by[part as usize];
    let i = after(l, t);
    [1, 2].map(|k| i.checked_sub(k).map(|i| l[i]))
}
fn oscillator(p: &mut Pen, Now { film, t, still, .. }: Now, part: Part, name: &str, [x, y, w, h]: Box4) {
    let (i, c, n, v) = (p.inks, p.of(part), last(film, part, t)[0], film.level(part, t));
    let many = n.map_or(1., |n| 1.5 * 2f64.powf(((n.pitch % 24) as f64 - 6.) / 12.)) * if w > 400. { 2. } else { 1. };
    let turn = if still { 0. } else { film.spent(t) * 5. };
    p.fill(x, y - 11., 10., 12., c);
    p.word(name, x + 18., y, 15., W);
    let said = n.map_or("—".into(), |n| format!("{}{}", NOTE[n.pitch.rem_euclid(12) as usize], n.pitch / 12 - 1));
    p.word(&said, x + w, y + 1., 19., W.right().face(Face::Pixel).ink(i.soft));
    p.box_(x, y + 12., w, h, i.edge, 2., i.well);
    for k in 1..6 {
        let u = x + k as f64 * w / 6.;
        p.line(u, y + 13., u, y + h + 11., i.hair, 1.)
    }
    let mid = y + 12. + h / 2.;
    p.line(x + 1., mid, x + w - 1., mid, i.hair, 1.);
    let of = |k: i32| {
        let a = k as f64 / 160. * many * TAU + turn;
        let s = if part == Part::Bass { a.sin() + 0.22 * (a * 2.).sin() } else { 2. / std::f64::consts::PI * a.sin().asin() };
        [x + 2. + k as f64 / 160. * (w - 4.), mid - s * (h / 104.) * (7. + 34. * v)]
    };
    if !still && v > 0.03 {
        p.smooth(&joined((0..=160).map(of).map(|q| [q[0] + 2. * v, q[1] + 3. * v])), c, 2.5)
    }
    p.smooth(&joined((0..=160).map(of)), i.ink, 2.5)
}
/// Two sounds, one across and one up: it closes as many times as their interval says.
fn scope(p: &mut Pen, now: Now, b: Box4) {
    let (Now { film, t, still, .. }, [x, y, w, h], i) = (now, b, p.inks);
    let (cx, cy) = (x + w / 2., y + h / 2.);
    let ([low, _], [high, was]) = (last(film, Part::Bass, t), last(film, Part::Lead, t));
    let base = low.map_or(0, |n| n.pitch);
    let of = |n: Option<Played>| RATIO[n.map_or(0, |n| (n.pitch - base).rem_euclid(12) as usize)];
    let ((a, b2), (c, d)) = (of(high), of(was));
    let k = high.filter(|_| !still).map_or(1., |n| rise(t - n.at, Feel { omega: 9., zeta: 0.8 }));
    let e = 0.5 + 0.5 * film.energy(t);
    p.box_(x, y, w, h, i.edge, 3., i.well);
    dots(p, now, b);
    p.line(cx, y + 3., cx, y + h - 3., i.hair, 1.5);
    p.line(x + 3., cy, x + w - 3., cy, i.hair, 1.5);
    let held = p.save();
    p.clip_rect(x + 2., y + 2., w - 4., h - 4.);
    for j in (0..if still { 1 } else { 4 }).rev() {
        let turn = 0.6 + if still { 0. } else { film.spent(t) * 0.9 } - j as f64 * 0.06 * e;
        let xy = |n: u32, m: u32, u: f64| [(n as f64 * u + turn).sin(), (m as f64 * u).sin()];
        let line = joined((0..=900).map(|s| {
            let u = s as f64 / 900. * TAU;
            let q = xy(a, b2, u);
            let w0 = if k < 1. { xy(c, d, u) } else { q };
            [cx + (w0[0] + (q[0] - w0[0]) * k) * w * 0.4 * e, cy + (w0[1] + (q[1] - w0[1]) * k) * h * 0.4 * e]
        }));
        p.alpha = if j > 0 { 0.62 - j as f32 * 0.14 } else { 1. };
        p.smooth(&line, if j > 0 { i.tone } else { i.ink }, if j > 0 { 1.4 } else { 2.4 });
        p.alpha = 1.
    }
    p.back(held);
    let tag = format!("{a}:{b2}");
    p.fill(x + 9., y + 9., 22. + tag.len() as f64 * 13., 27., i.well);
    p.word(&tag, x + 14., y + 30., 22., W.face(Face::Pixel));
    p.fill(x + w - 62., y + 9., 52., 24., i.well);
    p.word("X / Y", x + w - 14., y + 28., 14., W.right().ink(i.soft))
}
const RINGS: [f64; 3] = [104., 82., 60.];
fn spot([x, y, k]: [f64; 3], i: usize, j: usize) -> P {
    let a = (i as f64 / 16. - 0.25) * TAU;
    [x + a.cos() * RINGS[j] * k, y + a.sin() * RINGS[j] * k]
}
/// The bar, set round: the kick outside, the snare, and the hat within.
fn orbit(p: &mut Pen, Now { film, t, .. }: Now, Set { ring, beat, .. }: &Set) {
    let ([cx, cy, z], i) = (*ring, p.inks);
    let (bar, share) = film.beat(t);
    let (from, on) = (film.bar_at(bar), bar >= 0 && t < film.end);
    p.word("RITMO", beat[0], beat[1], 15., W);
    let now = if on { (share * 16.) as i32 + 1 } else { 1 };
    p.word(&format!("{now:02}/16"), 1052., beat[1] + 1., 18., W.right().face(Face::Pixel).ink(i.soft));
    for r in RINGS {
        p.circle(cx, cy, r * z, i.hair, 1.5)
    }
    if on {
        let a = (share - 0.25) * TAU;
        p.line(cx + a.cos() * 24. * z, cy + a.sin() * 24. * z, cx + a.cos() * 112. * z, cy + a.sin() * 112. * z, i.tone, 3.)
    }
    for k in 0..16 {
        let here = sixteenth(film, from + k as f64 * film.bar / 16.);
        for j in 0..3 {
            let [x, y] = spot(*ring, k, j);
            let Some(n) = here.iter().find(|n| row(n.pitch) == j) else {
                p.disc(x, y, 2., i.edge);
                continue;
            };
            let up = blow(film, n, t).max(0.);
            let (edge, face) = if up > 0.02 { (i.ink, p.of(Part::Drums)) } else { (i.edge, i.cap) };
            p.round(x, y, (4. + 5. * n.force + 5. * up) * z.sqrt(), edge, 2., face)
        }
    }
    p.round(cx, cy, 22. * z, i.edge, 2., i.cap);
    p.word(&format!("{}", if on { bar % 99 + 1 } else { 1 }), cx, cy + 8. * z, 22. * z, W.mid().face(Face::Pixel))
}
const SOCKETS: [&str; 10] = ["OSC A", "OSC B", "S & H", "X", "Y", "FM", "VCF", "VCA", "RELOJ", "PUERTA"];
fn at(i: usize) -> f64 {
    98. + i as f64 * 100.5
}
pub fn draw(p: &mut Pen, now: Now) {
    let (Now { film, t, tall, .. }, i) = (now, p.inks);
    let set = set(tall);
    let ([top, high], y) = (set.foot, set.row);
    face(p, "MG–01", "モジュラーシンセ", "JARDÍN MODULAR", tall);
    oscillator(p, now, Part::Bass, "OSC A", set.osc[0]);
    oscillator(p, now, Part::Lead, "OSC B", set.osc[1]);
    if tall {
        p.line(48., 530., 1052., 530., i.edge, 2.)
    } else {
        p.line(295., 90., 295., 394., i.edge, 2.);
        p.line(806., 90., 806., 394., i.edge, 2.)
    }
    scope(p, now, set.scope);
    orbit(p, now, set);
    p.line(48., y - 52., 1052., y - 52., i.edge, 2.);
    for (k, s) in SOCKETS.iter().enumerate() {
        socket(p, at(k), y, s, 28.)
    }
    for (part, a, z) in [(Part::Lead, 1, 4), (Part::Bass, 0, 3), (Part::Chords, 2, 6), (Part::Drums, 9, 8)] {
        cord(p, now, part, [at(a), at(z), y], (if tall { 84. } else { 58. }, 0.1))
    }
    p.line(48., top - 28., 1052., top - 28., i.edge, 2.);
    // the melody, held a note at a time
    let all = film.between(Part::Lead, t - 60., t);
    let list = &all[all.len().saturating_sub(9)..];
    let v = |n: &Played| top + high + 2. - ((n.pitch - 48) as f64 / 42.).clamp(0., 1.) * (high - 34.);
    p.word("RETENER", 48., top, 15., W);
    p.box_(48., top + 16., 226., high, i.edge, 2., i.well);
    let step = 222. / 9.;
    for (k, n) in list.iter().enumerate() {
        let (x, y, end) = (50. + (k + 9 - list.len()) as f64 * step, v(n), k + 1 == list.len());
        if k > 0 {
            p.line(x, v(&list[k - 1]), x, y, i.edge, 2.)
        }
        p.line(x, y, x + step, y, if end { p.of(Part::Lead) } else { i.ink }, if end { 5. } else { 3. })
    }
    p.line(295., top - 14., 295., top + high + 18., i.edge, 2.);
    p.word("FILTRO", 316., top, 15., W);
    let name = (76. * 0.72, 12.5, Some(i.soft));
    for (k, x, y) in [(0, 354., 58.), (1, 444., 58.), (2, 354., 164.), (5, 444., 164.)].into_iter().take(if tall { 4 } else { 2 }) {
        dial(p, now, k, x, top + y, 76., name)
    }
    p.word("ENVOLVENTE", 520., top, 15., W);
    contour(p, now, [520., top + 16., 264., high]);
    p.line(806., top - 14., 806., top + high + 18., i.edge, 2.);
    // what each blow leaves behind, fainter every time
    p.word("ECO", 830., top, 15., W);
    p.word("3/16", 1052., top + 1., 18., W.right().face(Face::Pixel).ink(i.soft));
    p.box_(830., top + 16., 222., high, i.edge, 2., i.well);
    for k in 0..9 {
        let back = k as f64;
        let e = film.level(Part::Drums, t - back * film.bar / 16. * 3. * 0.34) * 0.8f64.powi(k);
        let h = 2. + high * 0.41 * e;
        p.fill(846. + back * 22.6, top + 16. + high / 2. - h, 9., h * 2., if k == 0 { p.of(Part::Drums) } else if e > 0.05 { i.ink } else { i.edge })
    }
}
pub fn route(n: &Played, film: &Film, tall: bool) -> Vec<P> {
    let [x, y] = spot(set(tall).ring, (film.beat(n.at + film.bar / 48.).1 * 16.) as usize % 16, row(n.pitch));
    match (n.part, tall) {
        (Part::Bass, true) => vec![[0., 536.], [293., 536.], [293., 568.]],
        (Part::Lead, true) => vec![[0., 536.], [807., 536.], [807., 568.]],
        (Part::Chords, true) => vec![[0., 522.], [368., 522.], [368., 514.]],
        (Part::Drums, true) => vec![[0., 522.], [x, 522.], [x, y]],
        (Part::Bass, false) => vec![[0., IN], [36., IN], [36., 172.], [48., 172.]],
        (Part::Lead, false) => vec![[0., IN], [36., IN], [36., 332.], [48., 332.]],
        (Part::Chords, false) => vec![[0., IN], [36., IN], [36., 402.], [550., 402.], [550., 392.]],
        (Part::Drums, false) => vec![[0., IN], [36., IN], [36., 402.], [x, 402.], [x, y]],
    }
}
