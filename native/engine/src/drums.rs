//! Drums are made here, including the noise. A recording replaces one voice.
use crate::dsp::{Biquad, Shape};
use garden_core::rhythm::SAMPLE_RATE;
use std::sync::Arc;

#[derive(Clone)]
pub struct Sample {
    pub pcm: Arc<[f32]>,
    pub from: f64,
}
#[derive(Clone)]
pub struct Strike {
    pub index: usize,
    pub v: f64,
    pub tune: f64,
    pub decay: f64,
    pub tail: f64,
    pub sample: Option<Sample>,
}
pub fn noise(rate: f64) -> Vec<f32> {
    let mut seed = 43u32;
    (0..rate as usize)
        .map(|_| {
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            (seed as f64 / 2147483648. - 1.) as f32
        })
        .collect()
}
#[derive(Clone)]
enum Body {
    Sine { from: f64, to: f64, bend: f64, phase: f64 },
    /// `at` is negative until the first sample, and lands between two of them.
    Hiss { filter: Biquad, at: f64, ratio: f64 },
    Clip { sample: Sample, ratio: f64, decay: f64, vol: f64 },
}
#[derive(Clone)]
pub struct Part {
    body: Body,
    t: f64,
    len: f64,
    vol: f64,
    attack: f64,
}
impl Part {
    /// None once it is over.
    pub fn next(&mut self, noise: &[f32], dt: f64) -> Option<f32> {
        let t = self.t;
        self.t += dt;
        if t >= self.len {
            return None;
        }
        if t < 0. {
            return Some(0.);
        }
        let amp = if t < self.attack {
            self.vol * t / self.attack
        } else {
            self.vol * (0.00006 / self.vol).powf((t - self.attack) / (self.len - self.attack))
        };
        Some(match &mut self.body {
            Body::Sine { from, to, bend, phase } => {
                let f = if t < *bend { *from * (*to / *from).powf(t / *bend) } else { *to };
                let y = (std::f64::consts::TAU * *phase).sin();
                *phase = (*phase + f * dt).fract();
                (y * amp) as f32
            }
            Body::Hiss { filter, at, ratio } => {
                if *at < 0. {
                    *at = t / dt * *ratio
                }
                let i = *at as usize;
                let (a, b) = (noise[i % noise.len()], noise[(i + 1) % noise.len()]);
                let x = a + (b - a) * at.fract() as f32;
                *at = (*at + *ratio) % noise.len() as f64;
                filter.run(x) * amp as f32
            }
            Body::Clip { sample, ratio, decay, vol } => {
                let at = (sample.from + t * *ratio) * SAMPLE_RATE;
                let read = |i: usize| sample.pcm.get(i).copied().unwrap_or(0.);
                let i = at as usize;
                let x = read(i) + (read(i + 1) - read(i)) * at.fract() as f32;
                let mut g = *vol * (t / 0.001).min(1.);
                if *decay < 1. && t > self.len * *decay * 0.6 {
                    g *= (-(t - self.len * *decay * 0.6) / (self.len * *decay * 0.18)).exp()
                }
                if t > self.len - 0.006 {
                    g *= (self.len - t) / 0.006
                }
                x * g as f32
            }
        })
    }
}
pub fn strike(s: &Strike, wait: f64, rate: f64, out: &mut Vec<Part>) {
    let id = s.index % 8;
    let ratio = 2f64.powf(s.tune / 12.);
    let tail = s.tail;
    let level = [0.54, 0.22, 0.082, 0.068, 0.16, 0.17, 0.26, 0.096][id] * s.v;
    if let Some(sample) = &s.sample {
        let body = Body::Clip { sample: sample.clone(), ratio, decay: s.decay, vol: 0.55 * s.v };
        out.push(Part { body, t: -wait, len: tail, vol: 1., attack: 0.001 });
        return;
    }
    let mut sine = |from: f64, to: f64, len: f64, vol: f64| {
        let bend = (len * 0.7).min(0.097);
        let body = Body::Sine { from: from * ratio, to: to * ratio, bend, phase: 0. };
        out.push(Part { body, t: -wait, len, vol: vol.max(0.0001), attack: 0.0015 })
    };
    match id {
        0 => sine(143., 45., tail, level),
        1 => sine(224., 172., tail * 0.65, level * 0.47),
        4 => {
            sine(710., 544., tail, level);
            sine(1510., 1380., tail * 0.6, level * 0.62)
        }
        6 => sine(178., 104., tail, level),
        _ => (),
    }
    let mut hiss = |late: f64, shape: Shape, freq: f64, q: f32, len: f64| {
        let filter = Biquad::new(shape, (freq * ratio).min(17000.) as f32, q, rate as f32);
        let attack = if id == 7 { 0.008 } else { 0.001 };
        let body = Body::Hiss { filter, at: -1., ratio };
        out.push(Part { body, t: -wait - late, len, vol: level.max(0.0001), attack })
    };
    match id {
        1 => hiss(0., Shape::Band, 1800., 0.7, tail),
        2 | 3 => hiss(0., Shape::High, 7200., 0.75, tail),
        5 => {
            for late in [0., 0.013, 0.023] {
                hiss(late, Shape::Band, 1320., 0.86, if late == 0.023 { tail } else { 0.032 })
            }
        }
        7 => hiss(0., Shape::Band, 5500., 1.3, tail),
        _ => (),
    }
}
