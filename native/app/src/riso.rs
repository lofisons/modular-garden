// SPDX-License-Identifier: GPL-3.0-only
//! The garden printed in lofisounds, for an audience. It is the print room of
//! the web: one moment of the music, in one of three shapes, at any size.
use crate::{
    app::Shown,
    flora::{Flora, lattice},
    kit::area,
    letters::LETTERS,
    pieces::place,
    prints::Print,
};
use garden_core::{
    music::{NOTES, Patch, note},
    project::{Book, Scene, length_of},
    roots::NAMES,
    score::cell_at,
};
use garden_engine::Played;
use rune::{Color, El, Family, LineCap, Path, Pixels, PixelsWrap, Shape, TextStyle, canvas, row, text, text::measure};
use std::sync::Arc;

mod feast;

const TAU: f32 = std::f32::consts::TAU;
const PI: f32 = std::f32::consts::PI;
pub const MONO: Family = Family::Mono;
pub const DELA: Family = Family::Named("Dela Gothic One");
const PIXEL: Family = Family::Named("Geist Pixel");

/// Where everything goes in a picture of a given shape.
pub struct Layout {
    pub name: &'static str,
    pub w: f32,
    pub h: f32,
    left: f32,
    rail: f32,
    /// The line of whoever is playing, under the instruments.
    foot: f32,
    deck: [f32; 3],
    meter: [f32; 3],
    synth: [f32; 3],
}
#[rustfmt::skip]
pub static LAYOUTS: [Layout; 3] = [
    Layout { name: "16:9", w: 1920., h: 1080., left: 70., rail: 162., foot: 1050., deck: [70., 220., 1.], meter: [70., 750., 1.], synth: [750., 220., 1.] },
    Layout { name: "1:1", w: 1440., h: 1440., left: 154., rail: 146., foot: 1421., deck: [154., 187., 0.75], meter: [642., 217., 1.2], synth: [154., 575., 1.029] },
    Layout { name: "9:16", w: 1080., h: 1920., left: 62., rail: 154., foot: 1906., deck: [230., 202., 1.155], meter: [230., 840., 1.155], synth: [62., 1196., 0.869] },
];
/// One instant of the garden: all that a picture of it needs.
#[derive(Clone)]
pub struct Moment {
    book: Arc<Book>,
    scene: i32,
    running: bool,
    tick: i64,
    position: f64,
    elapsed: f64,
    chord: Option<String>,
    sound: Option<(f64, f64)>,
    pitch: f64,
    sounding: Vec<Played>,
    meters: [f32; 7],
    flora: Flora,
    pub caption: Option<Caption>,
}
/// Who is at the decks, and the line being typed.
#[derive(Clone)]
pub struct Caption {
    pub who: String,
    pub line: Option<(String, bool)>,
}
impl Moment {
    pub fn new(g: &Shown, meters: [f32; 7], flora: &Flora, caption: Option<Caption>) -> Self {
        Self {
            book: g.book.clone(),
            scene: g.scene,
            running: g.running,
            tick: g.tick,
            position: g.position,
            elapsed: g.elapsed,
            chord: g.chord.clone(),
            sound: g.sound,
            pitch: g.wheels[0],
            sounding: g.sounding.clone(),
            meters,
            flora: flora.clone(),
            caption,
        }
    }
    fn patch(&self) -> &Patch {
        self.book.scenes.get(self.scene as usize).map_or(&self.book.patch, |s| &s.patch)
    }
}
pub fn grain(ink: u32, paper: u32) -> Pixels {
    const N: usize = 384;
    let mut seed = 7331u32;
    let mut rng = move || {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        seed as f64 / 4294967296.
    };
    // Straight colour and coverage, laid one speck over another.
    let mut tile = vec![[0f64; 4]; N * N];
    for (hue, alpha) in [(ink, 0.16), (paper, 0.22)] {
        let c = [16, 8, 0].map(|b| (hue >> b & 255) as f64);
        for _ in 0..47000 {
            let (x, y) = ((rng() * N as f64) as usize, (rng() * N as f64) as usize);
            let a = alpha * (0.24 + 0.76 * rng());
            let wide = if rng() > 0.96 { 2 } else { 1 };
            for x in x..(x + wide).min(N) {
                let p = &mut tile[y * N + x];
                let all = a + p[3] * (1. - a);
                for i in 0..3 {
                    p[i] = (c[i] * a + p[i] * p[3] * (1. - a)) / all
                }
                p[3] = all
            }
        }
    }
    let bytes = tile.iter().flat_map(|p| [p[0], p[1], p[2], p[3] * 255.]).map(|v| v.round() as u8).collect::<Vec<_>>();
    Pixels::from_rgba(N as u32, N as u32, bytes)
}

