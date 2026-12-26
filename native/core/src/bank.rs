//! The factory sounds: played notes, drum kits and loops, in one file of
//! compressed audio (IMA ADPCM, four bits a sample). The web reads the same
//! two files in src/bank.ts.
use crate::{
    decks::Disc,
    rhythm::{Clip, INSTRUMENTS, digest, encode64},
};
use serde::Deserialize;
use std::sync::{Arc, LazyLock};

pub static BYTES: &[u8] = include_bytes!("../../../src/bank/sounds.bin");

#[derive(Clone, Debug, Deserialize)]
pub struct Zone {
    pub root: i32,
    pub at: usize,
    pub n: usize,
    pub gain: f64,
    /// Where the held part begins. Without it, the sound dies by itself.
    #[serde(default, rename = "loop")]
    pub turn: Option<usize>,
}
#[derive(Clone, Debug, Deserialize)]
pub struct Sound {
    pub name: String,
    pub zones: Vec<Zone>,
}
#[derive(Clone, Debug, Deserialize)]
pub struct Cut {
    pub at: usize,
    pub n: usize,
}
#[derive(Clone, Debug, Deserialize)]
pub struct Set {
    pub name: String,
    pub rows: Vec<Cut>,
}
#[derive(Clone, Debug, Deserialize)]
pub struct Loop {
    pub name: String,
    pub bpm: f64,
    pub beats: u32,
    pub at: usize,
    pub n: usize,
    #[serde(default)]
    pub key: Option<String>,
}
#[derive(Deserialize)]
pub struct Bank {
    pub rate: u32,
    pub sounds: Vec<Sound>,
    pub kits: Vec<Set>,
    pub loops: Vec<Loop>,
}
pub static BANK: LazyLock<Bank> =
    LazyLock::new(|| serde_json::from_str(include_str!("../../../src/bank/index.json")).expect("the bank"));

const STEPS: [i32; 89] = [
    7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107,
    118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
    1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894,
    6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794,
    32767,
];
const CLIMB: [i32; 8] = [-1, -1, -1, -1, 2, 4, 6, 8];
/// Two samples a byte, the low half first. Every stream starts from silence.
pub fn squeeze(x: &[f32]) -> Vec<u8> {
    let mut out = vec![0u8; x.len().div_ceil(2)];
    let (mut guess, mut at) = (0i32, 0i32);
    for (i, x) in x.iter().enumerate() {
        let step = STEPS[at as usize];
        // Halves go up, as in the browser.
        let mut d = (x.clamp(-1., 1.) as f64 * 32767. + 0.5).floor() as i32 - guess;
        let (mut code, mut go) = (0, step >> 3);
        if d < 0 {
            code = 8;
            d = -d
        }
        for (bit, part) in [(4, step), (2, step >> 1), (1, step >> 2)] {
            if d >= part {
                code |= bit;
                d -= part;
                go += part
            }
        }
        guess = (if code & 8 != 0 { guess - go } else { guess + go }).clamp(-32768, 32767);
        at = (at + CLIMB[(code & 7) as usize]).clamp(0, 88);
        out[i / 2] |= (code as u8) << (4 * (i & 1));
    }
    out
}
/// `n` samples, or as many as there are.
pub fn unsqueeze(bytes: &[u8], n: usize) -> Vec<i16> {
    let (mut guess, mut at) = (0i32, 0i32);
    (0..n.min(bytes.len() * 2))
        .map(|i| {
            let code = (bytes[i / 2] >> (4 * (i & 1))) as i32 & 15;
            let step = STEPS[at as usize];
            let mut go = step >> 3;
            for (bit, part) in [(4, step), (2, step >> 1), (1, step >> 2)] {
                if code & bit != 0 {
                    go += part
                }
            }
            guess = (if code & 8 != 0 { guess - go } else { guess + go }).clamp(-32768, 32767);
            at = (at + CLIMB[(code & 7) as usize]).clamp(0, 88);
            guess as i16
        })
        .collect()
}
pub fn floats(raw: Vec<i16>) -> Vec<f32> {
    raw.into_iter().map(|x| x as f32 / 32767.).collect()
}
pub fn zones(name: &str) -> &'static [Zone] {
    BANK.sounds.iter().find(|s| s.name == name).map_or(&[], |s| &s.zones)
}
/// The eight sounds of a kit, as samples that travel inside the garden.
pub fn kit(name: &str) -> Option<Vec<Clip>> {
    let set = BANK.kits.iter().find(|k| k.name == name)?;
    let clip = |(i, row): (usize, &Cut)| {
        let raw = unsqueeze(&BYTES[row.at..], row.n);
        // As pack() writes them: from -32767 to 32767.
        let bytes: Vec<u8> = raw.iter().flat_map(|x| x.max(&-32767).to_le_bytes()).collect();
        let pcm = encode64(&bytes);
        Clip {
            name: format!("{} · {}", set.name, INSTRUMENTS[i]),
            hash: digest(&pcm),
            pcm: pcm.into(),
            from: 0.,
            to: row.n as f64 / BANK.rate as f64,
        }
    };
    Some(set.rows.iter().enumerate().map(clip).collect())
}
/// One of the loops that come with the instrument, ready for a turntable.
pub fn disc(name: &str) -> Option<Disc> {
    let l = BANK.loops.iter().find(|l| l.name == name)?;
    let pcm: Arc<str> = encode64(&BYTES[l.at..l.at + 2 * l.n.div_ceil(2)]).into();
    Some(Disc {
        name: l.name.clone(),
        hash: digest(&pcm),
        pcm,
        rate: BANK.rate,
        n: l.n,
        from: 0.,
        to: l.n as f64 / BANK.rate as f64,
        beats: l.beats,
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::music::Timbre;
    #[test]
    fn whole() {
        assert_eq!(BANK.sounds.len(), Timbre::ALL.iter().filter(|t| t.recorded()).count());
        for t in Timbre::ALL.iter().filter(|t| t.recorded()) {
            let z = zones(t.name());
            assert_eq!(z.len(), 3, "{}", t.name());
            assert!(z.iter().all(|z| z.at + z.n.div_ceil(2) <= BYTES.len() && z.turn.is_none_or(|t| t < z.n)))
        }
        for k in &BANK.kits {
            assert_eq!(kit(&k.name).unwrap().len(), 8)
        }
    }
}
