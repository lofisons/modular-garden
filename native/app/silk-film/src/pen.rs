//! The hand that draws a film: Silk's inks and its few strokes, on a picture in memory.
use crate::{
    film::Part,
    letters::{Face, Letters},
};
use std::{f64::consts::TAU, sync::Arc};
use tiny_skia::{Color, FillRule, LineCap, LineJoin, Mask, Paint, Path, PathBuilder, PixmapMut, Rect, Stroke, Transform};

pub type P = [f64; 2];
pub type Rgb = u32;
/// What a film is printed with. Every colour is `0xrrggbb`.
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Inks {
    pub ground: Rgb,
    pub plate: Rgb,
    pub well: Rgb,
    pub cap: Rgb,
    pub ink: Rgb,
    pub soft: Rgb,
    pub side: Rgb,
    pub edge: Rgb,
    pub hair: Rgb,
    pub tone: Rgb,
    pub live: Rgb,
    pub drift: Rgb,
    pub channels: [Rgb; 8],
    pub dark: bool,
}
fn rgb(c: Rgb) -> [f64; 3] {
    [16, 8, 0].map(|s| (c >> s & 255) as f64)
}
fn hue(c: Rgb) -> f64 {
    let [r, g, b] = rgb(c);
    let top = r.max(g).max(b);
    let d = top - r.min(g).min(b);
    if d == 0. {
        return 0.;
    }
    let h = if top == r { (g - b) / d } else if top == g { (b - r) / d + 2. } else { (r - g) / d + 4. };
    (h * 60. + 360.) % 360.
}
/// The colour whose hue is nearest `want`, of those that cannot be taken for `taken`.
fn nearest(all: &[Rgb], want: f64, taken: &[Rgb]) -> Rgb {
    let far = |c: Rgb| {
        let d = (hue(c) - want).abs();
        d.min(360. - d)
    };
    let clear = |c: Rgb| {
        let to = |t: &Rgb| rgb(c).iter().zip(rgb(*t)).map(|(a, b)| (a - b).powi(2)).sum::<f64>().sqrt();
        taken.iter().map(to).fold(f64::INFINITY, f64::min)
    };
    let first = |a: Rgb, c: Rgb, better: bool| if better { c } else { a };
    let free: Vec<Rgb> = all.iter().copied().filter(|c| clear(*c) >= 48.).collect();
    match free.split_first() {
        Some((f, rest)) => rest.iter().fold(*f, |a, c| first(a, *c, far(*c) < far(a))),
        None => all.iter().fold(all[0], |a, c| first(a, *c, clear(*c) > clear(a))),
    }
}
impl Inks {
    /// The colour of each part, on its cable and on its keys: orange, blue, pink and green, or what the palette has nearest.
    pub fn parts(&self) -> [Rgb; 4] {
        let mut out = [self.tone; 4];
        if self.side == self.tone {
            return out;
        }
        let mut taken = Vec::new();
        for (part, hue) in [(Part::Drums, 24.), (Part::Bass, 205.), (Part::Lead, 145.), (Part::Chords, 325.)] {
            let c = nearest(&self.channels, hue, &taken);
            out[part as usize] = c;
            taken.push(c)
        }
        out
    }
    /// Everything in one ink: the first pass of a print.
    pub fn single(&self) -> Self {
        let (g, t) = (self.ground, self.tone);
        Self { plate: g, well: g, cap: g, side: t, ink: t, soft: t, edge: t, hair: t, live: t, drift: t, channels: [t; 8], ..*self }
    }
}

