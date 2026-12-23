//! Band-limited tables. Three per octave, each with the partials that still fit.
use garden_core::music::Timbre;
use std::f32::consts::PI;

const SIZE: usize = 2048;
const RANGES: usize = 33;
const PARTIALS: usize = 1024;

pub struct Table {
    ranges: Vec<Vec<f32>>,
}
pub struct Waves {
    /// Sine, triangle, saw, square.
    plain: [Table; 4],
    reed: Table,
    mist: Table,
    wood: Table,
    tape: Table,
    felt: Table,
    tine: Table,
    wool: Table,
    bellows: Table,
    lowest: f32,
}
impl Table {
    fn new(partial: impl Fn(usize) -> f32) -> Self {
        let sine: Vec<f32> =
            (0..SIZE).map(|i| (2. * PI * i as f32 / SIZE as f32).sin()).collect();
        let mut scale = 0.;
        let ranges = (0..RANGES)
            .map(|r| {
                let count = (PARTIALS as f32 * 2f32.powf(-(r as f32) / 3.)) as usize;
                let mut t = vec![0f32; SIZE + 1];
                for n in 1..count.max(2) {
                    let b = partial(n);
                    if b != 0. {
                        for (i, y) in t[..SIZE].iter_mut().enumerate() {
                            *y += b * sine[i * n % SIZE]
                        }
                    }
                }
                if r == 0 {
                    scale = 1. / t.iter().fold(0f32, |m, y| m.max(y.abs()))
                }
                t.iter_mut().for_each(|y| *y *= scale);
                t[SIZE] = t[0];
                t
            })
            .collect();
        Self { ranges }
    }
    fn list(b: &'static [f32]) -> Self {
        Self::new(|n| b.get(n).copied().unwrap_or(0.))
    }
    #[inline]
    pub fn read(&self, phase: f32, (range, mix): (usize, f32)) -> f32 {
        let x = phase * SIZE as f32;
        let i = (x as usize).min(SIZE - 1);
        let f = x - i as f32;
        let at = |t: &[f32]| t[i] + (t[i + 1] - t[i]) * f;
        let a = at(&self.ranges[range]);
        if mix == 0. { a } else { a + (at(&self.ranges[range + 1]) - a) * mix }
    }
}
impl Waves {
    pub fn new(rate: f64) -> Self {
        let odd = |n: usize| n % 2 == 1;
        Self {
            plain: [
                Table::new(|n| (n == 1) as i32 as f32),
                Table::new(|n| {
                    let sign = if n % 4 == 1 { 1. } else { -1. };
                    if odd(n) { sign * 8. / (PI * n as f32).powi(2) } else { 0. }
                }),
                Table::new(|n| if odd(n) { 2. } else { -2. } / (PI * n as f32)),
                Table::new(|n| if odd(n) { 4. / (PI * n as f32) } else { 0. }),
            ],
            reed: Table::list(&[0., 1., 0.13, 0.09, 0.02, 0.01]),
            mist: Table::list(&[0., 1., 0.49, 0.32, 0.18, 0.145, 0.13, 0.1, 0.09, 0.07, 0.04]),
            wood: Table::list(&[0., 1., 0.38, 0.17, 0.1, 0.13, 0.07, 0.025, 0.04, 0.024, 0.02]),
            tape: Table::list(&[0., 1., 0.22, 0.32, 0.07, 0.08, 0.03, 0.028, 0.02]),
            felt: Table::list(&[0., 1., 0.36, 0.13, 0.07, 0.03, 0.015]),
            tine: Table::list(&[0., 0.6, 1., 0.03, 0.1]),
            wool: Table::list(&[0., 1., 0.5, 0.27, 0.13, 0.09, 0.05, 0.02]),
            bellows: Table::list(&[0., 1., 0.42, 0.36, 0.17, 0.14, 0.06, 0.04]),
            lowest: rate as f32 / 2. / PARTIALS as f32,
        }
    }
    pub fn table(&self, timbre: Timbre, wave: usize) -> &Table {
        match timbre {
            Timbre::Junco => &self.reed,
            Timbre::Bruma => &self.mist,
            Timbre::Madera => &self.wood,
            Timbre::Cinta => &self.tape,
            Timbre::Fieltro => &self.felt,
            Timbre::Cajita => &self.tine,
            Timbre::Lana => &self.wool,
            Timbre::Fuelle => &self.bellows,
            Timbre::Cristal | Timbre::Vco => &self.plain[wave],
        }
    }
    pub fn range(&self, freq: f32) -> (usize, f32) {
        let r = (1. + 3. * (freq.abs().max(1.) / self.lowest).log2()).clamp(0., RANGES as f32 - 2.);
        (r as usize, r.fract())
    }
}
