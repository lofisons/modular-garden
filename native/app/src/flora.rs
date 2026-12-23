// SPDX-License-Identifier: GPL-3.0-only
//! The flower and the line under it: both listen to what leaves the limiter.
use garden_engine::Tape;
use rune::{Color, LineCap, Shape};
use std::f32::consts::PI;

const POINTS: usize = 40;
#[derive(Clone)]
pub struct Flora {
    pub line: [f32; POINTS],
    pub rms: f32,
    pub energy: f32,
    pub angle: f32,
}
impl Default for Flora {
    fn default() -> Self {
        Self { line: [0.; POINTS], rms: 0., energy: 0., angle: 0.12 }
    }
}
/// The half after the first rising crossing, gathered into a few heights.
fn shape(s: &[f32], gain: f32) -> [f32; POINTS] {
    let mut out = [0.; POINTS];
    let half = s.len() / 2;
    let from = (1..half).find(|&i| s[i - 1] <= 0. && s[i] > 0.).unwrap_or(0);
    for (p, y) in out.iter_mut().enumerate() {
        let a = from + p * half / POINTS;
        let b = (from + (p + 1) * half / POINTS).max(a + 1);
        *y = (s[a..b].iter().sum::<f32>() / (b - a) as f32 * gain).clamp(-1., 1.)
    }
    for _ in 0..2 {
        let c = out;
        for p in 0..POINTS {
            out[p] = (c[p.saturating_sub(1)] + 2. * c[p] + c[(p + 1).min(POINTS - 1)]) / 4.
        }
    }
    out
}
impl Flora {
    pub fn read(&mut self, tape: &Tape, awake: bool, dt: f32) {
        if !awake {
            self.rms = 0.;
            self.energy = 0.;
            self.line = [0.; POINTS];
            return;
        }
        let wave: Vec<f32> = tape.latest(2048).iter().map(|f| (f[0] + f[1]) / 2.).collect();
        let loud = (wave.iter().map(|x| x * x).sum::<f32>() / wave.len() as f32).sqrt();
        self.rms += (loud - self.rms) * (1. - (-dt / 0.23).exp());
        self.energy = (self.rms * 6.).min(1.);
        let sounds = loud > 0.0001;
        if sounds {
            self.angle += dt * (0.19 + self.energy * 0.48)
        }
        let target = shape(&wave, 3.8);
        let near = 1. - (-(if sounds { 12. } else { 3.2 }) * dt.min(0.1)).exp();
        for (y, to) in self.line.iter_mut().zip(target) {
            *y += (to - *y) * near
        }
    }
    pub fn flower(&self, mut pen: Shape, [x, y, w, h]: [f32; 4], petals: f32, ink: Color, trail: Color) -> Shape {
        for k in (0..7).rev() {
            let phase = self.angle + k as f32 * 0.051;
            let points: Vec<[f32; 2]> = (0..=360)
                .map(|i| {
                    let t = i as f32 * PI / 180.;
                    let r = (158. + 22. * self.energy + (56. + self.energy * 6.) * (petals * t + phase).cos()) / 500.;
                    let a = t + 0.39 * (petals * t - phase * 0.7).sin() + phase * 0.32;
                    [x + w / 2. + w * r * a.cos(), y + h / 2. + h * r * a.sin()]
                })
                .collect();
            let wide = w * if k > 0 { 0.0027 } else { 0.005 };
            let c = if k > 0 { trail } else { ink };
            pen = pen.stroke(points, wide.max(0.8), c.alpha(1. - k as f32 * 0.122))
        }
        pen
    }
    pub fn scope(&self, pen: Shape, [x, y, w, h]: [f32; 4], ink: Color, register: Color, width: f32) -> Shape {
        let at = |by: f32| -> Vec<[f32; 2]> {
            // Four short strokes between heights read as one curve.
            (0..=(POINTS - 1) * 4)
                .map(|i| {
                    let (p, f) = (i / 4, (i % 4) as f32 / 4.);
                    let v = |j: i32| self.line[(p as i32 + j).clamp(0, POINTS as i32 - 1) as usize];
                    let (a, b, c, d) = (v(-1), v(0), v(1), v(2));
                    let s = b + 0.5 * f * (c - a + f * (2. * a - 5. * b + 4. * c - d + f * (3. * (b - c) + d - a)));
                    let near = i as f32 / ((POINTS - 1) * 4) as f32;
                    [x + w * near + by, y + h / 2. - s.clamp(-1.1, 1.1) * h * 0.42 + by]
                })
                .collect()
        };
        pen.stroke(at(2.5), width, register.alpha(0.8)).stroke(at(0.), width, ink)
    }
}
pub fn lattice(mut pen: Shape, [x, y, w, h]: [f32; 4], ink: Color, n: f32) -> Shape {
    let line = |pen: Shape, a: [f32; 2], b: [f32; 2], o: f32| pen.line(a, b, 1., LineCap::Butt, ink.alpha(o));
    let steps = |size: f32, n: f32| (0..(size / n).ceil() as usize).map(move |i| (i as f32 * n).round() + 0.5);
    for i in steps(w, n) {
        pen = line(pen, [x + i, y], [x + i, y + h], 0.1)
    }
    for j in steps(h, n) {
        pen = line(pen, [x, y + j], [x + w, y + j], 0.1)
    }
    for i in steps(w, n / 4.) {
        pen = line(pen, [x + i, y + h / 2. - 1.5], [x + i, y + h / 2. + 1.5], 0.4)
    }
    for j in steps(h, n / 4.) {
        pen = line(pen, [x + w / 2. - 1.5, y + j], [x + w / 2. + 1.5, y + j], 0.4)
    }
    pen
}
