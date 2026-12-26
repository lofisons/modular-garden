use std::f32::consts::PI;

/// A value that leans on its target, like `setTargetAtTime`.
#[derive(Copy, Clone)]
pub struct Lean {
    pub now: f32,
    pub to: f32,
    k: f32,
}
pub fn lean_rate(seconds: f64, rate: f64) -> f32 {
    (1. - (-1. / (seconds * rate)).exp()) as f32
}
impl Lean {
    pub fn new(value: f32, k: f32) -> Self {
        Self { now: value, to: value, k }
    }
    pub fn aim(&mut self, to: f32, k: f32) {
        self.to = to;
        self.k = k
    }
    pub fn snap(&mut self, value: f32) {
        self.now = value;
        self.to = value
    }
    #[inline]
    pub fn next(&mut self) -> f32 {
        self.now += (self.to - self.now) * self.k;
        self.now
    }
}
#[derive(Copy, Clone)]
pub enum Shape {
    /// Resonance in decibels, as the browser counts it.
    Low,
    High,
    /// Resonance as plain Q.
    Band,
}
#[derive(Copy, Clone, Default)]
pub struct Biquad {
    b: [f32; 3],
    a: [f32; 2],
    z: [f32; 2],
}
impl Biquad {
    pub fn new(shape: Shape, freq: f32, q: f32, rate: f32) -> Self {
        let mut f = Self::default();
        f.set(shape, freq, q, rate);
        f
    }
    pub fn set(&mut self, shape: Shape, freq: f32, q: f32, rate: f32) {
        let w = 2. * PI * (freq / rate).clamp(0.0001, 0.4999);
        let (sin, cos) = w.sin_cos();
        let alpha = match shape {
            Shape::Band => sin / (2. * q),
            _ => sin / (2. * 10f32.powf(q / 20.)),
        };
        let g = 1. / (1. + alpha);
        self.b = match shape {
            Shape::Low => [(1. - cos) / 2. * g, (1. - cos) * g, (1. - cos) / 2. * g],
            Shape::High => [(1. + cos) / 2. * g, -(1. + cos) * g, (1. + cos) / 2. * g],
            Shape::Band => [alpha * g, 0., -alpha * g],
        };
        self.a = [-2. * cos * g, (1. - alpha) * g];
    }
    /// The same curve on another channel.
    pub fn follow(&mut self, other: &Self) {
        self.b = other.b;
        self.a = other.a
    }
    #[inline]
    pub fn run(&mut self, x: f32) -> f32 {
        let y = self.b[0] * x + self.z[0];
        self.z[0] = self.b[1] * x - self.a[0] * y + self.z[1];
        self.z[1] = self.b[2] * x - self.a[1] * y;
        y
    }
    pub fn still(&self) -> bool {
        self.z.iter().all(|z| z.abs() < 1e-7)
    }
    pub fn clear(&mut self) {
        self.z = [0.; 2]
    }
}
