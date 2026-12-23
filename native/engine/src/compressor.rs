//! The master limiter. It follows the published curve of the Web Audio
//! compressor in Chromium, so the balance of a seed is the same in both.
use std::f32::consts::FRAC_PI_2;

const THRESHOLD: f32 = -15.;
const KNEE: f32 = 30.;
const RATIO: f32 = 8.;
const ATTACK: f32 = 0.003;
const RELEASE: f32 = 0.25;

fn lin(db: f32) -> f32 {
    10f32.powf(0.05 * db)
}
fn db(x: f32) -> f32 {
    20. * x.log10()
}
struct Curve {
    threshold: f32,
    k: f32,
    knee: f32,
    knee_db: f32,
}
impl Curve {
    fn new() -> Self {
        let threshold = lin(THRESHOLD);
        let knee = lin(THRESHOLD + KNEE);
        let bend = |x: f32, k: f32| threshold + (1. - (-k * (x - threshold)).exp()) / k;
        let (mut low, mut high, mut k) = (0.1f32, 10000f32, 5f32);
        for _ in 0..15 {
            let x = knee;
            let slope = (db(bend(x * 1.001, k)) - db(bend(x, k))) / (db(x * 1.001) - db(x));
            if slope < 1. / RATIO { high = k } else { low = k }
            k = (low * high).sqrt();
        }
        Self { threshold, k, knee, knee_db: db(bend(knee, k)) }
    }
    fn at(&self, x: f32) -> f32 {
        if x < self.threshold {
            x
        } else if x < self.knee {
            self.threshold + (1. - (-self.k * (x - self.threshold)).exp()) / self.k
        } else {
            lin(self.knee_db + (db(x) - THRESHOLD - KNEE) / RATIO)
        }
    }
}
pub struct Compressor {
    curve: Curve,
    makeup: f32,
    release: [f32; 5],
    attack_frames: f32,
    settle_frames: f32,
    delay: Vec<[f32; 2]>,
    pos: usize,
    detector: f32,
    gain: f32,
    deepest: f32,
    wanted: f32,
    rate: f32,
    count: usize,
}
impl Compressor {
    pub fn new(rate: f32) -> Self {
        let curve = Curve::new();
        let y = [0.09f32, 0.16, 0.42, 0.98].map(|z| z * RELEASE * rate);
        let poly = |c: [f32; 4]| c.iter().zip(y).map(|(c, y)| c * y).sum::<f32>();
        Self {
            makeup: (1. / curve.at(1.)).powf(0.6),
            curve,
            release: [
                y[0],
                poly([-1.578_832, 2.330_583_7, -0.914_119_4, 0.162_367_76]),
                poly([0.533_414_3, -1.272_736_8, 0.925_885_6, -0.186_563_1]),
                poly([0.087_834_63, -0.169_416_3, 0.085_880_58, -0.004_298_914]),
                poly([-0.042_416_883, 0.111_569_38, -0.097_646_76, 0.028_494_263]),
            ],
            attack_frames: ATTACK * rate,
            settle_frames: 0.0025 * rate,
            delay: vec![[0.; 2]; (0.006 * rate) as usize],
            pos: 0,
            detector: 0.,
            gain: 1.,
            deepest: -1.,
            wanted: 1.,
            rate: 1.,
            count: 0,
        }
    }
    fn plan(&mut self) {
        self.wanted = self.detector.clamp(-1., 1.).asin() / FRAC_PI_2;
        let releasing = self.wanted > self.gain;
        let mut diff = match (self.wanted == 0., releasing) {
            (true, true) => -1.,
            (true, false) => 1.,
            _ => db(self.gain / self.wanted),
        };
        if !diff.is_finite() {
            diff = if releasing { -1. } else { 1. }
        }
        self.rate = if releasing {
            self.deepest = -1.;
            let x = 0.25 * (diff.clamp(-12., 0.) + 12.);
            let frames = self.release.iter().rev().fold(0., |sum, c| sum * x + c);
            lin(5. / frames)
        } else {
            if self.deepest == -1. || self.deepest < diff {
                self.deepest = diff
            }
            1. - (0.25 / self.deepest.max(0.5)).powf(1. / self.attack_frames)
        };
    }
    pub fn run(&mut self, x: [f32; 2]) -> [f32; 2] {
        if self.count % 32 == 0 {
            self.plan()
        }
        self.count = (self.count + 1) % 32;
        let level = x[0].abs().max(x[1].abs());
        let held = if level <= 0.0001 { 1. } else { self.curve.at(level) / level };
        let settle = if held > self.detector {
            lin((-db(held)).max(2.) / self.settle_frames) - 1.
        } else {
            1.
        };
        self.detector = (self.detector + (held - self.detector) * settle).min(1.);
        if self.rate < 1. {
            self.gain += (self.wanted - self.gain) * self.rate
        } else {
            self.gain = (self.gain * self.rate).min(1.)
        }
        let out = std::mem::replace(&mut self.delay[self.pos], x);
        self.pos = (self.pos + 1) % self.delay.len();
        let g = self.makeup * (FRAC_PI_2 * self.gain).sin();
        out.map(|y| y * g)
    }
    pub fn clear(&mut self) {
        self.delay.fill([0.; 2]);
        (self.detector, self.gain, self.deepest, self.count) = (0., 1., -1., 0);
    }
}