#[derive(Copy, Clone, PartialEq)]
pub enum Align {
    Left,
    Center,
    Right,
}
#[derive(Copy, Clone)]
pub struct Word {
    pub align: Align,
    pub color: Option<Rgb>,
    pub face: Face,
    /// The most it may take: past it, its letters are smaller.
    pub max: f64,
}
pub const W: Word = Word { align: Align::Left, color: None, face: Face::Read, max: 0. };
impl Word {
    pub fn right(self) -> Self {
        Self { align: Align::Right, ..self }
    }
    pub fn mid(self) -> Self {
        Self { align: Align::Center, ..self }
    }
    pub fn ink(self, c: Rgb) -> Self {
        Self { color: Some(c), ..self }
    }
    pub fn face(self, face: Face) -> Self {
        Self { face, ..self }
    }
    pub fn max(self, max: f64) -> Self {
        Self { max, ..self }
    }
}

/// A shape as it is being written.
#[derive(Default)]
pub struct Trace {
    b: PathBuilder,
    open: bool,
}
impl Trace {
    pub fn to(&mut self, x: f64, y: f64) {
        if self.open { self.b.line_to(x as f32, y as f32) } else { self.b.move_to(x as f32, y as f32) }
        self.open = true
    }
    pub fn go(&mut self, x: f64, y: f64) {
        self.open = false;
        self.to(x, y)
    }
    pub fn curve(&mut self, a: P, b: P, to: P) {
        let [a, b, c] = [a, b, to].map(|p| p.map(|x| x as f32));
        self.b.cubic_to(a[0], a[1], b[0], b[1], c[0], c[1])
    }
    /// From one angle to another, either way round.
    pub fn arc(&mut self, x: f64, y: f64, r: f64, a: f64, b: f64) {
        let n = ((b - a).abs() / (TAU / 6.)).ceil().max(1.);
        let (step, at) = ((b - a) / n, |a: f64| [x + a.cos() * r, y + a.sin() * r]);
        let k = 4. / 3. * (step / 4.).tan() * r;
        let [px, py] = at(a);
        self.to(px, py);
        for i in 0..n as i32 {
            let (u, v) = (a + step * i as f64, a + step * (i + 1) as f64);
            let (p, q) = (at(u), at(v));
            self.curve([p[0] - u.sin() * k, p[1] + u.cos() * k], [q[0] + v.sin() * k, q[1] - v.cos() * k], q)
        }
    }
    pub fn dot(&mut self, x: f64, y: f64, r: f64) {
        self.b.push_circle(x as f32, y as f32, r as f32);
        self.open = false
    }
    pub fn rect(&mut self, x: f64, y: f64, w: f64, h: f64) {
        if let Some(r) = Rect::from_xywh(x as f32, y as f32, w as f32, h as f32) {
            self.b.push_rect(r)
        }
        self.open = false
    }
    pub fn close(&mut self) {
        self.b.close();
        self.open = false
    }
    pub fn done(self) -> Option<Path> {
        self.b.finish()
    }
}
/// Points joined by a line.
pub fn joined(all: impl IntoIterator<Item = P>) -> Option<Path> {
    let mut t = Trace::default();
    for [x, y] in all {
        t.to(x, y)
    }
    t.done()
}

/// A line with the distance of each of its points from the first.
pub struct Way {
    pub points: Vec<P>,
    pub far: Vec<f64>,
    pub long: f64,
}
pub fn way(points: Vec<P>) -> Way {
    let (mut far, mut long) = (vec![0.], 0.);
    for w in points.windows(2) {
        long += (w[1][0] - w[0][0]).hypot(w[1][1] - w[0][1]);
        far.push(long)
    }
    Way { points, far, long }
}
/// A curve from `a` to `b` that leaves each by its handle.
pub fn curve(a: P, ha: P, hb: P, b: P) -> Vec<P> {
    (0..=36).map(|i| {
        let t = i as f64 / 36.;
        let u = 1. - t;
        let k = [u * u * u, 3. * u * u * t, 3. * u * t * t, t * t * t];
        [0, 1].map(|d| k[0] * a[d] + k[1] * ha[d] + k[2] * hb[d] + k[3] * b[d])
    }).collect()
}

