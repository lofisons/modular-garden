//! The whole picture: a sheet with its title, the instruments on it in four
//! formats, the cables between them, and the camera.
use crate::{
    deck::{Label, Rings, Side, clock, deck, master},
    film::{At, CAMERA, Cue, Feel, Film, KNOCK, PARTS, Part, SWAY, Shot, after, on_way, rise, went},
    letters::{Face, Letters},
    machines::{Kept, Machine},
    paper::Paper,
    parts::{Box4, IN, Now, OUT, WIDE},
    pen::{Inks, P, Pen, W, Way, curve, way},
};
use std::{f64::consts::PI, sync::Arc};
use tiny_skia::PixmapMut;

/// To which side a cable comes out of where it is plugged.
#[derive(Copy, Clone, PartialEq)]
enum To {
    Right,
    Left,
    Up,
    Down,
}
type Port = (P, To);
/// Where everything is on a sheet, in its own units: for whoever draws on it too.
pub struct Sheet {
    pub w: f64,
    pub h: f64,
    /// Its margin, the foot of its title and how big it is, and its line of time.
    pub m: f64,
    pub head: f64,
    pub rail: f64,
    pub title: f64,
    /// The corner of each and how much it is scaled.
    pub deck: [f64; 3],
    pub master: [f64; 3],
    /// The master's own size.
    pub size: P,
    pub machine: [f64; 3],
    /// An upright sheet has upright machines.
    pub tall: bool,
    a: [Port; 2],
    b: [Port; 2],
}
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Default)]
pub enum Format {
    #[default]
    Wide,
    Square,
    Portrait,
    Upright,
}
pub const FORMATS: [Format; 4] = [Format::Wide, Format::Upright, Format::Portrait, Format::Square];
const K: f64 = 956. / WIDE;
static SHEETS: [Sheet; 4] = {
    use To::*;
    [
        Sheet { w: 1920., h: 1080., m: 70., head: 113., rail: 162., title: 74., deck: [70., 220., 1.], master: [70., 750., 1.], size: [536., 250.], machine: [750., 220., 1.], tall: false, a: [([606., 356.], Right), ([750., 220. + IN], Left)], b: [([750., 220. + OUT], Left), ([606., 876.], Right)] },
        Sheet { w: 1440., h: 1440., m: 159., head: 94., rail: 136., title: 60., deck: [159., 188., 0.65], master: [533., 188., 0.65], size: [1150., 480.], machine: [159., 584., 1.02], tall: false, a: [([250., 500.], Down), ([420., 584.], Up)], b: [([1020., 584.], Up), ([1190., 500.], Down)] },
        Sheet { w: 1080., h: 1350., m: 62., head: 106., rail: 154., title: 60., deck: [62., 212., 0.66], master: [438., 212., 0.66], size: [878., 480.], machine: [62., 636., K], tall: false, a: [([150., 529.], Down), ([330., 636.], Up)], b: [([750., 636.], Up), ([930., 529.], Down)] },
        Sheet { w: 1080., h: 1920., m: 62., head: 106., rail: 154., title: 60., deck: [62., 212., 0.99], master: [614., 212., 0.99], size: [408., 480.], machine: [62., 822., K], tall: true, a: [([170., 687.], Down), ([390., 822.], Up)], b: [([690., 822.], Up), ([910., 687.], Down)] },
    ]
};
impl Format {
    pub fn sheet(self) -> &'static Sheet {
        &SHEETS[self as usize]
    }
    /// Its own size, in pixels.
    pub fn size(self) -> (u32, u32) {
        let s = self.sheet();
        (s.w as u32, s.h as u32)
    }
}

