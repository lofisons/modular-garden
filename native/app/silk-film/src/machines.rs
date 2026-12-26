//! The instruments of a film, and the two that are a synthesizer with its keys.
use crate::{
    analog,
    film::{Film, PARTS, Part, Played, Shot},
    letters::Face,
    parts::{Box4, CONTROLS, DRUMS, IN, KEYS, Kind, NAMES, Now, blow, contour, cord, dial, face, faders, keys, row, screen, sixteenth, socket, to_key},
    pen::{P, Pen, W},
    sampler, tape,
};

#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash)]
pub enum Machine {
    Patchbay,
    Tape,
    Sampler,
    Analog,
    Garden,
}
pub const MACHINES: [Machine; 5] = [Machine::Patchbay, Machine::Tape, Machine::Sampler, Machine::Analog, Machine::Garden];
/// What a machine keeps from one picture to the next.
#[derive(Default)]
pub struct Kept {
    pub pieces: sampler::Kept,
}
impl Machine {
    pub fn draw(self, p: &mut Pen, now: Now, kept: &Kept) {
        match self {
            Self::Patchbay => patchbay(p, now),
            Self::Tape => tape::draw(p, now),
            Self::Sampler => sampler::draw(p, now, &kept.pieces),
            Self::Analog => analog::draw(p, now),
            Self::Garden => garden(p, now),
        }
    }
    /// The way of a note inside, from the socket on its left.
    pub fn route(self, n: &Played, film: &Film, tall: bool) -> Vec<P> {
        let sixteenth = || (film.beat(n.at + film.bar / 48.).1 * 16.).floor();
        match self {
            Self::Tape => tape::route(),
            Self::Sampler => sampler::route(n, film, tall),
            Self::Analog => analog::route(n, film, tall),
            Self::Patchbay if n.part != Part::Drums => if tall { to_key(n, 948., 968.) } else { to_key(n, IN, KEYS[1]) },
            Self::Garden if n.part != Part::Drums => if tall { to_key(n, 946., 968.) } else { to_key(n, IN, KEYS[1]) },
            Self::Patchbay => {
                let i = sixteenth();
                if !tall {
                    let x = 74. + i * 63.47;
                    return vec![[0., IN], [x, IN], [x, 510.]];
                }
                let (x, y) = (48. + i % 8. * 127. + 57., if i < 8. { 673. } else { 808. });
                vec![[0., y], [x, y], [x, y + 10.]]
            }
            Self::Garden => {
                let (i, j) = (sixteenth(), row(n.pitch) as f64);
                if tall {
                    let x = 88. + i * 60.6 + 25.;
                    return vec![[0., 745.], [x, 745.], [x, 612. + j * 62.]];
                }
                let x = 93. + i % 8. * 30.3;
                vec![[0., IN], [25., IN], [25., 244.], [x, 244.], [x, 153. + j * 36.]]
            }
        }
    }
    /// Where to look at close range, if it has a place for it.
    pub fn near(self, on: Shot, tall: bool) -> Option<Box4> {
        const KEYBED: Box4 = [200., 500., 600., 262.];
        const STOOD: Box4 = [120., 900., 860., 280.];
        const GLASS: Box4 = [36., 80., 716., 430.];
        Some(match (self, on, tall) {
            (Self::Patchbay, Shot::Screen, false) => [330., 80., 440., 350.],
            (Self::Patchbay, Shot::Beat, false) => [36., 426., 540., 120.],
            (Self::Patchbay, Shot::Beat, true) => [36., 650., 1028., 310.],
            (Self::Patchbay | Self::Garden, Shot::Keys, false) => KEYBED,
            (Self::Patchbay | Self::Garden, Shot::Keys, true) => STOOD,
            (Self::Patchbay | Self::Garden, Shot::Screen, true) => GLASS,
            (Self::Garden, Shot::Screen, false) => [340., 78., 410., 320.],
            (Self::Garden, Shot::Beat, false) => [30., 76., 312., 196.],
            (Self::Garden, Shot::Beat, true) => [36., 506., 1028., 260.],
            (Self::Garden, Shot::Leads, false) => [30., 300., 1040., 330.],
            (Self::Garden, Shot::Leads, true) => [36., 740., 1028., 220.],
            (Self::Tape, Shot::Screen, _) => [640., 70., 430., 440.],
            (Self::Tape, Shot::Beat, false) => [36., 520., 700., 250.],
            (Self::Tape, Shot::Beat, true) => [36., 550., 1028., 324.],
            (Self::Tape, Shot::Keys, false) => [380., 400., 420., 150.],
            (Self::Tape, Shot::Keys, true) => [36., 880., 740., 300.],
            (Self::Sampler, Shot::Screen, false) => [36., 80., 1028., 180.],
            (Self::Sampler, Shot::Screen, true) => [36., 80., 1028., 206.],
            (Self::Sampler, Shot::Beat, false) => [566., 254., 500., 506.],
            (Self::Sampler, Shot::Beat, true) => [386., 282., 680., 680.],
            (Self::Sampler, Shot::Keys, false) => [36., 540., 520., 222.],
            (Self::Sampler, Shot::Keys, true) => [36., 968., 1028., 210.],
            (Self::Analog, Shot::Screen, false) => [300., 78., 500., 330.],
            (Self::Analog, Shot::Screen, true) => [36., 80., 664., 446.],
            (Self::Analog, Shot::Beat, false) => [812., 78., 256., 330.],
            (Self::Analog, Shot::Beat, true) => [700., 80., 364., 446.],
            (Self::Analog, Shot::Keys, false) => [36., 588., 760., 172.],
            (Self::Analog, Shot::Keys, true) => [36., 540., 1028., 176.],
            (Self::Analog, Shot::Leads, false) => [30., 400., 1040., 190.],
            (Self::Analog, Shot::Leads, true) => [36., 700., 1028., 230.],
            _ => return None,
        })
    }
}
/// Which sixteenth of the bar sounds, while there is song.
fn step(Now { film, t, .. }: Now) -> Option<usize> {
    let (bar, share) = film.beat(t);
    (bar >= 0 && t < film.end).then_some((share * 16.) as usize)
}
/// A pad for each sixteenth of the bar that sounds, as it is written: kick at the foot, snare in the middle, hat on top.
fn pad(p: &mut Pen, now: Now, k: usize, [x, y, w, h]: Box4, up: f64) {
    let (Now { film, t, .. }, i) = (now, p.inks);
    let here = sixteenth(film, film.bar_at(film.beat(t).0) + k as f64 * film.bar / 16.);
    let d = here.iter().map(|n| blow(film, n, t)).fold(0., f64::max);
    let edge = if step(now) == Some(k) { i.ink } else { i.edge };
    let top = p.cap(x, y, w, h, up * (1. - d * 0.9), up, if d > 0.05 { i.well } else { i.cap }, edge, 2.);
    let z = w / 52.;
    for n in here {
        let (j, hit) = (row(n.pitch), film.key(n.pitch, t, true).is_some_and(|k| k.note == *n));
        let c = if hit { p.of(Part::Drums) } else if j > 0 { i.edge } else { i.soft };
        p.fill(x + 9. * z, top + (36. - j as f64 * 13.) * z, 34. * z * (0.35 + 0.65 * n.force), 8. * z, c)
    }
    if k.is_multiple_of(4) {
        p.fill(x + 4. * z, top + 4. * z, 4. * z, 4. * z, i.soft)
    }
}
fn patchbay(p: &mut Pen, now: Now) {
    let e = p.inks.edge;
    face(p, "LK–25", "シンセサイザー", "SINTETIZADOR DE SESIÓN", now.tall);
    if now.tall {
        screen(p, now, [48., 94., 692., 400.], Kind::Rosette);
        faders(p, now, 134., 320.);
        p.line(48., 516., 1052., 516., e, 2.);
        for k in 0..6 {
            dial(p, now, k, 100. + k as f64 * 116., 578., 90., (66., 13., None))
        }
        contour(p, now, [756., 536., 296., 104.]);
        p.line(48., 664., 1052., 664., e, 2.);
        for k in 0..16 {
            pad(p, now, k, [48. + (k % 8) as f64 * 127., 682. + (k / 8) as f64 * 130., 115., 123.], 9.)
        }
        p.line(0., 948., 1052., 948., e, 2.);
        return keys(p, now, 968., 196.);
    }
    for k in 0..6 {
        dial(p, now, k, 91. + (k % 3) as f64 * 96., 139. + (k / 3) as f64 * 142., 82., (59., 13., None))
    }
    contour(p, now, [48., 354., 278., 60.]);
    screen(p, now, [349., 94., 402., 320.], Kind::Rosette);
    faders(p, now, 134., 235.);
    p.line(48., 434., 1052., 434., e, 2.);
    for k in 0..16 {
        pad(p, now, k, [48. + k as f64 * 63.47, 450., 52., 60.], 8.)
    }
    p.line(0., IN, 1052., IN, e, 2.);
    keys(p, now, KEYS[1], KEYS[3])
}

