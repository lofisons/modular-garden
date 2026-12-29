//! Two turntables. A disc is any audio with the part of it that turns and the
//! beats that part lasts. In time with the garden, its place depends only on
//! the step that is playing. src/decks.ts is the same plan.
use crate::{
    bank::{floats, squeeze, unsqueeze},
    rhythm::{Clip, MAX_SAMPLE, SAMPLE_RATE, decode64, digest, encode64, pack},
};
use serde::{Deserialize, Serialize};
use std::{f64::consts::PI, sync::Arc};

pub const MAX_DISC: f64 = 90.;
pub const DISC_RATE: u32 = 32000;
pub const NAMES: [&str; 2] = ["A", "B"];

fn nothing() -> Arc<str> {
    "".into()
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Disc {
    pub name: String,
    pub hash: String,
    /// Both sides, one after the other, squeezed (bank.rs), in base64.
    #[serde(default = "nothing")]
    pub pcm: Arc<str>,
    pub rate: u32,
    /// Samples of each side.
    pub n: usize,
    /// In seconds.
    pub from: f64,
    pub to: f64,
    pub beats: u32,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Side {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub clip: Option<Disc>,
    pub on: bool,
    pub level: f64,
    /// In time with the garden. Without it, `speed` is its own, in percent.
    pub sync: bool,
    pub speed: f64,
    /// Below zero it loses the highs, above it the lows.
    pub tone: f64,
    pub echo: f64,
}
impl Default for Side {
    fn default() -> Self {
        Self { clip: None, on: false, level: 80., sync: true, speed: 100., tone: 0., echo: 0. }
    }
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mix {
    Decks,
    Pads,
    Garden,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Decks {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mix: Option<Mix>,
    /// From -100, all A, to 100, all B.
    pub cross: f64,
    pub sides: [Side; 2],
}
impl Default for Decks {
    fn default() -> Self {
        Self { mix: None, cross: 0., sides: Default::default() }
    }
}
impl Disc {
    /// The tempo it was played at.
    pub fn bpm(&self) -> f64 {
        self.beats as f64 * 60. / (self.to - self.from)
    }
    /// Where a disc in time is when a step begins, in seconds.
    pub fn place(&self, tick: i64) -> f64 {
        let turn = self.beats as i64 * 4;
        self.from + tick.rem_euclid(turn) as f64 / turn as f64 * (self.to - self.from)
    }
    pub fn same(&self, o: &Self) -> bool {
        self.hash == o.hash && self.from == o.from && self.to == o.to
    }
}
impl Side {
    pub fn pace(&self, bpm: f64) -> f64 {
        match &self.clip {
            Some(d) if self.sync => (bpm / d.bpm()).clamp(0.1, 8.),
            _ => self.speed / 100.,
        }
    }
    /// The two filters of a side, in hertz: what is lost above and below.
    pub fn filters(&self) -> (f64, f64) {
        let share = |x: f64| x.max(0.) / 100.;
        (18000. * (180f64 / 18000.).powf(share(-self.tone)), 20. * (5000f64 / 20.).powf(share(self.tone)))
    }
}
impl Decks {
    /// How loud each side is under the crossfader and its own fader.
    pub fn gains(&self) -> [f64; 2] {
        let lean = (self.cross / 100. + 1.) * PI / 4.;
        [lean.cos() * self.sides[0].level, lean.sin() * self.sides[1].level].map(|x| x * 0.55 / 100.)
    }
}

/// Audio as the editor handles it: two sides of the same length.
#[derive(Clone)]
pub struct Sound {
    pub rate: u32,
    pub sides: [Vec<f32>; 2],
}
pub fn listen(d: &Disc) -> Option<Sound> {
    let bytes = decode64(&d.pcm)?;
    let each = d.n.div_ceil(2);
    if bytes.len() != 2 * each {
        return None;
    }
    let side = |ch: usize| floats(unsqueeze(&bytes[ch * each..], d.n));
    Some(Sound { rate: d.rate, sides: [side(0), side(1)] })
}
/// A sound on a disc, whole, for this many beats.
pub fn press(s: &Sound, name: &str, beats: u32) -> Disc {
    let bytes: Vec<u8> = s.sides.iter().flat_map(|x| squeeze(x)).collect();
    let pcm: Arc<str> = encode64(&bytes).into();
    let n = s.sides[0].len();
    Disc {
        name: name.chars().take(80).collect(),
        hash: digest(&pcm),
        pcm,
        rate: s.rate,
        n,
        from: 0.,
        to: n as f64 / s.rate as f64,
        beats,
    }
}
/// A new recording: its beats are what its name says, what closes in a number
/// of bars, or the pulse that is heard in it.
pub fn cut(s: &Sound, name: &str, near: f64) -> Disc {
    let mut d = press(s, name, 4);
    let seconds = d.to;
    let bpm = said(name).or_else(|| (seconds > 34.).then(|| pulse(s))).filter(|b| (40. ..=220.).contains(b));
    if let Some(bpm) = bpm {
        let beats = ((seconds * bpm / 60.).round() as u32).max(1);
        d.beats = if beats >= 8 && seconds > 34. { beats - beats % 4 } else { beats }.min(512);
        d.to = seconds.min(d.beats as f64 * 60. / bpm)
    } else {
        let off = |b: &u32| (*b as f64 * 60. / seconds / near).log2().abs();
        d.beats = [1, 2, 4, 8, 16, 32, 64].into_iter().min_by(|a, b| off(a).total_cmp(&off(b))).unwrap_or(4)
    }
    d
}
/// "drums 90bpm", "drums 90 BPM".
fn said(name: &str) -> Option<f64> {
    let low = name.to_ascii_lowercase();
    let before = low[..low.find("bpm")?].trim_end();
    let digits = before.len() - before.trim_end_matches(|c: char| c.is_ascii_digit()).len();
    (2..=3).contains(&digits).then(|| before[before.len() - digits..].parse().ok())?
}
/// The pulse of a recording, from how its loudness rises.
pub fn pulse(s: &Sound) -> f64 {
    let hop = (s.rate as f64 / 100.).round() as usize;
    let mut before = 0.;
    let rise: Vec<f64> = s.sides[0]
        .chunks_exact(hop)
        .enumerate()
        .map(|(i, c)| {
            let loud = (1e-5 + c.iter().map(|x| (*x as f64).powi(2)).sum::<f64>() / hop as f64).ln();
            let up = if i > 0 { (loud - before).max(0.) } else { 0. };
            before = loud;
            up
        })
        .collect();
    let (mut best, mut most) = (90., -1.);
    for half in 130..=320 {
        let bpm = half as f64 / 2.;
        // The beat, and the two that follow it.
        let sum: f64 = [(1., 1.), (2., 0.6), (4., 0.5)]
            .iter()
            .map(|(times, weight)| {
                let lag = times * 6000. / bpm;
                let (whole, part) = (lag as usize, lag.fract());
                let s: f64 = (whole + 1..rise.len())
                    .map(|i| rise[i] * (rise[i - whole] * (1. - part) + rise[i - whole - 1] * part))
                    .sum();
                weight * s / rise.len().saturating_sub(whole).max(1) as f64
            })
            .sum();
        let sum = sum * (-0.5 * ((bpm / 100f64).log2() / 0.7).powi(2)).exp();
        if sum > most {
            (best, most) = (bpm, sum)
        }
    }
    best
}

/// The editor. Each tool takes a disc and gives another.
#[derive(Copy, Clone, Debug, PartialEq)]
pub enum Tool {
    Trim,
    Loud,
    Reverse,
    Soft,
}
fn fade(x: &mut f32, i: usize, k: usize) {
    *x = (*x as f64 * (i as f64 / k as f64)) as f32
}
fn within(d: &Disc) -> (usize, usize) {
    let at = |t: f64| ((t * d.rate as f64).round().max(0.) as usize).min(d.n);
    (at(d.from), at(d.to))
}
pub fn work(d: &Disc, tool: Tool) -> Option<Disc> {
    let mut s = listen(d)?;
    let (a, b) = within(d);
    match tool {
        Tool::Trim => {
            let sides = s.sides.each_ref().map(|x| x[a..b].to_vec());
            return Some(press(&Sound { rate: d.rate, sides }, &d.name, d.beats));
        }
        Tool::Loud => {
            let peak = s.sides.iter().flat_map(|x| &x[a..b]).fold(0f32, |m, x| m.max(x.abs()));
            if peak < 1e-4 {
                return Some(d.clone());
            }
            for x in s.sides.iter_mut().flatten() {
                *x = (*x as f64 * 0.94 / peak as f64).clamp(-1., 1.) as f32
            }
        }
        Tool::Reverse => s.sides.iter_mut().for_each(|x| x[a..b].reverse()),
        Tool::Soft => {
            // Ten milliseconds in and out, so the turn does not click.
            let k = (d.rate as usize / 100).min((b - a) / 2);
            for x in &mut s.sides {
                for i in 0..k {
                    fade(&mut x[a + i], i, k);
                    fade(&mut x[b - 1 - i], i, k)
                }
            }
        }
    }
    Some(Disc { from: d.from, to: d.to, ..press(&s, &d.name, d.beats) })
}
fn sampled(s: &Sound, a: usize, b: usize, name: &str) -> Clip {
    let n = (((b - a) as f64 * SAMPLE_RATE / s.rate as f64) as usize).min((SAMPLE_RATE * MAX_SAMPLE) as usize);
    let mut out: Vec<f32> = (0..n)
        .map(|i| {
            let at = a as f64 + i as f64 * s.rate as f64 / SAMPLE_RATE;
            let (j, f) = (at as usize, at.fract());
            let read = |x: &Vec<f32>, j: usize| x.get(j).copied().unwrap_or(0.) as f64;
            s.sides.iter().fold(0f32, |y, x| (y as f64 + (read(x, j) * (1. - f) + read(x, j + 1) * f) / 2.) as f32)
        })
        .collect();
    // A cut that falls inside a sound ends in a blink instead of a click.
    let k = 48.min(n / 4);
    for i in 0..k {
        fade(&mut out[n - 1 - i], i, k)
    }
    let pcm = pack(&out);
    Clip {
        name: name.chars().take(80).collect(),
        hash: digest(&pcm),
        pcm: pcm.into(),
        from: 0.,
        to: n as f64 / SAMPLE_RATE,
    }
}
/// The marked part, for one pad.
pub fn to_pad(d: &Disc) -> Option<Clip> {
    let (a, b) = within(d);
    Some(sampled(&listen(d)?, a, b, &d.name))
}
/// The marked part in equal pieces, one for each pad.
pub fn to_pads(d: &Disc, pieces: usize) -> Option<Vec<Clip>> {
    let s = listen(d)?;
    let (a, b) = within(d);
    let at = |i: usize| a + ((b - a) as f64 * i as f64 / pieces as f64).round() as usize;
    Some((0..pieces).map(|i| sampled(&s, at(i), at(i + 1), &format!("{} {}", d.name, i + 1))).collect())
}
#[cfg(test)]
mod tests {
    use super::*;
    fn tone(seconds: usize) -> Sound {
        let side = |f: f32| {
            (0..seconds * 32000).map(|i| 0.5 * (std::f32::consts::TAU * f * i as f32 / 32000.).sin()).collect()
        };
        Sound { rate: 32000, sides: [side(220.), side(330.)] }
    }
    #[test]
    fn beats() {
        assert_eq!(cut(&tone(4), "", 120.).beats, 8);
        assert_eq!(cut(&tone(4), "drums 90bpm", 120.).beats, 6);
        assert_eq!(cut(&tone(4), "Año 90 BPM ñ", 120.).beats, 6);
        let mut x = vec![0f32; 8000 * 40];
        for k in 0..64 {
            for i in 0..300 {
                x[(k as f64 * 0.625 * 8000.) as usize + i] = (i as f32).sin() * (-(i as f32) / 80.).exp()
            }
        }
        let bpm = pulse(&Sound { rate: 8000, sides: [x.clone(), x] });
        assert!((bpm - 96.).abs() < 1.5, "{bpm}")
    }
    #[test]
    fn tools() {
        let mut s = tone(2);
        s.sides[0][..32000].fill(0.);
        let d = press(&s, "prueba", 4);
        let t = work(&Disc { from: 1., beats: 2, ..d.clone() }, Tool::Trim).unwrap();
        assert_eq!((t.n, t.to), (32000, 1.));
        let peak = |x: &[f32]| x.iter().fold(0f32, |m, x| m.max(x.abs()));
        assert!(peak(&listen(&work(&d, Tool::Reverse).unwrap()).unwrap().sides[0][33000..]) < 0.02);
        assert!(peak(&listen(&work(&d, Tool::Loud).unwrap()).unwrap().sides[0]) > 0.9);
        assert!(listen(&work(&d, Tool::Soft).unwrap()).unwrap().sides[1][d.n - 1].abs() < 0.03);
        let pads = to_pads(&d, 8).unwrap();
        assert!(pads.len() == 8 && (pads[0].to - 0.25).abs() < 1e-3);
        assert_eq!(to_pad(&d).unwrap().to, 2.)
    }
}