/// From when on an instrument is on the sheet.
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Turn {
    pub at: f64,
    pub on: Machine,
}
impl At for Turn {
    fn at(&self) -> f64 {
        self.at
    }
}
/// Where to look.
#[derive(Clone, Debug, PartialEq, Default)]
pub enum Camera {
    /// From the song itself.
    #[default]
    Auto,
    Fixed(Shot),
    Told(Vec<Cue>),
}
/// Draws a mark of one's own, to end at `x` with its foot at `y`, for letters of a size.
pub type Mark = Arc<dyn Fn(&mut Pen, f64, f64, f64) + Send + Sync>;
/// Whose it is, at the top right.
#[derive(Clone)]
pub enum Brand {
    Words(String),
    Mark(Mark),
}
#[derive(Clone)]
pub struct Look {
    pub inks: Inks,
    pub format: Format,
    /// Which instrument from when on; the first is there from the start.
    pub machines: Vec<Turn>,
    pub camera: Camera,
    /// Nothing travels and nothing swings: things are lit in their place.
    pub still: bool,
    /// The grain of the paper it is printed on.
    pub paper: bool,
    /// The words and the picture of the disc.
    pub disc: Label,
    /// Its title and its line of time. Without them their room is left bare, for whoever writes there.
    pub head: bool,
    /// Which song it is, in a session: "02/05".
    pub count: String,
    pub brand: Brand,
}
impl Look {
    pub fn new(inks: Inks, machine: Machine) -> Self {
        Self { inks, format: Format::Wide, machines: vec![Turn { at: 0., on: machine }], camera: Camera::Auto, still: false, paper: true, disc: Label::default(), head: true, count: String::new(), brand: Brand::Words("lofisons".into()) }
    }
}
const EARLY: f64 = 0.7;
const SPEED: f64 = 1050.;

