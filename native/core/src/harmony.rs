use crate::roots::{Arp, Chord, Garden, Mode, Track, round};

pub fn modes_for(id: usize) -> &'static [Mode] {
    use Mode::*;
    if id == 0 { &[Manual, Loop, Follow, Grow, Arp] } else { &[Manual, Loop, Follow, Grow] }
}
pub fn arpeggio(notes: &[i32], step: usize, direction: Arp) -> Option<i32> {
    let n = notes.len();
    if n == 0 {
        return None;
    }
    let period = (2 * n).saturating_sub(2).max(1);
    let i = match direction {
        Arp::Down => n - 1 - step % n,
        Arp::Both => (step % period).min(period - step % period),
        Arp::Up => step % n,
    };
    notes.get(i).copied()
}
/// Nearest note in any octave of the played chord, preserving the generated contour.
pub fn fit(pitch: i32, notes: &[i32]) -> i32 {
    let (mut best, mut distance) = (0, i32::MAX);
    for tone in notes {
        let candidate = tone + 12 * round((pitch - tone) as f64 / 12.) as i32;
        if (pitch - candidate).abs() < distance {
            best = candidate;
            distance = (pitch - candidate).abs()
        }
    }
    best
}
pub fn lead_note(
    track: &Track,
    notes: &[i32],
    step: usize,
    degree: i32,
    generated: Option<i32>,
    direction: Arp,
) -> Option<i32> {
    if notes.is_empty() {
        return None;
    }
    match track.mode {
        Mode::Manual | Mode::Loop => None,
        Mode::Arp => arpeggio(notes, step, direction),
        Mode::Grow => generated.map(|n| fit(n, notes)),
        Mode::Follow => (degree >= 0).then(|| {
            let n = notes[degree as usize % notes.len()];
            n + if degree as usize >= notes.len() && n < 72 { 12 } else { 0 }
        }),
    }
}
/// What a held chord keeps sounding in each track.
pub fn sustained(g: &Garden, chord: &Chord, bass: Option<i32>) -> [Vec<i32>; 5] {
    let mut parts: [Vec<i32>; 5] = Default::default();
    if chord.notes.is_empty() {
        return parts;
    }
    if !g.ensemble || g.tracks[1].mode == Mode::Follow {
        parts[1] = chord.notes.clone()
    }
    if if g.ensemble { g.tracks[2].mode == Mode::Follow } else { bass.is_some() } {
        parts[2] = vec![bass.unwrap_or(36 + chord.root)]
    }
    if g.ensemble && g.tracks[4].mode == Mode::Follow {
        parts[4] = vec![chord.notes[chord.notes.len() - 1] + 12]
    }
    parts
}