fn garden(p: &mut Pen, now: Now) {
    let (Now { film, t, tall, .. }, i) = (now, p.inks);
    let (bar, share) = film.beat(t);
    let (from, six, on) = (film.bar_at(bar), film.bar / 16., step(now));
    face(p, "MG–02", "モジュラーガーデン", "JARDÍN MODULAR", tall);
    let cell = |p: &mut Pen, k: usize, j: usize, x: f64, y: f64, w: f64| {
        let z = w / 26.;
        let n = sixteenth(film, from + k as f64 * six).iter().find(|n| row(n.pitch) == j);
        let up = n.map_or(0., |n| blow(film, n, t));
        let top = p.cap(x, y, w, w + 3. * z, 4. * z * (1. - up), 4. * z, i.cap, if on == Some(k) { i.ink } else { i.edge }, 1.7);
        if let Some(n) = n {
            let s = (7. + 12. * n.force + 4. * up) * z;
            p.fill(x + w / 2. - s / 2., top + 12.5 * z - s / 2., s, s, if up > 0.02 { p.of(Part::Drums) } else { i.soft })
        }
    };
    let quiet = W.ink(i.soft);
    let count = format!("{:02}/16", on.unwrap_or(0) + 1);
    let filter = |p: &mut Pen, x: f64, y: f64, b: Box4| {
        dial(p, now, 0, x, y, 66., (52., 12., Some(i.soft)));
        dial(p, now, 1, x + 74., y, 66., (52., 12., Some(i.soft)));
        contour(p, now, b)
    };
    if tall {
        screen(p, now, [48., 94., 692., 400.], Kind::Flower);
        p.word("MEZCLA", 768., 108., 14., W);
        faders(p, now, 146., 206.);
        filter(p, 800., 438., [920., 400., 132., 78.]);
        p.line(48., 516., 1052., 516., i.edge, 2.);
        p.word("RITMO", 48., 541., 14., W);
        p.word(&count, 1052., 542., 18., quiet.right().face(Face::Pixel));
        for j in 0..DRUMS.len() {
            let y = j as f64 * 62.;
            p.word(["BD", "SD", "HH"][j], 48., 588. + y, 14., quiet);
            for k in 0..16 {
                cell(p, k, j, 88. + k as f64 * 60.6, 556. + y, 50.)
            }
        }
        p.line(48., 754., 1052., 754., i.edge, 2.);
        cords(p, now, 806.);
        p.line(0., 946., 1052., 946., i.edge, 2.);
        return keys(p, now, 968., 196.);
    }
    p.word("RITMO", 48., 108., 14., W);
    p.word(&count, 320., 109., 18., quiet.right().face(Face::Pixel));
    let half = if share < 0.5 { 0 } else { 8 };
    for j in 0..DRUMS.len() {
        let y = j as f64 * 36.;
        p.word(["BD", "SD", "HH"][j], 48., 142. + y, 13., quiet);
        for k in 0..8 {
            cell(p, half + k, j, 80. + k as f64 * 30.3, 124. + y, 26.)
        }
    }
    p.line(28., 244., 326., 244., i.edge, 2.);
    p.word("FILTRO", 48., 272., 14., W);
    filter(p, 82., 322., [203., 284., 120., 78.]);
    p.line(342., 88., 342., 380., i.edge, 2.);
    p.line(748., 88., 748., 380., i.edge, 2.);
    screen(p, now, [362., 90., 366., 290.], Kind::Flower);
    p.word("MEZCLA", 768., 108., 14., W);
    faders(p, now, 146., 196.);
    p.line(48., 394., 1052., 394., i.edge, 2.);
    cords(p, now, 444.);
    p.line(0., IN, 1052., IN, i.edge, 2.);
    keys(p, now, KEYS[1], KEYS[3])
}
/// Each part goes through its own cable, and shakes it.
fn cords(p: &mut Pen, now: Now, y: f64) {
    let ends = |p: Part| [[607., 985.], [481., 733.], [229., 859.], [103., 355.]][p as usize];
    for part in PARTS {
        let [a, z] = ends(part);
        socket(p, a, y, NAMES[part as usize], 25.);
        socket(p, z, y, ["SALIDA", "SUB", "SALA", "FILTRO"][part as usize], 25.)
    }
    for part in [Part::Chords, Part::Drums, Part::Bass, Part::Lead] {
        let [a, z] = ends(part);
        cord(p, now, part, [a, z, y], (if y > 700. { 92. } else { 64. }, 0.055))
    }
}
const _: () = assert!(CONTROLS.len() == PARTS.len());