/// How far down a clip was, to go back to it.
pub struct Held {
    at: Transform,
    clip: Option<Arc<Mask>>,
}
pub struct Pen<'a> {
    px: PixmapMut<'a>,
    at: Transform,
    clip: Option<Arc<Mask>>,
    /// How much of what is drawn is seen.
    pub alpha: f32,
    pub letters: &'a Letters,
    pub inks: Inks,
    pub parts: [Rgb; 4],
}
impl<'a> Pen<'a> {
    pub fn new(px: PixmapMut<'a>, letters: &'a Letters, inks: Inks) -> Self {
        Self { px, at: Transform::identity(), clip: None, alpha: 1., letters, inks, parts: inks.parts() }
    }
    /// The colour of a part.
    pub fn of(&self, p: Part) -> Rgb {
        self.parts[p as usize]
    }
    pub fn dress(&mut self, inks: Inks) {
        (self.inks, self.parts) = (inks, inks.parts())
    }
    fn paint(&self, c: Rgb) -> Paint<'static> {
        let [r, g, b] = rgb(c).map(|x| (x / 255.) as f32);
        let mut p = Paint { anti_alias: true, ..Paint::default() };
        p.set_color(Color::from_rgba(r, g, b, self.alpha).expect("a colour"));
        p
    }
    // ---- where it draws
    pub fn save(&self) -> Held {
        Held { at: self.at, clip: self.clip.clone() }
    }
    pub fn back(&mut self, h: Held) {
        (self.at, self.clip) = (h.at, h.clip)
    }
    pub fn translate(&mut self, x: f64, y: f64) {
        self.at = self.at.pre_translate(x as f32, y as f32)
    }
    pub fn scale(&mut self, x: f64, y: f64) {
        self.at = self.at.pre_scale(x as f32, y as f32)
    }
    pub fn rotate(&mut self, a: f64) {
        self.at = self.at.pre_concat(Transform::from_rotate(a.to_degrees() as f32))
    }
    /// Draws something in its own place, at its own size.
    pub fn at<T>(&mut self, x: f64, y: f64, k: f64, draw: impl FnOnce(&mut Self) -> T) -> T {
        let h = self.save();
        self.translate(x, y);
        self.scale(k, k);
        let out = draw(self);
        self.back(h);
        out
    }
    /// Draws with the paper turned.
    pub fn turned<T>(&mut self, x: f64, y: f64, a: f64, draw: impl FnOnce(&mut Self) -> T) -> T {
        self.at(x, y, 1., |p| {
            p.rotate(a);
            draw(p)
        })
    }
    /// From here on, only what is inside is drawn.
    pub fn clip(&mut self, shape: &Path) {
        let mut m = match &self.clip {
            Some(m) => (**m).clone(),
            None => {
                let Some(mut m) = Mask::new(self.px.width(), self.px.height()) else { return };
                m.fill_path(shape, FillRule::Winding, true, self.at);
                self.clip = Some(Arc::new(m));
                return;
            }
        };
        m.intersect_path(shape, FillRule::Winding, true, self.at);
        self.clip = Some(Arc::new(m))
    }
    pub fn clip_rect(&mut self, x: f64, y: f64, w: f64, h: f64) {
        let mut t = Trace::default();
        t.rect(x, y, w, h);
        if let Some(p) = t.done() {
            self.clip(&p)
        }
    }
    // ---- what it draws
    pub fn fill(&mut self, x: f64, y: f64, w: f64, h: f64, c: Rgb) {
        // a canvas fills backwards too
        let (x, w) = if w < 0. { (x + w, -w) } else { (x, w) };
        let (y, h) = if h < 0. { (y + h, -h) } else { (y, h) };
        if let Some(r) = Rect::from_xywh(x as f32, y as f32, w as f32, h as f32) {
            self.px.fill_rect(r, &self.paint(c), self.at, self.clip.as_deref())
        }
    }
    pub fn shape(&mut self, path: &Option<Path>, c: Rgb) {
        if let Some(p) = path {
            self.px.fill_path(p, &self.paint(c), FillRule::Winding, self.at, self.clip.as_deref())
        }
    }
    fn trace(&mut self, path: &Option<Path>, c: Rgb, weight: f64, cap: LineCap, join: LineJoin) {
        if let Some(p) = path {
            let s = Stroke { width: weight as f32, miter_limit: 10., line_cap: cap, line_join: join, dash: None };
            self.px.stroke_path(p, &self.paint(c), &s, self.at, self.clip.as_deref())
        }
    }
    pub fn stroke(&mut self, path: &Option<Path>, c: Rgb, weight: f64) {
        self.trace(path, c, weight, LineCap::Butt, LineJoin::Miter)
    }
    /// With its corners round.
    pub fn smooth(&mut self, path: &Option<Path>, c: Rgb, weight: f64) {
        self.trace(path, c, weight, LineCap::Butt, LineJoin::Round)
    }
    pub fn border(&mut self, x: f64, y: f64, w: f64, h: f64, c: Rgb, weight: f64) {
        let mut t = Trace::default();
        t.rect(x, y, w, h);
        self.stroke(&t.done(), c, weight)
    }
    #[allow(clippy::too_many_arguments)]
    pub fn box_(&mut self, x: f64, y: f64, w: f64, h: f64, c: Rgb, weight: f64, inside: Rgb) {
        self.fill(x, y, w, h, inside);
        self.border(x, y, w, h, c, weight)
    }
    pub fn line(&mut self, x: f64, y: f64, a: f64, b: f64, c: Rgb, weight: f64) {
        self.stroke(&joined([[x, y], [a, b]]), c, weight)
    }
    pub fn disc(&mut self, x: f64, y: f64, r: f64, c: Rgb) {
        if r > 0. {
            self.shape(&PathBuilder::from_circle(x as f32, y as f32, r as f32), c)
        }
    }
    pub fn circle(&mut self, x: f64, y: f64, r: f64, c: Rgb, weight: f64) {
        if r > 0. {
            self.stroke(&PathBuilder::from_circle(x as f32, y as f32, r as f32), c, weight)
        }
    }
    pub fn round(&mut self, x: f64, y: f64, r: f64, c: Rgb, weight: f64, inside: Rgb) {
        self.disc(x, y, r, inside);
        self.circle(x, y, r, c, weight)
    }
    #[allow(clippy::too_many_arguments)]
    pub fn bow(&mut self, x: f64, y: f64, r: f64, a: f64, b: f64, c: Rgb, weight: f64) {
        if (a - b).abs() < 1e-4 {
            return;
        }
        let mut t = Trace::default();
        t.arc(x, y, r, a.min(b), a.max(b));
        self.stroke(&t.done(), c, weight)
    }
    // ---- words
    pub fn wide(&self, s: &str, size: f64, face: Face) -> f64 {
        self.letters.line(face, s).wide * size
    }
    pub fn word(&mut self, s: &str, x: f64, y: f64, mut size: f64, w: Word) {
        let s = crate::words::said(s);
        let (line, c) = (self.letters.line(w.face, s), w.color.unwrap_or(self.inks.ink));
        if w.max > 0. && line.wide * size > w.max {
            size = (size * 0.45).max(w.max / line.wide)
        }
        let long = line.wide * size;
        let from = x - match w.align {
            Align::Left => 0.,
            Align::Center => long / 2.,
            Align::Right => long,
        };
        let paint = self.paint(c);
        for m in &line.marks {
            let Some(shape) = &m.shape else { continue };
            let z = size as f32;
            let at = self.at.pre_translate(from as f32 + m.x * z, y as f32 + m.y * z).pre_scale(m.scale * z, m.scale * z);
            self.px.fill_path(shape, &paint, FillRule::Winding, at, self.clip.as_deref())
        }
    }
    /// Words round a circle; `under` reads from below.
    pub fn ringed(&mut self, s: &str, r: f64, size: f64, face: Face, c: Rgb, under: bool) {
        let one = |c: char| self.wide(c.encode_utf8(&mut [0; 4]), size, face) + size * 0.05;
        let all: Vec<(char, f64)> = s.chars().map(|c| (c, one(c))).collect();
        let (way, base) = if under { (-1., r + size * 0.72) } else { (1., -r) };
        let mut a = -way * all.iter().map(|x| x.1).sum::<f64>() / r / 2.;
        for (letter, w) in all {
            a += way * w / r / 2.;
            self.turned(0., 0., a, |p| p.word(letter.encode_utf8(&mut [0; 4]), 0., base, size, W.face(face).mid().ink(c)));
            a += way * w / r / 2.
        }
    }
    // ---- its few things
    /// A thing with a body: `up` px of the `high` it can stand. Says where its top is.
    #[allow(clippy::too_many_arguments)]
    pub fn cap(&mut self, x: f64, y: f64, w: f64, h: f64, up: f64, high: f64, face: Rgb, edge: Rgb, weight: f64) -> f64 {
        let (top, bottom) = (y + high - up.clamp(0., high * 1.3), y + h);
        self.fill(x, top, w, bottom - top, self.inks.side);
        self.box_(x, top, w, h - high, edge, weight, face);
        self.line(x, bottom, x + w, bottom, edge, weight);
        self.line(x, top, x, bottom, edge, weight);
        self.line(x + w, top, x + w, bottom, edge, weight);
        top
    }
    /// A knob: orange is where the hand left it; `live`, what something else makes of it.
    pub fn knob(&mut self, x: f64, y: f64, size: f64, v: f64, live: Option<f64>) {
        let i = self.inks;
        let (c, a) = (size / 2., |s: f64| (-225. + 270. * s).to_radians());
        let (r, big, wide) = (c * 0.62, c * 0.82, if size < 50. { 10 } else { 30 });
        let spoke = |p: &mut Self, b: f64, from: f64, to: f64, color: Rgb, w: f64| p.line(x + b.cos() * from, y + b.sin() * from, x + b.cos() * to, y + b.sin() * to, color, w);
        for k in 0..=wide {
            let long = k % 5 == 0;
            spoke(self, a(k as f64 / wide as f64), c * if long { 0.91 } else { 0.95 }, c, if long { i.edge } else { i.hair }, 1.2)
        }
        self.bow(x, y, big, a(0.), a(1.), i.hair, 2.5);
        self.bow(x, y, big, a(0.), a(v), i.tone, 3.5);
        if let Some(l) = live {
            self.bow(x, y, big - 4.5, a(v), a(l), i.drift, 3.5)
        }
        let mut t = Trace::default();
        t.arc(x, y + 5., r, 0., TAU / 2.);
        t.to(x - r, y);
        t.to(x + r, y);
        let foot = t.done();
        self.shape(&foot, i.side);
        self.stroke(&foot, i.edge, 2.);
        self.round(x, y, r, i.edge, 2., i.cap);
        for k in 0..32 {
            spoke(self, a(v) + k as f64 * TAU / 32., r - 1., r - 4., i.edge, 1.)
        }
        spoke(self, a(v), r * 0.2, r - 5., i.ink, 3.)
    }
    /// A stretch of a line, between two distances from its start.
    pub fn stretch(&mut self, way: &Way, from: f64, to: f64, weight: f64, c: Rgb) {
        let (p, far) = (&way.points, &way.far);
        if to <= from {
            return;
        }
        let last = far.len() - 1;
        let spot = |i: usize, d: f64| {
            let k = (d - far[i - 1]) / (far[i] - far[i - 1]).max(1e-6);
            [0, 1].map(|x| p[i - 1][x] + (p[i][x] - p[i - 1][x]) * k)
        };
        let mut i = 1;
        while i < last && far[i] < from {
            i += 1
        }
        let mut all = vec![spot(i, from)];
        while i < last && far[i] < to {
            all.push(p[i]);
            i += 1
        }
        all.push(spot(i, to.min(way.long)));
        self.trace(&joined(all), c, weight, LineCap::Round, LineJoin::Round)
    }
    /// A cable. Where a note goes through, it is barely thicker, and it closes softly behind. `notes`: where each is, and its force.
    #[allow(clippy::too_many_arguments)]
    pub fn vein(&mut self, way: &Way, from: f64, to: f64, weight: f64, rim: f64, c: Rgb, notes: &[(f64, f64)]) {
        let (p, far) = (&way.points, &way.far);
        let n = ((to - from) / 5.).ceil().max(2.) as usize;
        let mut i = 1;
        let spots: Vec<[f64; 5]> = (0..=n).map(|j| {
            let d = from + (to - from) * j as f64 / n as f64;
            while i < far.len() - 1 && far[i] < d {
                i += 1
            }
            let (q, r, long) = (p[i - 1], p[i], (far[i] - far[i - 1]).max(1e-6));
            let k = (d - far[i - 1]) / long;
            let up: f64 = notes.iter().map(|o| (o.1, (d - o.0) / (weight * 2.6))).filter(|o| o.1.abs() < 3.).map(|o| o.0 * (-o.1 * o.1).exp()).sum();
            [q[0] + (r[0] - q[0]) * k, q[1] + (r[1] - q[1]) * k, -(r[1] - q[1]) / long, (r[0] - q[0]) / long, weight / 2. * (1. + 0.3 * up.min(1.))]
        }).collect();
        for (more, c) in [(rim, self.inks.edge), (0., c)] {
            let side = |s: f64| move |o: &[f64; 5]| [o[0] + o[2] * (o[4] + more) * s, o[1] + o[3] * (o[4] + more) * s];
            let shape = joined(spots.iter().map(side(1.)).chain(spots.iter().rev().map(side(-1.))));
            self.shape(&shape, c)
        }
    }
    /// A plate with its outline and its four screws.
    pub fn plate(&mut self, w: f64, h: f64) {
        let i = self.inks;
        self.box_(0., 0., w, h, i.edge, 3., i.plate);
        for x in [15., w - 15.] {
            for y in [15., h - 15.] {
                self.circle(x, y, 4.5, i.edge, 1.5);
                self.line(x - 3., y + 3., x + 3., y - 3., i.edge, 1.2)
            }
        }
    }
    /// Where a sheet lies on the picture, and how big the picture is.
    pub fn place(&self) -> Transform {
        self.at
    }
    pub fn size(&self) -> (u32, u32) {
        (self.px.width(), self.px.height())
    }
    /// Lays another picture of this very size over everything.
    pub fn over(&mut self, sheet: &[u8]) {
        for (d, s) in self.px.data_mut().as_chunks_mut::<4>().0.iter_mut().zip(sheet.as_chunks::<4>().0) {
            let k = 255 - s[3] as u32;
            for (d, s) in d.iter_mut().zip(s) {
                // the whole of a 255th, rounded, without dividing
                let v = *d as u32 * k + 128;
                *d = *s + ((v + (v >> 8)) >> 8) as u8
            }
        }
    }
    /// A picture, `size` wide, with its corner at `x`, `y`.
    pub fn picture(&mut self, of: tiny_skia::PixmapRef, x: f64, y: f64, size: f64) {
        let k = size as f32 / of.width() as f32;
        let paint = tiny_skia::PixmapPaint { quality: tiny_skia::FilterQuality::Bilinear, ..Default::default() };
        self.px.draw_pixmap(0, 0, of, &paint, self.at.pre_translate(x as f32, y as f32).pre_scale(k, k), self.clip.as_deref())
    }
}