#[derive(Clone, Copy, PartialEq)]
pub enum At {
    Left,
    Middle,
    Right,
}
/// A pen with the canvas's habits: what it draws is moved, scaled and turned.
pub struct Pen {
    pub shape: Shape,
    pub words: Vec<El>,
    /// a, b, c, d, e, f, as a canvas has them.
    m: [f32; 6],
    kept: Vec<[f32; 6]>,
}
impl Pen {
    pub fn new(scale: f32) -> Self {
        Self { shape: Shape::new(), words: vec![], m: [scale, 0., 0., scale, 0., 0.], kept: vec![] }
    }
    fn on(&self, [x, y]: [f32; 2]) -> [f32; 2] {
        let [a, b, c, d, e, f] = self.m;
        [a * x + c * y + e, b * x + d * y + f]
    }
    fn k(&self) -> f32 {
        self.m[0].hypot(self.m[1])
    }
    pub fn save(&mut self) {
        self.kept.push(self.m)
    }
    pub fn restore(&mut self) {
        self.m = self.kept.pop().unwrap()
    }
    pub fn translate(&mut self, x: f32, y: f32) {
        let [e, f] = self.on([x, y]);
        self.m[4] = e;
        self.m[5] = f
    }
    pub fn scale(&mut self, k: f32) {
        for v in &mut self.m[..4] {
            *v *= k
        }
    }
    fn rotate(&mut self, t: f32) {
        let [a, b, c, d, ..] = self.m;
        let (s, k) = t.sin_cos();
        self.m[0] = a * k + c * s;
        self.m[1] = b * k + d * s;
        self.m[2] = c * k - a * s;
        self.m[3] = d * k - b * s
    }
    fn draw(&mut self, f: impl FnOnce(Shape) -> Shape) {
        self.shape = f(std::mem::take(&mut self.shape))
    }
    pub fn line(&mut self, x: f32, y: f32, a: f32, b: f32, width: f32, c: Color) {
        let (p, q, w) = (self.on([x, y]), self.on([a, b]), width * self.k());
        self.draw(|s| s.line(p, q, w, LineCap::Butt, c))
    }
    pub fn fill(&mut self, points: Vec<[f32; 2]>, c: Color) {
        let points: Vec<_> = points.into_iter().map(|p| self.on(p)).collect();
        self.draw(|s| s.fill(points, c))
    }
    pub fn stroke(&mut self, points: &[[f32; 2]], closed: bool, width: f32, c: Color) {
        let points: Vec<_> = points.iter().map(|p| self.on(*p)).collect();
        let w = width * self.k();
        self.draw(|s| s.stroke_with(points, closed, w, LineCap::Round, c))
    }
    pub fn quad(&mut self, x: f32, y: f32, w: f32, h: f32, c: Color) {
        if self.m[1] == 0. {
            let ([a, b], [d, e]) = (self.on([x, y]), self.on([x + w, y + h]));
            self.draw(|s| s.rect([a, b, d - a, e - b], c))
        } else {
            self.fill(vec![[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c)
        }
    }
    pub fn frame(&mut self, x: f32, y: f32, w: f32, h: f32, width: f32, c: Color) {
        let o = width / 2.;
        self.quad(x - o, y - o, w + width, width, c);
        self.quad(x - o, y + h - o, w + width, width, c);
        self.quad(x - o, y + o, width, h - width, c);
        self.quad(x + w - o, y + o, width, h - width, c)
    }
    fn round(&self, x: f32, y: f32, r: f32) -> Vec<[f32; 2]> {
        let n = ((r * self.k()).sqrt() * 7.).clamp(14., 120.) as usize;
        (0..n).map(|i| i as f32 * TAU / n as f32).map(|a| [x + r * a.cos(), y + r * a.sin()]).collect()
    }
    pub fn dot(&mut self, x: f32, y: f32, r: f32, fill: Option<Color>, stroke: Option<(Color, f32)>) {
        let points = self.round(x, y, r);
        if let Some((c, w)) = stroke {
            self.stroke(&points, true, w, c)
        }
        if let Some(c) = fill {
            // The canvas paints its line over its fill; half of it is inside.
            let inner = self.round(x, y, r - stroke.map_or(0., |s| s.1 / 2. - 0.3));
            self.fill(inner, c)
        }
    }
    /// Words over everything that is drawn, on their baseline.
    pub fn label(&mut self, v: impl Into<String>, x: f32, y: f32, size: f32, at: At, family: Family, c: Color) {
        let v: String = v.into();
        let ([px, py], size) = (self.on([x, y]), size * self.k());
        let (up, weight) = if family == DELA { (1.086, 400.) } else { (1.005, if family == MONO { 600. } else { 400. }) };
        let tall = size * 1.3;
        let style = TextStyle::new(size, weight).family(family).lh(tall);
        const ROOM: f32 = 1600.;
        let line = row().size(ROOM, tall).items_center();
        let (line, left) = match at {
            At::Left => (line, px),
            At::Middle => (line.justify_center(), px - ROOM / 2.),
            At::Right => (line.justify_end(), px - ROOM),
        };
        self.words.push(line.child(text(v).font(style).color(c)).absolute(left, py - up * size))
    }
}
fn wide(v: &str, size: f32, family: Family) -> f32 {
    let weight = if family == MONO { 600. } else { 400. };
    measure(v, &[], TextStyle::new(size, weight).family(family), None).0
}
/// The size at which words fit, never under twelve.
fn fit(v: &str, size: f32, family: Family, room: f32) -> f32 {
    let w = wide(v, size, family);
    if w > room { (size * room / w).max(12.) } else { size }
}
fn cubic(a: [f32; 2], b: [f32; 2], c: [f32; 2], d: [f32; 2], n: usize) -> impl Iterator<Item = [f32; 2]> {
    (0..=n).map(move |i| {
        let t = i as f32 / n as f32;
        let u = 1. - t;
        [0, 1].map(|k| u * u * u * a[k] + 3. * u * u * t * b[k] + 3. * u * t * t * c[k] + t * t * t * d[k])
    })
}
fn db(v: f32) -> f32 {
    20. * v.max(1e-6).log10()
}
fn time(t: f64) -> String {
    format!("{}:{:02}", t as i64 / 60, t as i64 % 60)
}
struct Inks {
    paper: Color,
    ink: Color,
    orange: Color,
    blue: Color,
    pink: Color,
    green: Color,
    peach: Color,
}
/// A knob of lofisounds.
#[allow(clippy::too_many_arguments)]
pub fn dial(g: &mut Pen, x: f32, y: f32, size: f32, f: f32, ink: Color, paper: Color, blue: Color) {
    let f = f.clamp(0., 1.);
    let c = size / 2.;
    let arc = c - 1.5;
    let t = ((size - 36.) / 20.).clamp(0., 1.);
    let len = 2.5 + 1.5 * t;
    let r = arc - (9.5 + 2. * t);
    // Seven in the morning to five in the afternoon, clockwise.
    let turn = |x: f32| (135. + 270. * x).to_radians();
    let polar = |a: f32, r: f32| [r * a.cos(), r * a.sin()];
    g.save();
    g.translate(x, y);
    if f > 1e-4 {
        let travel: Vec<_> = (0..=48).map(|i| polar(turn(f * i as f32 / 48.), arc)).collect();
        g.stroke(&travel, false, 2.4, ink)
    }
    let tick = ((arc - 3. - len / 2.) * 1.5 * PI / 180.).max(0.5);
    for i in 0..11 {
        let a = turn(i as f32 / 10.);
        let ([a, b], [p, q]) = (polar(a, arc - 3. - len), polar(a, arc - 3.));
        g.line(a, b, p, q, if i % 5 == 0 { 1.8 } else { tick }, ink)
    }
    g.dot(2., 2., r, Some(ink), Some((ink, 1.6)));
    g.dot(0., 0., r, Some(paper), Some((ink, 1.6)));
    let half = 0.28f32.acos();
    let shade: Vec<_> = (0..=24).map(|i| polar(PI / 4. - half + 2. * half * i as f32 / 24., r)).collect();
    g.fill(shade, blue.alpha(0.32));
    let [a, b] = polar(turn(f), r - 2.);
    g.line(0., 0., a, b, 2.5, ink);
    g.restore()
}
/// How a cable falls from one jack to the next.
enum Way {
    Hang,
    Side,
    Down,
}
struct Room<'a> {
    s: &'a Moment,
    p: &'a Patch,
    l: &'a Layout,
    c: Inks,
    dark: bool,
    /// Dressed for the season.
    feast: bool,
    voices: Vec<&'a Played>,
    cutoff: f64,
    echo: f64,
    still: bool,
}
impl Room<'_> {
    fn boxed(&self, g: &mut Pen, x: f32, y: f32, w: f32, h: f32, fill: Color, width: f32) {
        g.quad(x, y, w, h, fill);
        g.frame(x, y, w, h, width, self.c.ink)
    }
    fn disc(&self, g: &mut Pen, x: f32, y: f32, r: f32, fill: Color, width: f32) {
        g.dot(x, y, r, Some(fill), Some((self.c.ink, width)))
    }
    fn chassis(&self, g: &mut Pen, w: f32, h: f32) {
        self.boxed(g, 0., 0., w, h, self.c.paper, 2.8);
        for x in [15., w - 15.] {
            for y in [15., h - 15.] {
                g.dot(x, y, 5., None, Some((self.c.ink, 1.6)));
                g.line(x - 3., y + 3., x + 3., y - 3., 1.3, self.c.ink)
            }
        }
        if self.feast {
            self.drift(g, w)
        }
    }
    fn cable(&self, g: &mut Pen, a: [f32; 2], b: [f32; 2], c: Color, depth: f32, way: Way) {
        let (p, q) = match way {
            Way::Hang => ([a[0], a[1] + depth], [b[0], a[1] + depth]),
            Way::Side => ([a[0] + depth, a[1]], [b[0] - depth, b[1]]),
            Way::Down => ([a[0], a[1] + depth], [b[0], b[1] - depth]),
        };
        let line: Vec<_> = cubic(a, p, q, b, 40).collect();
        g.stroke(&line, false, 12., self.c.ink);
        g.stroke(&line, false, 8., c)
    }
    fn plug(&self, g: &mut Pen, x: f32, y: f32, angle: f32) {
        g.save();
        g.translate(x, y);
        g.rotate(angle);
        self.boxed(g, 0., -11., 30., 22., self.c.paper, 2.);
        self.boxed(g, 25., -8., 10., 16., self.c.paper, 1.6);
        for i in 0..6 {
            let x = 6. + 3. * i as f32;
            g.line(x, -8., x, 8., 1.4, self.c.ink)
        }
        g.restore()
    }
    fn dial(&self, g: &mut Pen, x: f32, y: f32, size: f32, f: f32) {
        dial(g, x, y, size, f, self.c.ink, self.c.paper, self.c.blue)
    }
    /// The title, and where the song is. Says how far.
    fn top(&self, g: &mut Pen) -> f32 {
        let (s, ink) = (self.s, self.c.ink);
        let (x, y, w) = (self.l.left, self.l.rail, self.l.w);
        let scene = s.book.scenes.get(s.scene as usize);
        let seconds = |s: &Scene| 240. * (s.bars * s.repeats) as f64 / s.patch.bpm;
        let bars = length_of(self.p) as f64;
        let len = if scene.is_some() { s.book.scenes.iter().map(seconds).sum() } else { bars * 240. / self.p.bpm };
        let now = if scene.is_none() {
            s.position % (bars * 16.) * 15. / self.p.bpm
        } else if s.book.repeat {
            s.elapsed % len
        } else {
            s.elapsed.min(len)
        };
        let (start, end) = (x + 92., w - x - 92.);
        let title = Some(s.book.title.trim()).filter(|t| !t.is_empty()).unwrap_or("Modular Garden");
        g.label(title, x, y - 46., fit(title, 77f32.min(w / 17.), DELA, w - x * 2. - 365.), At::Left, DELA, ink);
        g.label("lofisons", w - x, y - 94., 29., At::Right, DELA, ink);
        let live = if self.feast { "FELICES FIESTAS   /   LIVE" } else { "MODULAR GARDEN   /   LIVE" };
        let what = scene.map_or(live.into(), |c| format!("{:02} / {}", s.scene + 1, c.title));
        g.label(&*what, w - x, y - 46., fit(&what, 20., MONO, 330.), At::Right, MONO, ink);
        g.label(time(now), x, y + 7., 21., At::Left, PIXEL, ink);
        g.label(time(len), w - x, y + 7., 21., At::Right, PIXEL, ink);
        let share = (now / len) as f32;
        let head = start + share.clamp(0., 1.) * (end - start);
        g.line(start, y, end, y, 1.5, ink);
        g.line(start, y, head, y, 4., ink);
        if scene.is_some() {
            let mut at = 0.;
            for scene in &s.book.scenes[..s.book.scenes.len() - 1] {
                at += seconds(scene);
                let x = start + (end - start) * (at / len) as f32;
                g.line(x, y - 8., x, y + 8., 2., ink)
            }
        }
        if self.feast {
            feast::star(g, head, y - 1., 17., self.c.peach, ink, 2.)
        } else {
            self.boxed(g, head - 5., y - 10., 10., 20., self.c.paper, 2.)
        }
        share
    }
    fn deck(&self, g: &mut Pen, share: f32) {
        let Inks { paper, ink, orange, blue, pink, green, peach } = self.c;
        let s = self.s;
        let moving = s.running;
        self.chassis(g, 536., 480.);
        g.label("MG", 31., 44., 22., At::Left, DELA, ink);
        g.label("01", 81., 44., 16., At::Left, MONO, ink);
        g.label("BLOOM", 391., 37., 15., At::Middle, MONO, ink);
        g.save();
        g.translate(219., 237.);
        self.disc(g, 0., 0., 205., paper, 2.5);
        for i in 0..120 {
            let (b, a) = (i as f32 * TAU / 120.).sin_cos();
            g.line(201. * a, 201. * b, 204. * a, 204. * b, if i % 5 == 0 { 2. } else { 1. }, ink)
        }
        // A pressed flower, cut from the same seed as the instrument. A turn lasts four bars.
        if moving && !self.still {
            g.rotate(TAU * (s.position % 64.) as f32 / 64.)
        }
        self.disc(g, 0., 0., 193., ink, 1.6);
        let accents = [blue, pink, peach, green];
        if self.feast {
            self.poinsettia(g)
        }
        for i in (0..16i64).filter(|_| !self.feast) {
            g.save();
            g.rotate(i as f32 * TAU / 16.);
            let pitch = (i as f32 * 12. / 16.).round() as i32 % 12;
            let lit = self.voices.iter().any(|v| v.id != 3 && v.n.rem_euclid(12) == pitch);
            let r = if lit { 152. } else { 135. + ((self.p.seed + i * 5) % 13) as f32 };
            let mut petal: Vec<[f32; 2]> = cubic([0., -55.], [-12., -74.], [-47., -r + 20.], [-10., -r], 14).collect();
            petal.extend(cubic([-10., -r], [3., -r - 12.], [20., -r - 1.], [22., -r + 18.], 8).skip(1));
            petal.extend(cubic([22., -r + 18.], [26., -r + 49.], [6., -73.], [0., -55.], 12).skip(1));
            petal.pop();
            let hue = if lit { orange } else { accents[((i + self.p.seed) % 4) as usize] };
            g.fill(petal.clone(), hue.alpha(if i % 2 == 1 { 0.81 } else { 0.96 }));
            g.stroke(&petal, true, 1.7, ink);
            g.line(0., -66., 0., -r + 12., 1.5, ink);
            if i % 2 == 1 {
                g.dot(0., -r + 12., 3., Some(ink), None)
            }
            g.restore()
        }
        for i in 0..23 {
            let r = 79. + 5. * i as f32;
            let line = g.round(0., 0., r);
            g.stroke(&line, true, 0.7, paper.alpha(if r < 150. { 0.21 } else { 0.35 }))
        }
        for (k, said) in ["MODULAR GARDEN", if self.feast { "FELIZ NAVIDAD" } else { "モジュラーガーデン" }].into_iter().enumerate() {
            g.save();
            g.rotate(PI * k as f32);
            let (each, size) = if k == 1 && !self.feast { (0.157, 22.) } else { (0.105, 20.) };
            let n = said.chars().count() as f32;
            for (i, c) in said.chars().enumerate() {
                let Some((_, advance, line)) = LETTERS.iter().find(|l| l.0 == c) else { continue };
                g.save();
                g.rotate((i as f32 - (n - 1.) / 2.) * each);
                g.translate(-advance * size / 2., -161.);
                letter(g, line, size, paper);
                g.restore()
            }
            g.dot(-168., 0., 5., Some(orange), Some((paper, 1.5)));
            g.restore()
        }
        self.disc(g, 0., 0., 76., paper, 2.);
        for (r, w) in [(75.45, 1.), (58.1, 1.), (54.2, 1.), (43.3, 1.), (24.6, 2.)] {
            g.dot(0., 0., r, None, Some((ink, w)))
        }
        if self.feast {
            feast::star(g, 0., 0., 40., peach, ink, 2.)
        }
        self.disc(g, 0., 0., 8., ink, 1.6);
        g.restore();
        // The pivot stays fixed: the stylus travels the record.
        self.disc(g, 457., 98., 38., paper, 2.);
        g.dot(457., 98., 33., None, Some((ink, 1.6)));
        self.disc(g, 457., 98., 19., ink, 1.6);
        g.save();
        g.translate(457., 98.);
        g.rotate(if moving { 0.411 + share * 0.347 } else { 0.085 });
        self.boxed(g, -6., -48., 12., 337., paper, 2.);
        self.boxed(g, -17., -61., 34., 31., paper, 2.);
        for j in 0..7 {
            let y = -57. + 4. * j as f32;
            g.line(-15., y, 15., y, 1., ink)
        }
        self.disc(g, 0., 0., 13., paper, 2.3);
        self.disc(g, 0., 0., 7., ink, 1.6);
        self.boxed(g, -13., 275., 26., 42., paper, 2.);
        self.boxed(g, -7., 299., 14., 12., orange, 1.6);
        g.restore();
        g.label("BPM", 481., 332., 14., At::Middle, MONO, ink);
        g.line(481., 344., 481., 432., 2., ink);
        for i in 0..11 {
            let y = 344. + 8.8 * i as f32;
            g.line(489., y, if i % 5 == 0 { 501. } else { 495. }, y, 1., ink)
        }
        let y = 432. - 88. * (self.p.bpm as f32 - 48.) / 132.;
        self.boxed(g, 468., y - 6., 26., 12., paper, 2.);
        g.line(469., y, 493., y, 2., ink);
        g.label(self.p.bpm.to_string(), 481., 454., 16., At::Middle, PIXEL, ink);
        g.dot(50., 425., 18., None, Some((ink, 1.6)));
        self.disc(g, 50., 425., 13., if moving { orange } else { paper }, 1.6);
        self.boxed(g, 76., 421., 9., 9., if moving { orange } else { ink }, 1.6);
        g.label(if moving { "ON" } else { "OFF" }, 92., 432., 14., At::Left, MONO, ink)
    }
    fn master(&self, g: &mut Pen) {
        let Inks { paper, ink, orange, .. } = self.c;
        let (s, flora) = (self.s, &self.s.flora);
        self.chassis(g, 536., 250.);
        g.label("MASTER", 29., 41., 24., At::Left, DELA, ink);
        g.label("ステレオ", 181., 41., 16., At::Left, DELA, ink);
        g.label("L + R", 507., 41., 17., At::Right, MONO, ink);
        g.frame(30., 61., 476., 116., 1.6, ink);
        for i in 0..53 {
            for j in 0..13 {
                g.quad(34. + 9. * i as f32, 65. + 9. * j as f32, 1.4, 1.4, ink.alpha(0.22))
            }
        }
        let ([x, y], k) = (g.on([31., 62.]), g.k());
        g.draw(|p| flora.scope(p, [x, y, 474. * k, 114. * k], ink, orange, 2.5 * k));
        let level = if flora.rms > 0.0001 { format!("{:.1} dB", db(flora.rms)) } else { "−∞ dB".into() };
        g.label(level, 497., 167., 15., At::Right, PIXEL, ink);
        for i in 0..3 {
            let x = 30. + 52. * i as f32;
            self.boxed(g, x, 194., 52., 32., if i == 1 { ink } else { paper }, 2.);
            if i == 1 && s.running {
                g.quad(103., 203., 4., 15., paper);
                g.quad(111., 203., 4., 15., paper)
            } else if i == 1 {
                g.quad(101., 203., 14., 14., paper)
            } else {
                let (x, way) = (x + 26., i as f32 - 1.);
                g.fill(vec![[x - way * 7., 202.], [x + way * 5., 210.], [x - way * 7., 218.]], ink);
                g.line(x + way * 7., 202., x + way * 7., 218., 3., ink)
            }
        }
        let done = if s.running { s.tick.max(0) % 16 + 1 } else { 0 };
        for i in 0..16 {
            g.quad(212. + 6. * i as f32, 203., 3., 15., if i < done { orange } else { ink })
        }
        let chord = s.chord.clone().unwrap_or_else(|| {
            let scale = format!("{:?}", self.p.scale).to_uppercase();
            format!("{} / {scale}", NOTES[self.p.root.rem_euclid(12) as usize])
        });
        g.label(&*chord, 328., 216., fit(&chord, 16., MONO, 115.), At::Left, MONO, ink);
        self.dial(g, 481., 210., 50., self.p.volume as f32 / 100.)
    }
    fn drums(&self, g: &mut Pen) {
        let Inks { paper, ink, orange, blue, pink, .. } = self.c;
        let tick = self.s.tick;
        let track = &self.p.roots().tracks[3];
        let kit = self.p.kit.as_ref();
        let count = kit.map_or(8, |k| k.size);
        let mut t = track.clone();
        t.size = count;
        let now = cell_at(&t, tick.max(0) / if kit.is_some() { 1 } else { track.division as i64 }) as i32;
        let base = now / 8 * 8;
        g.label("RHYTHM", 48., 110., 15., At::Left, MONO, ink);
        g.label(format!("{:02} / {count:02}", now + 1), 314., 110., 16., At::Right, PIXEL, ink);
        for i in 0..3usize {
            let y = 131. + 36. * i as f32;
            g.label(["BD", "SD", "HH"][i], 48., y + 18., 14., At::Left, MONO, ink);
            for j in 0..8.min(count - base) {
                let (step, x) = (base + j, 80. + 30. * j as f32);
                let on = kit.map_or(self.p.drums[i] >> step & 1 == 1, |k| k.rows[i].steps.contains_key(&step));
                let here = tick >= 0 && now == step;
                let hit = here && self.voices.iter().any(|v| v.id == 3 && v.n == i as i32);
                self.boxed(g, x, y, 25., 26., if hit { ink } else if on { [orange, pink, blue][i] } else { paper }, 1.45);
                if here {
                    g.quad(x + 5., y + 20., 15., 3., if hit { paper } else { ink })
                }
            }
        }
        g.line(48., 244., 314., 244., 1., ink)
    }
    fn contour(&self, g: &mut Pen) {
        let Inks { paper, ink, peach, .. } = self.c;
        g.label("VCF", 48., 273., 15., At::Left, MONO, ink);
        g.label("ADSR", 169., 273., 15., At::Left, MONO, ink);
        self.dial(g, 73., 315., 56., ((self.cutoff / 100.).log10() / 2.) as f32);
        self.dial(g, 132., 315., 52., ((self.p.q - 0.1) / 11.9) as f32);
        g.label("FREQ", 73., 363., 13., At::Middle, MONO, ink);
        g.label("RES", 132., 363., 13., At::Middle, MONO, ink);
        let (x, y, w, h) = (173., 284., 142., 71.);
        g.frame(x, y, w, h, 1.6, ink);
        let [a, d, s, r] = [self.p.env.attack, self.p.env.decay, self.p.env.sustain, self.p.env.release].map(|v| v as f32);
        let mut at = 0.;
        let points = [(0., 0.), (a * 0.22, 1.), (d * 0.22, s), (0.3, s), (r * 0.26, 0.)].map(|(by, high)| {
            at += by;
            [at, high]
        });
        let line: Vec<_> = points.iter().map(|p| [x + 6. + p[0] * (w - 14.) / at, y + h - 8. - p[1] * (h - 16.)]).collect();
        g.fill(line.clone(), peach.alpha(0.5));
        g.stroke(&line, false, 2., ink);
        for (i, [a, b]) in line.iter().enumerate().skip(1) {
            self.boxed(g, a - 3.5, b - 3.5, 7., 7., if i == 3 { ink } else { paper }, 1.8)
        }
    }
    fn mixer(&self, g: &mut Pen) {
        let Inks { paper, ink, orange, blue, pink, green, peach } = self.c;
        g.label("MIXER", 770., 110., 15., At::Left, MONO, ink);
        g.label("5 CH", 1050., 110., 15., At::Right, MONO, ink);
        for (i, c) in [orange, pink, blue, green, peach].into_iter().enumerate() {
            let (x, y, h) = (783. + 58. * i as f32, 145., 187.);
            g.line(x - 12., 128., x + 25., 128., 5., c);
            g.line(x, y, x, y + h, 2., ink);
            for k in 0..11 {
                let y = y + k as f32 * h / 10.;
                g.line(x - 13., y, x - if k % 5 == 0 { 6. } else { 9. }, y, 1.1, ink)
            }
            let f = y + h * (1. - self.p.level(i) as f32 / 100.);
            let open = self.p.roots().open(i);
            self.boxed(g, x - 12., f - 7., 24., 14., if open { paper } else { ink }, 2.);
            g.line(x - 11., f, x + 11., f, 2., if open { ink } else { paper });
            let lit = place(self.s.meters[i]) * 28.;
            for k in 1..=28 {
                let c = if k > 25 { orange } else { ink };
                g.quad(x + 19., 332. - 6.7 * k as f32, 9., 4.7, if k as f32 <= lit { c } else { c.alpha(0.18) })
            }
            g.label(NAMES[i].to_uppercase(), x + 5., 362., 13., At::Middle, MONO, ink)
        }
    }
    fn patchbay(&self, g: &mut Pen) {
        let Inks { paper, ink, orange, blue, pink, green, .. } = self.c;
        let (from, to) = ([95., 225., 485., 745.], [355., 1005., 615., 875.]);
        let routes = &self.p.routes;
        let jack = |g: &mut Pen, x: f32, name: &str, on: bool| {
            g.label(name, x, 418., 15., At::Middle, MONO, ink);
            self.disc(g, x, 443., 14., paper, 2.);
            self.disc(g, x, 443., 10., if on { paper } else { ink }, 1.6)
        };
        for i in 0..4 {
            jack(g, from[i], ["VCO A", "VCO B", "SUB", "BEAT"][i], routes[i] >= 0);
            jack(g, to[i], ["VCF", "ECHO", "ROOM", "OUT"][i], routes.contains(&(i as i32)))
        }
        for i in 0..4 {
            let Ok(end) = usize::try_from(routes[i]) else { continue };
            let (x, end, c) = (from[i], to[end], [orange, blue, pink, green][i]);
            let depth = 58. + ((i + 1) % 3) as f32 * 14. + ((end - x).abs() / 68.).min(9.);
            self.cable(g, [x, 443.], [end, 443.], c, depth, Way::Hang);
            for a in [x, end] {
                self.disc(g, a, 443., 9., c, 1.6)
            }
        }
    }
    fn manual(&self, g: &mut Pen) {
        let Inks { paper, ink, orange, peach, .. } = self.c;
        for i in 0..2 {
            let x = 49. + 48. * i as f32;
            g.frame(x, 544., 34., 182., 1.6, ink);
            let y = if i == 1 { 702. - (self.echo / 100.).clamp(0., 1.) as f32 * 140. } else { (635. - (self.p.tune + self.s.pitch * 40.) as f32 * 1.6).clamp(566., 704.) };
            for j in -4..=4 {
                let y = y + 4. * j as f32;
                g.line(x + 1., y, x + 33., y, if j == 0 { 6. } else { 1.1 }, ink)
            }
            g.label(["TUNE", "ECHO"][i], x + 17., 750., 13., At::Middle, MONO, ink)
        }
        let held = |n: i32| self.voices.iter().any(|v| v.id != 3 && v.n == n);
        const WHITE: [i32; 7] = [0, 2, 4, 5, 7, 9, 11];
        for i in 0..15 {
            let n = 48 + 12 * (i / 7) + WHITE[i as usize % 7];
            let x = 152. + 60. * i as f32;
            self.boxed(g, x, 544., 60., 206., if held(n) { peach } else { paper }, 1.6);
            if n % 12 == 0 {
                g.label(note(n), x + 8., 736., 14., At::Left, MONO, ink)
            }
        }
        for i in 0..14 {
            if [2, 6].contains(&(i % 7)) {
                continue;
            }
            let n = 49 + 12 * (i / 7) + WHITE[i as usize % 7];
            self.boxed(g, 152. + 60. * (i + 1) as f32 - 18., 544., 36., 121., if held(n) { orange } else { ink }, 1.6)
        }
    }
    fn machine(&self, g: &mut Pen) {
        let Inks { paper, ink, blue, .. } = self.c;
        self.chassis(g, 1100., 780.);
        g.line(28., 0., 28., 780., 1.5, ink);
        g.line(1072., 0., 1072., 780., 1.5, ink);
        g.label("MG–02", 47., 57., 40., At::Left, DELA, ink);
        g.label("モジュラーガーデン", 250., 52., 17., At::Left, DELA, ink);
        g.label(format!("MODULAR GARDEN   /   {} BPM", self.p.bpm), 1052., 51., 17., At::Right, MONO, ink);
        for y in [75., 392., 524.] {
            g.line(48., y, 1052., y, 2., ink)
        }
        g.line(337., 92., 337., 374., 1.5, ink);
        g.line(744., 92., 744., 374., 1.5, ink);
        self.drums(g);
        self.contour(g);
        let (lcd, lit) = if self.dark { (paper, ink) } else { (ink, paper) };
        self.boxed(g, 358., 92., 364., 281., lcd, 1.6);
        let ([x, y], k) = (g.on([359., 93.]), g.k());
        g.draw(|p| lattice(p, [x, y, 362. * k, 279. * k], lit, 28. * k));
        g.label("FLORA  /  X-Y", 373., 119., 14., At::Left, PIXEL, lit);
        g.label(format!("SEED {}", self.p.seed), 707., 119., 14., At::Right, PIXEL, lit);
        let [x, y] = g.on([395., 112.]);
        // Six points in December, as snow has them.
        let petals = if self.feast { 7. } else { 5. + self.p.wave[0] as f32 };
        if self.feast {
            self.globe(g, lit.alpha(0.75))
        }
        g.draw(|p| self.s.flora.flower(p, [x, y, 290. * k, 246. * k], petals, lit, blue));
        self.mixer(g);
        self.patchbay(g);
        self.manual(g)
    }
}
/// A letter of the record, from its outline in ems.
fn letter(g: &mut Pen, line: &str, size: f32, c: Color) {
    let mut path = Path::new();
    let (mut op, mut n, mut at) = (' ', vec![], [0f32; 2]);
    let spaced = line.chars().fold(String::new(), |mut s, c| {
        if c.is_ascii_alphabetic() {
            s.push(' ');
            s.push(c);
            s.push(' ')
        } else {
            s.push(c)
        }
        s
    });
    let on = |g: &Pen, p: [f32; 2]| g.on([p[0] * size, p[1] * size]);
    for word in spaced.split_whitespace() {
        match word.parse::<f32>() {
            Ok(v) => n.push(v),
            Err(_) => {
                op = word.chars().next().unwrap();
                n.clear();
                if op == 'Z' {
                    path = path.close()
                }
                continue;
            }
        }
        let full = match op {
            'H' | 'V' => 1,
            'Q' => 4,
            _ => 2,
        };
        if n.len() < full {
            continue;
        }
        at = match op {
            'H' => [n[0], at[1]],
            'V' => [at[0], n[0]],
            _ => [n[full - 2], n[full - 1]],
        };
        path = match op {
            'M' => path.move_to(on(g, at)),
            'Q' => path.quad_to(on(g, [n[0], n[1]]), on(g, at)),
            _ => path.line_to(on(g, at)),
        };
        n.clear();
        // Numbers after a start go on as lines.
        if op == 'M' {
            op = 'L'
        }
    }
    g.draw(|s| s.fill_path(&path, c))
}
impl Room<'_> {
    fn down(&self, g: &mut Pen, a: [f32; 2], b: [f32; 2], c: Color) {
        let depth = ((b[1] - a[1] - 66.) / 2.).max(4.);
        self.cable(g, [a[0], a[1] + 33.], [b[0], b[1] - 33.], c, depth, Way::Down);
        self.plug(g, a[0], a[1], PI / 2.);
        self.plug(g, b[0], b[1], -PI / 2.)
    }
    /// The two cables between the three machines.
    fn connect(&self, g: &mut Pen) {
        let Inks { orange, blue, .. } = self.c;
        let Layout { deck: [x, y, s], meter: [a, b, r], synth: [i, j, t], .. } = *self.l;
        if self.l.w > self.l.h {
            for (y, z, c) in [(356., 496., orange), (876., 630., blue)] {
                self.cable(g, [635., y], [721., z], c, 56., Way::Side);
                self.plug(g, 606., y, 0.);
                self.plug(g, 750., z, PI)
            }
            return;
        }
        let (from, to, k) = if self.l.w == self.l.h {
            let (sy, ey, ex) = (y + 167. * s, b + 158. * r, x + 536. * s);
            self.cable(g, [ex + 33., sy], [a - 33., ey], orange, 14., Way::Side);
            self.plug(g, ex, sy, 0.);
            self.plug(g, a, ey, PI);
            (260., 690., 0.64)
        } else {
            self.down(g, [x + 280. * s, y + 480. * s], [a + 302. * r, b], orange);
            (262., 450., 0.7)
        };
        let [l, u] = [a + from * r, b + 250. * r];
        g.save();
        g.translate(l, u);
        g.scale(k);
        self.down(g, [0., 0.], [(i + to * t - l) / k, (j - u) / k], blue);
        g.restore()
    }
    fn caption(&self, g: &mut Pen, said: &Caption) {
        let Inks { ink, orange, .. } = self.c;
        let (mut x, y, w) = (self.l.left, self.l.foot, self.l.w - self.l.left);
        self.disc(g, x + 9., y - 10., 8., orange, 2.);
        let size = fit(&said.who, 30., DELA, (w - x) * 0.4);
        g.label(&*said.who, x + 32., y, size, At::Left, DELA, ink);
        x += 32. + wide(&said.who, size, DELA) + 40.;
        if let Some((line, typing)) = &said.line {
            let size = fit(line, 20., MONO, w - x - 20.);
            g.label(&**line, x, y - 3., size, At::Left, MONO, ink);
            if *typing {
                g.quad(x + wide(line, size, MONO) + 5., y - 20., 11., 21., ink)
            }
        }
    }
}
/// The picture, as large as fits in the room it is given.
pub fn picture(m: &Moment, print: &Print, l: &Layout, [w, h]: [f32; 2], still: bool) -> El {
    let [paper, ink, orange, blue, pink, green, peach] = print.colors.map(Color::srgb);
    let p = m.patch();
    let room = Room {
        s: m,
        p,
        l,
        c: Inks { paper, ink, orange, blue, pink, green, peach },
        dark: print.dark,
        feast: print.feast(),
        voices: m.sounding.iter().collect(),
        cutoff: m.sound.map_or(p.cutoff, |s| s.0),
        echo: m.sound.map_or(p.echo, |s| s.1),
        still,
    };
    let k = (w / l.w).min(h / l.h);
    let mut pen = Pen::new(k);
    let g = &mut pen;
    if room.feast {
        room.sky(g)
    }
    let share = room.top(g);
    for ([x, y, z], draw) in [(l.deck, 0), (l.meter, 1), (l.synth, 2)] {
        g.save();
        g.translate(x, y);
        g.scale(z);
        match draw {
            0 => room.deck(g, share),
            1 => room.master(g),
            _ => room.machine(g),
        }
        g.restore()
    }
    room.connect(g);
    if room.feast {
        room.garland(g)
    }
    if let Some(said) = &m.caption {
        room.caption(g, said)
    }
    let (cw, ch) = (l.w * k, l.h * k);
    area([(w - cw) / 2., (h - ch) / 2., cw, ch])
        .child(canvas(pen.shape.view_box(cw, ch)).size(cw, ch).absolute(0., 0.))
        .children(pen.words)
}
/// The paper under it and the grain over it.
pub fn sheet(picture: El, print: &Print, grain: &Pixels, [w, h]: [f32; 2], tile: f32) -> El {
    area([0., 0., w, h])
        .fill(Color::srgb(print.colors[0]))
        .child(picture)
        .child(area([0., 0., w, h]).pixels_wrap(grain, [0., 0., tile, tile], PixelsWrap::Repeat).inert())
}
