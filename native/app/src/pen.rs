// SPDX-License-Identifier: GPL-3.0-only
//! The hand that draws the manual.
use crate::tongue::text;
use rune::{Color, El, Family, LineCap, Shape, TextStyle, row};
use std::f32::consts::{PI, TAU};

pub const MONO: Family = Family::Mono;
pub const DELA: Family = Family::Named("Dela Gothic One");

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
    /// Words over everything that is drawn, on their baseline and around their middle.
    pub fn label(&mut self, v: impl Into<String>, x: f32, y: f32, size: f32, family: Family, c: Color) {
        let v: String = v.into();
        let ([px, py], size) = (self.on([x, y]), size * self.k());
        let (up, weight) = if family == DELA { (1.086, 400.) } else { (1.005, if family == MONO { 600. } else { 400. }) };
        let tall = size * 1.3;
        let style = TextStyle::new(size, weight).family(family).lh(tall);
        const ROOM: f32 = 1600.;
        let line = row().size(ROOM, tall).items_center().justify_center();
        self.words.push(line.child(text(v).font(style).color(c)).absolute(px - ROOM / 2., py - up * size))
    }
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
