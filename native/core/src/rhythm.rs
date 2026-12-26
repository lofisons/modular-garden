//! The kit keeps original samples in the seed.
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const INSTRUMENTS: [&str; 8] =
    ["Bombo", "Caja", "Hat", "Abierto", "Rim", "Palma", "Tom", "Shaker"];
pub const SAMPLE_RATE: f64 = 24000.;
pub const MAX_SAMPLE: f64 = 4.;

fn nothing() -> std::sync::Arc<str> {
    "".into()
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Clip {
    pub name: String,
    #[serde(default = "nothing")]
    pub pcm: std::sync::Arc<str>,
    pub hash: String,
    pub from: f64,
    pub to: f64,
}
#[derive(Copy, Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Strike {
    pub level: f64,
    pub chance: f64,
    pub repeat: i32,
    pub nudge: f64,
    pub every: i64,
    pub pitch: f64,
    pub tail: f64,
}
impl Strike {
    pub fn new(level: f64) -> Self {
        Self { level, chance: 100., repeat: 1, nudge: 0., every: 1, pitch: 0., tail: 100. }
    }
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Row {
    pub name: String,
    pub mute: bool,
    pub solo: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub clip: Option<Clip>,
    pub pitch: f64,
    pub volume: f64,
    pub steps: BTreeMap<i32, Strike>,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Kit {
    pub size: i32,
    pub swing: f64,
    pub rows: Vec<Row>,
}
impl Kit {
    pub fn from_masks(masks: &[u32]) -> Self {
        let row = |(i, name): (usize, &&str)| Row {
            name: name.to_string(),
            mute: false,
            solo: false,
            clip: None,
            pitch: 0.,
            volume: 90.,
            steps: (0..8)
                .filter(|j| masks.get(i).is_some_and(|m| m & (1 << j) != 0))
                .map(|j| (2 * j, Strike::new(if i == 2 { 0.7 } else { 0.92 })))
                .collect(),
        };
        Self { size: 16, swing: 0., rows: INSTRUMENTS.iter().enumerate().map(row).collect() }
    }
}
pub fn euclid(size: i32, pulses: i32, rotation: i32) -> BTreeMap<i32, Strike> {
    (0..size)
        .filter(|i| (i * pulses) % size < pulses)
        .map(|i| ((i + rotation + size) % size, Strike::new(if i % 4 != 0 { 0.66 } else { 0.94 })))
        .collect()
}
/// Old drum loops stored the keyboard pitch and used three voices.
pub fn drum_key(n: i32) -> i32 {
    if n < 8 { n } else { n % 3 }
}
/// Compact integrity checksum of a sample.
pub fn digest(text: &str) -> String {
    let h = text.bytes().fold(2166136261u32, |h, b| (h ^ b as u32).wrapping_mul(16777619));
    format!("{h:08x}")
}
const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
pub fn encode64(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 4 / 3 + 4);
    for c in bytes.chunks(3) {
        let n = (c[0] as u32) << 16
            | (*c.get(1).unwrap_or(&0) as u32) << 8
            | *c.get(2).unwrap_or(&0) as u32;
        for i in 0..4 {
            out.push(if i > c.len() { '=' } else { ALPHABET[(n >> (18 - 6 * i)) as usize & 63] as char })
        }
    }
    out
}
pub fn decode64(encoded: &str) -> Option<Vec<u8>> {
    const VALUES: [u8; 256] = {
        let mut v = [255; 256];
        let mut i = 0;
        while i < 64 {
            v[ALPHABET[i] as usize] = i as u8;
            i += 1
        }
        v
    };
    let body = encoded.trim_end_matches('=').as_bytes();
    if encoded.len() % 4 != 0 || encoded.len() - body.len() > 2 {
        return None;
    }
    let (mut bytes, mut acc, mut bits) = (Vec::with_capacity(body.len() * 3 / 4), 0u32, 0);
    for b in body {
        let v = VALUES[*b as usize];
        if v == 255 {
            return None;
        }
        acc = acc << 6 | v as u32;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            bytes.push((acc >> bits) as u8);
            acc &= (1 << bits) - 1;
        }
    }
    Some(bytes)
}
pub fn pack(samples: &[f32]) -> String {
    let bytes: Vec<u8> = samples
        .iter()
        .flat_map(|s| ((32767. * s.clamp(-1., 1.) as f64 + 0.5).floor() as i16).to_le_bytes())
        .collect();
    encode64(&bytes)
}
pub fn unpack(encoded: &str) -> Option<Vec<f32>> {
    let bytes = decode64(encoded)?;
    Some(bytes.chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]]) as f32 / 32767.).collect())
}
