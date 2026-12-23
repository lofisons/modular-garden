use serde::{Deserialize, Serialize};

#[derive(Copy, Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}
pub const CENTER: Point = Point { x: 0.5, y: 0.5 };
pub const SAMPLES_PER_STEP: usize = 4;
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Motion {
    pub enabled: bool,
    pub bars: i32,
    pub path: Vec<Point>,
}
/// Follow the transport in musical time, so a trace survives a tempo change.
pub fn locate(motion: Option<&Motion>, tick: f64) -> Point {
    let Some(m) = motion.filter(|m| m.enabled && !m.path.is_empty()) else {
        return CENTER;
    };
    let position = (tick * SAMPLES_PER_STEP as f64) % m.path.len() as f64;
    let index = position.floor() as usize;
    let (a, b) = (m.path[index], m.path[(index + 1) % m.path.len()]);
    let mix = |a: f64, b: f64| a + (b - a) * (position - index as f64);
    Point { x: mix(a.x, b.x), y: mix(a.y, b.y) }
}
impl Point {
    pub fn octaves(self) -> f64 {
        (self.x - 0.5) * 6.
    }
    pub fn echo(self) -> f64 {
        (self.y - 0.5) * 100.
    }
}
/// Start at any position of a loop. The part not drawn holds the last touch.
pub struct Trace {
    bars: i32,
    points: Vec<Point>,
    start: i64,
    length: usize,
    last: Point,
}
impl Trace {
    pub fn new(bars: i32, at: f64, initial: Point) -> Self {
        Self {
            bars,
            points: vec![],
            start: (at * SAMPLES_PER_STEP as f64).floor() as i64,
            length: bars as usize * 16 * SAMPLES_PER_STEP,
            last: initial,
        }
    }
    pub fn progress(&self) -> f64 {
        self.points.len() as f64 / self.length as f64
    }
    pub fn update(&mut self, tick: f64, value: Option<Point>) {
        let end = ((tick * SAMPLES_PER_STEP as f64).floor() as i64 - self.start)
            .min(self.length as i64 - 1);
        while (self.points.len() as i64) <= end {
            self.points.push(self.last)
        }
        if let (Some(v), true) = (value, end >= 0) {
            let near = |x: f64| (1000. * x.clamp(0., 1.)).round() / 1000.;
            self.last = Point { x: near(v.x), y: near(v.y) };
            self.points[end as usize] = self.last;
        }
    }
    pub fn finish(&self) -> Motion {
        let offset = self.start as usize % self.length;
        let path = (0..self.length)
            .map(|i| *self.points.get((i + self.length - offset) % self.length).unwrap_or(&self.last))
            .collect();
        Motion { enabled: true, bars: self.bars, path }
    }
}
