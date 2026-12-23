//! Two seconds of room. The first block is convolved directly, so nothing is
//! late, and the rest in the frequency domain.
use garden_core::music::random;
use std::f32::consts::PI;

const BLOCK: usize = 512;
const N: usize = BLOCK * 2;

#[derive(Copy, Clone, Default)]
struct C {
    re: f32,
    im: f32,
}
struct Fft {
    twiddle: Vec<C>,
}
impl Fft {
    fn new() -> Self {
        let twiddle = (0..N / 2)
            .map(|i| {
                let (im, re) = (-2. * PI * i as f32 / N as f32).sin_cos();
                C { re, im }
            })
            .collect();
        Self { twiddle }
    }
    fn run(&self, d: &mut [C]) {
        let bits = N.trailing_zeros();
        for i in 0..N {
            let j = i.reverse_bits() >> (usize::BITS - bits);
            if i < j {
                d.swap(i, j)
            }
        }
        let mut len = 2;
        while len <= N {
            let step = N / len;
            for part in d.chunks_exact_mut(len) {
                let (a, b) = part.split_at_mut(len / 2);
                for (k, (a, b)) in a.iter_mut().zip(b).enumerate() {
                    let w = self.twiddle[k * step];
                    let t = C { re: b.re * w.re - b.im * w.im, im: b.re * w.im + b.im * w.re };
                    *b = C { re: a.re - t.re, im: a.im - t.im };
                    *a = C { re: a.re + t.re, im: a.im + t.im };
                }
            }
            len *= 2
        }
    }
}
/// Both channels travel in one transform, left as real and right as imaginary.
pub struct Reverb {
    fft: Fft,
    head: [Vec<f32>; 2],
    parts: Vec<[Vec<C>; 2]>,
    spectra: Vec<[Vec<C>; 2]>,
    write: usize,
    /// Newest sample last, doubled so a window is always contiguous.
    recent: [Vec<f32>; 2],
    at: usize,
    block: [Vec<f32>; 2],
    tail: [Vec<f32>; 2],
    pos: usize,
    work: Vec<C>,
}
/// Undo the packing of two real signals.
fn split(d: &[C], out: &mut [Vec<C>; 2]) {
    for k in 0..=BLOCK {
        let (a, b) = (d[k], d[(N - k) % N]);
        out[0][k] = C { re: (a.re + b.re) / 2., im: (a.im - b.im) / 2. };
        out[1][k] = C { re: (a.im + b.im) / 2., im: (b.re - a.re) / 2. };
    }
}
impl Reverb {
    pub fn new(rate: f64) -> Self {
        let len = (rate * 2.) as usize;
        let mut ir = [0i64, 1].map(|ch| {
            (0..len)
                .map(|i| {
                    let fade = 1. - i as f64 / len as f64;
                    ((random(i as i64 + ch * 137933) * 2. - 1.) * fade.powi(3)) as f32
                })
                .collect::<Vec<_>>()
        });
        // The loudness a browser gives to a normalised room.
        let power: f64 = ir.iter().flatten().map(|x| (*x as f64).powi(2)).sum();
        let scale = 0.00125 / (power / (2 * len) as f64).sqrt() * 44100. / rate;
        ir.iter_mut().flatten().for_each(|x| *x *= scale as f32);
        let fft = Fft::new();
        let blank = || [0, 1].map(|_| vec![C::default(); BLOCK + 1]);
        let mut work = vec![C::default(); N];
        let parts: Vec<_> = (1..len.div_ceil(BLOCK))
            .map(|p| {
                work.fill(C::default());
                for (i, w) in work[..BLOCK].iter_mut().enumerate() {
                    let at = |ch: usize| ir[ch].get(p * BLOCK + i).copied().unwrap_or(0.) / N as f32;
                    *w = C { re: at(0), im: at(1) };
                }
                fft.run(&mut work);
                let mut out = blank();
                split(&work, &mut out);
                out
            })
            .collect();
        Self {
            // Reversed, to meet a window that runs forward in time.
            head: [0, 1].map(|ch| ir[ch][..BLOCK].iter().rev().copied().collect()),
            spectra: parts.iter().map(|_| blank()).collect(),
            parts,
            write: 0,
            recent: [0, 1].map(|_| vec![0.; BLOCK * 2]),
            at: 0,
            block: [0, 1].map(|_| vec![0.; N]),
            tail: [0, 1].map(|_| vec![0.; BLOCK]),
            pos: 0,
            fft,
            work,
        }
    }
    pub fn run(&mut self, x: [f32; 2]) -> [f32; 2] {
        let mut out = [0.; 2];
        for ch in 0..2 {
            self.recent[ch][self.at] = x[ch];
            self.recent[ch][self.at + BLOCK] = x[ch];
            let window = &self.recent[ch][self.at + 1..self.at + 1 + BLOCK];
            let mut lanes = [0f32; 8];
            for (a, b) in window.chunks_exact(8).zip(self.head[ch].chunks_exact(8)) {
                for i in 0..8 {
                    lanes[i] += a[i] * b[i]
                }
            }
            out[ch] = lanes.iter().sum::<f32>() + self.tail[ch][self.pos];
            self.block[ch][BLOCK + self.pos] = x[ch];
        }
        self.at = (self.at + 1) % BLOCK;
        self.pos += 1;
        if self.pos == BLOCK {
            self.pos = 0;
            self.turn()
        }
        out
    }
    fn turn(&mut self) {
        for (w, (l, r)) in self.work.iter_mut().zip(self.block[0].iter().zip(&self.block[1])) {
            *w = C { re: *l, im: *r }
        }
        self.fft.run(&mut self.work);
        split(&self.work, &mut self.spectra[self.write]);
        let count = self.parts.len();
        let mut sums = [[C::default(); BLOCK + 1]; 2];
        for (p, part) in self.parts.iter().enumerate() {
            let past = &self.spectra[(self.write + count - p) % count];
            for ch in 0..2 {
                for ((s, a), b) in sums[ch].iter_mut().zip(&past[ch]).zip(&part[ch]) {
                    s.re += a.re * b.re - a.im * b.im;
                    s.im += a.re * b.im + a.im * b.re;
                }
            }
        }
        self.write = (self.write + 1) % count;
        // The inverse is the forward transform of the conjugate.
        for k in 0..=BLOCK {
            let (l, r) = (sums[0][k], sums[1][k]);
            self.work[k] = C { re: l.re - r.im, im: -(l.im + r.re) };
            if k > 0 && k < BLOCK {
                self.work[N - k] = C { re: l.re + r.im, im: l.im - r.re }
            }
        }
        self.fft.run(&mut self.work);
        for i in 0..BLOCK {
            self.tail[0][i] = self.work[BLOCK + i].re;
            self.tail[1][i] = -self.work[BLOCK + i].im;
        }
        for b in &mut self.block {
            b.copy_within(BLOCK.., 0)
        }
    }
    pub fn clear(&mut self) {
        for ch in 0..2 {
            self.recent[ch].fill(0.);
            self.block[ch].fill(0.);
            self.tail[ch].fill(0.);
        }
        self.spectra.iter_mut().flatten().for_each(|s| s.fill(C::default()));
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn matches_the_sum() {
        let rate = 3000.;
        let mut room = Reverb::new(rate);
        // The response to a single click is the room itself.
        let out: Vec<_> = (0..6000).map(|i| room.run([(i == 0) as i32 as f32, 0.])).collect();
        let first = (random(0) * 2. - 1.) as f32;
        let scale = out[0][0] / first;
        for i in [1usize, 400, 511, 512, 513, 1500, 2999, 5000] {
            let want = (random(i as i64) * 2. - 1.) as f32 * (1. - i as f32 / 6000.).powi(3) * scale;
            assert!((out[i][0] - want).abs() < 2e-4 * scale.abs().max(1e-3), "{i}: {} {want}", out[i][0]);
            assert!(out[i][1].abs() < 1e-6);
        }
    }
}