/// What a shot shows, on the sheet.
fn frame(s: &Sheet, on: Shot, id: Machine) -> Box4 {
    let top = s.rail + 26.;
    let part = |[x, y, k]: [f64; 3], b: Box4| [x + b[0] * k, y + b[1] * k, b[2] * k, b[3] * k];
    match on {
        Shot::Disc => part(s.deck, [0., 0., 536., 480.]),
        Shot::Master => part(s.master, [0., 0., s.size[0], s.size[1]]),
        _ => match id.near(on, s.tall) {
            Some(b) => part(s.machine, b),
            // the cables, where the machine has none of its own
            None if on == Shot::Leads && s.w > s.h => [430., 330., 640., 620.],
            None if on == Shot::Leads => [62., s.a[0].0[1] - 260., 956., 620.],
            None => [0., top, s.w, s.h - top],
        },
    }
}
/// Where the camera is: its middle and how near.
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct View {
    pub x: f64,
    pub y: f64,
    pub k: f64,
}
struct On {
    id: Machine,
    was: Option<Machine>,
    at: f64,
}
fn on(look: &Look, t: f64) -> On {
    let all = &look.machines;
    // the print begins a little early, and is done on the bar
    let i = after(all, t + EARLY).saturating_sub(1);
    match all.get(i) {
        Some(m) if i > 0 => On { id: m.on, was: Some(all[i - 1].on), at: m.at },
        Some(m) => On { id: m.on, was: None, at: -9. },
        None => On { id: Machine::Patchbay, was: None, at: -9. },
    }
}
/// Draws films: what it keeps from one picture to the next is only so as not to work it out again.
#[derive(Default)]
pub struct Stage {
    pub letters: Letters,
    rings: Rings,
    kept: Kept,
    paper: Paper,
}
impl Stage {
    pub fn view(&self, film: &Film, look: &Look, t: f64) -> View {
        let s = look.format.sheet();
        let top = s.rail + 26.;
        let (w, h) = (s.w, s.h - top);
        // near an edge, it stops at the edge: past the sheet there is nothing
        let inside = |[x, y, z]: [f64; 3]| {
            let k = z.exp().max(1.);
            View { x: x.min(w - w / 2. / k).max(w / 2. / k), y: y.min(s.h - h / 2. / k).max(top + h / 2. / k), k }
        };
        let one;
        let cues: &[Cue] = match &look.camera {
            Camera::Auto => &film.cues,
            Camera::Told(all) => all,
            Camera::Fixed(on) => {
                one = [Cue { at: 0., on: *on }];
                &one
            }
        };
        let all: Vec<(f64, [f64; 3])> = cues.iter().map(|c| {
            let [x, y, fw, fh] = frame(s, c.on, on(look, c.at + 0.01).id);
            let k = if c.on == Shot::Whole { 1. } else { (w / (fw * 1.1)).min(h / (fh * 1.1)).min(3.2) };
            (c.at - if c.at > 0. { 0.95 } else { 0. }, [x + fw / 2., y + fh / 2., k.ln()])
        }).collect();
        if all.is_empty() {
            return View { x: w / 2., y: top + h / 2., k: 1. };
        }
        if look.still {
            return inside(all[all.iter().take_while(|c| c.0 <= t).count().saturating_sub(1)].1);
        }
        inside([0, 1, 2].map(|i| went(&all.iter().map(|c| (c.0, c.1[i])).collect::<Vec<_>>(), t, CAMERA)))
    }
    /// Draws the film at a second, on a picture in the format's proportion.
    pub fn draw(&self, px: PixmapMut, film: &Film, t: f64, look: &Look) {
        let size = (px.width(), px.height());
        self.part(px, (size, 0), film, t, look, &|_| ())
    }
    /// Some rows of a picture of a size, from one of them on.
    fn part(&self, px: PixmapMut, (size, from): ((u32, u32), u32), film: &Film, t: f64, look: &Look, more: &More) {
        let (s, still) = (look.format.sheet(), look.still);
        let (top, v, m, inks) = (s.rail + 26., self.view(film, look, t), on(look, t), look.inks);
        let (kx, ky) = (size.0 as f64 / s.w, size.1 as f64 / s.h);
        let p = &mut Pen::new(px, &self.letters, inks);
        p.translate(0., -(from as f64));
        p.scale(kx, ky);
        p.fill(0., 0., s.w, s.h, inks.ground);
        let held = p.save();
        // at rest nothing goes past the sheet, and a clip is not free
        if v.k > 1.0001 {
            p.clip_rect(0., top, s.w, s.h - top)
        }
        p.translate(s.w / 2., top + (s.h - top) / 2.);
        p.scale(v.k, v.k);
        p.translate(-v.x, -v.y);
        self.sheet(p, film, t, look, s, m.was.unwrap_or(m.id));
        if m.was.is_some() {
            // another instrument is printed over it: one ink first, then the rest
            let since = t - m.at + EARLY;
            let front = |late: f64| if still { f64::from(t >= m.at) } else { rise(since - late, Feel { omega: 7.5, zeta: 1. }) };
            let (one, all) = (front(0.), front(1.15 * 0.42));
            let mut pass = |k: f64, inks: Inks| {
                if k <= 0. {
                    return;
                }
                let held = p.save();
                p.dress(inks);
                if k < 0.998 {
                    p.clip_rect(0., 0., s.w * k, s.h)
                }
                self.sheet(p, film, t, look, s, m.id);
                p.back(held);
                if k < 0.995 {
                    p.fill(s.w * k - 5., top, 5., s.h, inks.tone)
                }
            };
            if all < 0.998 {
                pass(one, inks.single())
            }
            pass(all, inks);
            p.dress(inks)
        }
        p.back(held);
        if look.head {
            header(p, film, t, s, look, v.k)
        }
        more(p);
        if look.paper {
            self.paper.lay(p, s.w, s.h)
        }
    }
    fn sheet(&self, p: &mut Pen, film: &Film, t: f64, look: &Look, s: &Sheet, id: Machine) {
        let (i, still) = (p.inks, look.still);
        let now = Now { film, t, still, tall: s.tall };
        let ([mx, my, mk], [dx, dy, dk], [ax, ay, ak]) = (s.machine, s.deck, s.master);
        let (level, side) = (s.w > s.h, if id == Machine::Garden { Side::Flower } else { Side::Line });
        let k = if level { 1. } else { 0.86 };
        p.at(dx, dy, dk, |p| deck(p, now, side, &look.disc, &self.rings));
        p.at(ax, ay, ak, |p| master(p, now, s.size[0], s.size[1]));
        p.at(mx, my, mk, |p| id.draw(p, now, &self.kept));
        // what holds a cable is a plug 34 px long
        let plug = 34. * k;
        let moved = |part, only| if still { 0. } else { film.shaken(part, t, SWAY, only) };
        let one = cable(&s.a, if level { 10. } else { 30. }, moved(Part::Drums, Some(36)) * 1.3, k);
        let two = cable(&s.b, if level { 4. } else { 30. }, moved(Part::Bass, None), k);
        // a note leaves the disc before it is heard, and gets to its key as it sounds
        let mut lines = Vec::new();
        if !still {
            let long = one.long + if s.tall { 2700. } else { 1900. };
            for part in PARTS {
                for n in film.between(part, t - 0.3, t + long / SPEED) {
                    let inside = id.route(n, film, s.tall);
                    // into the side of the machine, or by its top and down its left rail
                    let first = if level { vec![] } else { vec![[(s.a[1].0[0] - mx) / mk, 12.], [12., 12.], [12., inside[0][1]]] };
                    let rest = first.into_iter().chain(inside.into_iter().skip(1)).map(|[x, y]| [mx + x * mk, my + y * mk]);
                    let w = way(one.points.iter().copied().chain(rest).collect());
                    if let Some(on) = on_way(n, t, w.long, SPEED) {
                        lines.push((*n, w, on))
                    }
                }
            }
        }
        // what the instrument makes of it goes to the master
        let back: Vec<(f64, f64)> = if still { vec![] } else { PARTS.iter().flat_map(|q| film.between(*q, t - 0.4, t)).map(|n| ((t - n.at) * (two.long / 0.24), n.force)).collect() };
        let into: Vec<(f64, f64)> = lines.iter().map(|(n, _, on)| (on.1, n.force)).collect();
        p.vein(&one, plug * 0.6, one.long - plug * 0.6, 9. * k, 2.5 * k, p.of(Part::Drums), &into);
        p.vein(&two, plug * 0.6, two.long - plug * 0.6, 9. * k, 2.5 * k, p.of(Part::Bass), &back);
        for (at, to) in s.a.iter().chain(&s.b) {
            let turn = [0., PI, -PI / 2., PI / 2.][*to as usize];
            p.turned(at[0], at[1], turn, |p| {
                p.box_(0., -12. * k, plug, 24. * k, i.edge, 2.4, i.cap);
                for j in 1..5 {
                    let x = j as f64 * plug / 5.;
                    p.line(x, -8. * k, x, 8. * k, i.edge, 1.3)
                }
            })
        }
        for (n, w, on) in &lines {
            if on.1 > one.long {
                p.stretch(w, one.long.max(on.0), on.1, (2.6 + 2.4 * n.force) * k, p.of(n.part))
            }
        }
    }
}
/// What is drawn over the film and under the grain of its paper, in the sheet's own units.
pub type More<'a> = dyn Fn(&mut Pen) + Sync + 'a;
/// Several hands on one picture, each on its own strip: for what has to be
/// ready before the next one is due.
pub struct Crew(Vec<Stage>);
impl Crew {
    pub fn new(hands: usize) -> Self {
        Self((0..hands.max(1)).map(|_| Stage::default()).collect())
    }
    /// `rgba` holds `size`: premultiplied, though nothing of it is left clear.
    pub fn draw(&mut self, rgba: &mut [u8], size: (u32, u32), film: &Film, t: f64, look: &Look, more: &More) {
        let (w, h) = size;
        assert_eq!(rgba.len(), (w * h * 4) as usize, "a picture of its size");
        let rows = h.div_ceil(self.0.len() as u32);
        std::thread::scope(|s| {
            for ((i, stage), strip) in self.0.iter_mut().enumerate().zip(rgba.chunks_mut((w * rows * 4) as usize)) {
                s.spawn(move || {
                    let high = strip.len() as u32 / w / 4;
                    if let Some(px) = PixmapMut::from_bytes(strip, w, high) {
                        stage.part(px, (size, i as u32 * rows), film, t, look, more)
                    }
                });
            }
        })
    }
}
fn cable([a, b]: &[Port; 2], sag: f64, move_: f64, k: f64) -> Way {
    let tip = |([x, y], to): &Port| {
        let by = 34. * k;
        match to {
            To::Down => [*x, y + by],
            To::Up => [*x, y - by],
            To::Right => [x + by, *y],
            To::Left => [x - by, *y],
        }
    };
    let (from, to) = (tip(a), tip(b));
    let middle = if matches!(a.1, To::Up | To::Down) {
        // between two that are one above the other, it hangs loose
        let (d, slack) = (if a.1 == To::Down { 1. } else { -1. }, 46. + move_ * 5.);
        curve(from, [from[0] + move_ * 7., from[1] + d * slack], [to[0] + move_ * 5., to[1] - d * slack], to)
    } else {
        let sign = |p: &Port| if p.1 == To::Right { 1. } else { -1. };
        let (u, v) = (sign(a), sign(b));
        let (reach, drop) = (if u == v { 96. * k } else { 62. }, sag + move_ * 6.);
        curve(from, [from[0] + u * (reach + move_ * 7.), from[1] + drop], [to[0] + v * (reach + move_ * 5.), to[1] + drop], to)
    };
    way(std::iter::once(a.0).chain(middle).chain([b.0]).collect())
}
fn header(p: &mut Pen, film: &Film, t: f64, s: &Sheet, look: &Look, near: f64) {
    let (i, music, place) = (p.inks, &film.music, film.place(t));
    let end = s.w - s.m;
    let (a, z) = (s.m + 92., end - 92.);
    let on = |at: f64| a + (z - a) * (at / place.seconds).clamp(0., 1.);
    let (e, hit) = if look.still { (0., 0.) } else { (film.energy(t), film.shaken(Part::Drums, t, KNOCK, Some(36)).max(0.)) };
    let loud = W.face(Face::Loud);
    // the accent stays under the letters, a little lower, and goes with the music
    if e > 0.01 {
        p.word(&music.title, s.m + 2., s.head + 3. + e * 3. + hit * 3., s.title, loud.ink(i.tone).max(s.w * 0.62))
    }
    p.word(&music.title, s.m, s.head, s.title, loud.max(s.w * 0.62));
    let up = s.head - s.title * 0.52;
    match &look.brand {
        Brand::Words(by) => p.word(by, end, up, 27., loud.right()),
        Brand::Mark(draw) => draw(p, end, up, 27.),
    }
    let by: Vec<&str> = [music.artist.as_str(), &look.count].into_iter().filter(|s| !s.is_empty()).collect();
    p.word(&by.join("  ·  "), end, s.head, 20., W.right().ink(i.soft).max(s.w * 0.28));
    let pixel = W.face(Face::Pixel);
    p.word(&clock(place.now), s.m, s.rail + 7., 23., pixel);
    p.word(&clock(place.seconds), end, s.rail + 7., 23., pixel.right().ink(i.soft));
    let now = on(place.now);
    p.line(a, s.rail, z, s.rail, i.edge, 2.);
    p.line(a, s.rail, now, s.rail, i.tone, 4.);
    for m in place.marks.iter().filter(|m| **m > 0.5) {
        p.line(on(*m), s.rail - 8., on(*m), s.rail + 8., if *m <= place.now { i.ink } else { i.edge }, 2.)
    }
    p.cap(now - 6., s.rail - 12., 12., 24., 3., 3., i.ink, i.ground, 1.5);
    if near > 1.01 {
        p.line(0., s.rail + 26., s.w, s.rail + 26., i.edge, 2.)
    }
}
