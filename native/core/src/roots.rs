//! One clock tick is a sixteenth. Harmony stores realized pitches as well as the root.
use crate::music::NOTES;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Chord {
    pub name: String,
    pub root: i32,
    pub notes: Vec<i32>,
    pub strum: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bass: Option<i32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub velocity: Option<f64>,
}
impl Chord {
    pub fn bass_note(&self) -> i32 {
        self.bass.unwrap_or(36 + self.root)
    }
    pub fn rest() -> Self {
        Self { name: "—".into(), ..Self::default() }
    }
}
#[derive(Copy, Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Hit {
    pub n: i32,
    pub v: f64,
    pub len: f64,
}
#[derive(Copy, Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Mode {
    Manual,
    Loop,
    Follow,
    Grow,
    Arp,
}
impl Mode {
    pub fn name(self) -> &'static str {
        ["Manual", "Loop", "Follow", "Grow", "Arp"][self as usize]
    }
}
#[derive(Copy, Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum Direction {
    #[default]
    #[serde(rename = "→")]
    Forward,
    #[serde(rename = "←")]
    Back,
    #[serde(rename = "↔")]
    Both,
}
#[derive(Copy, Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum Arp {
    #[default]
    #[serde(rename = "↑")]
    Up,
    #[serde(rename = "↓")]
    Down,
    #[serde(rename = "↕")]
    Both,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Track {
    pub mode: Mode,
    pub size: i32,
    #[serde(default)]
    pub swing: f64,
    #[serde(default)]
    pub direction: Direction,
    #[serde(default)]
    pub offset: i32,
    pub division: i32,
    pub pan: f64,
    pub mute: bool,
    pub solo: bool,
    pub cells: BTreeMap<i32, Vec<Hit>>,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Change {
    pub at: f64,
    pub len: f64,
    pub chord: Chord,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Take {
    pub bars: i32,
    pub events: Vec<Change>,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Garden {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub take: Option<Take>,
    #[serde(default)]
    pub use_take: bool,
    #[serde(default)]
    pub ensemble: bool,
    #[serde(default)]
    pub arp: Arp,
    pub chords: Vec<Chord>,
    pub tracks: Vec<Track>,
}
pub const NAMES: [&str; 5] = ["Lead", "Pad", "Bajo", "Drums", "Aire"];

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum Kind {
    Maj,
    Min,
    Dim,
    Aug,
    Sus2,
    Sus4,
    Five,
}
impl Kind {
    pub const ALL: [Kind; 7] =
        [Kind::Maj, Kind::Min, Kind::Dim, Kind::Aug, Kind::Sus2, Kind::Sus4, Kind::Five];
    pub fn name(self) -> &'static str {
        ["Maj", "Min", "Dim", "Aug", "Sus2", "Sus4", "5"][self as usize]
    }
    pub fn intervals(self) -> &'static [i32] {
        match self {
            Kind::Maj => &[0, 4, 7],
            Kind::Min => &[0, 3, 7],
            Kind::Dim => &[0, 3, 6],
            Kind::Aug => &[0, 4, 8],
            Kind::Sus2 => &[0, 2, 7],
            Kind::Sus4 => &[0, 5, 7],
            Kind::Five => &[0, 7],
        }
    }
}
pub const COLORS: [&str; 7] = ["Triada", "6", "7", "maj7", "9", "11", "13"];

impl Default for Garden {
    fn default() -> Self {
        let track = |i: usize| Track {
            mode: match i {
                4 => Mode::Manual,
                0 | 3 => Mode::Grow,
                _ => Mode::Follow,
            },
            size: 8,
            swing: 0.,
            direction: Direction::Forward,
            offset: 0,
            division: 2,
            pan: 0.,
            mute: false,
            solo: false,
            cells: BTreeMap::new(),
        };
        Self {
            take: None,
            use_take: false,
            ensemble: false,
            arp: Arp::Up,
            chords: vec![],
            tracks: (0..5).map(track).collect(),
        }
    }
}
pub fn guide(scale: &[i32], degree: usize) -> (Kind, bool) {
    let interval = |offset: usize| {
        scale[(degree + offset) % 7] + 12 * ((degree + offset) / 7) as i32 - scale[degree]
    };
    let kind = if interval(4) == 6 {
        Kind::Dim
    } else if interval(2) == 3 {
        Kind::Min
    } else {
        Kind::Maj
    };
    (kind, interval(6) == 11)
}
/// JavaScript rounds a half up, also below zero.
pub fn round(x: f64) -> f64 {
    (x + 0.5).floor()
}
#[allow(clippy::too_many_arguments)]
pub fn build(
    root: i32,
    kind: Kind,
    color: &str,
    prev: &[i32],
    movement: f64,
    spread: usize,
    strum: f64,
    maj7: bool,
) -> Chord {
    let base = 48 + root;
    let mut intervals = kind.intervals().to_vec();
    if color == "6" {
        intervals.push(9)
    } else if color != "Triada" {
        intervals.push(if maj7 || color == "maj7" { 11 } else { 10 });
        if ["9", "11", "13"].contains(&color) {
            intervals.push(14)
        }
        if ["11", "13"].contains(&color) {
            intervals.push(17)
        }
        if color == "13" {
            intervals.push(21)
        }
    }
    let suffix = match kind {
        Kind::Maj => "".into(),
        Kind::Min => "m".into(),
        Kind::Dim if color != "Triada" && color != "6" => "ø".into(),
        _ => kind.name().to_lowercase(),
    };
    let tail = if color == "Triada" {
        "".into()
    } else if maj7 && color != "6" && color != "maj7" {
        format!("maj{color}")
    } else {
        color.to_owned()
    };
    let name = format!("{}{suffix}{tail}", NOTES[root as usize]);
    let mut notes: Vec<i32> = intervals.iter().map(|n| base + n).collect();
    // Search inversions in a two-octave window, balancing register and common tones.
    if !prev.is_empty() && movement != 0. {
        let mut best = f64::INFINITY;
        let mut sorted = prev.to_vec();
        sorted.sort();
        let n = intervals.len();
        for k in 0..n {
            for shift in [-12, 0, 12] {
                let mut candidate: Vec<i32> = (0..n)
                    .map(|i| base + intervals[(i + k) % n] + shift + if i + k >= n { 12 } else { 0 })
                    .collect();
                candidate.sort();
                if candidate[0] < 40
                    || candidate[n - 1] > 88
                    || candidate.windows(2).any(|w| w[0] == w[1])
                {
                    continue;
                }
                let cost = candidate.iter().enumerate().fold(0., |sum, (i, &note)| {
                    let near = round((i * (sorted.len() - 1)) as f64 / (n - 1) as f64) as usize;
                    sum + (note - sorted[near]).abs() as f64 * movement
                        + (note - base - intervals[i]).abs() as f64 * (100. - movement)
                });
                if cost < best {
                    best = cost;
                    notes = candidate;
                }
            }
        }
    }
    for k in 0..spread.min(notes.len() - 1) {
        let i = notes.len() - 1 - k;
        if !notes.contains(&(notes[i] + 12)) && notes[i] <= 83 {
            notes[i] += 12
        }
    }
    notes.sort();
    Chord { root, name, notes, strum, bass: None, velocity: None }
}
impl Garden {
    pub fn open(&self, id: usize) -> bool {
        let t = &self.tracks[id];
        !(t.mute || !t.solo && self.tracks.iter().any(|t| t.solo))
    }
    pub fn chord_at(&self, tick: i64) -> Option<Chord> {
        if let (true, Some(take)) = (self.use_take, &self.take) {
            let pos = (tick % (16 * take.bars as i64)) as f64;
            let event = take.events.iter().rfind(|e| e.at <= pos);
            return Some(match event {
                Some(e) if pos < e.at + e.len => e.chord.clone(),
                _ => Chord::rest(),
            });
        }
        if self.chords.is_empty() {
            return None;
        }
        Some(self.chords[(tick / 16) as usize % self.chords.len()].clone())
    }
    /// Adds a chord to the progression.
    pub fn capture(&mut self, chord: Chord) {
        if self.chords.len() >= 16 {
            return;
        }
        if !self.ensemble && self.chords.is_empty() && self.tracks[0].mode == Mode::Grow {
            self.tracks[0].mode = Mode::Follow
        }
        self.use_take = false;
        self.chords.push(chord);
    }
}
