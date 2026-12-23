//! The wheels move what a hand plays, and nothing else.
use garden_core::music::{Patch, Timbre};
use garden_engine::{Rack, Synth, Tape};
use std::sync::Arc;

const RATE: f64 = 48000.;
/// The pitch of a note, by how far its wave has to slide to meet itself.
fn pitch(timbre: Timbre, wheel: f64, by_hand: bool) -> f64 {
    let p = Patch { timbres: Some(vec![timbre; 5]), cutoff: 600., echo: 0., room: 0., ..Patch::default() };
    let mut synth = Synth::new(Arc::new(Tape::new(RATE, 1.)));
    let mut rack = Rack::new(Arc::new(p), 0., false);
    rack.lean(wheel, 0., 0.);
    if by_hand { rack.play(57, 0.9, 0, 0.) } else { rack.audition(0, 57, 0.) }
    rack.out.drain(..).for_each(|c| synth.send(c));
    let wave: Vec<f32> = (0..(RATE * 0.29) as usize).map(|_| synth.next()[0]).skip((RATE * 0.19) as usize).collect();
    let apart = |lag: usize| wave.iter().zip(&wave[lag..]).take(3000).map(|(a, b)| ((a - b) as f64).powi(2)).sum::<f64>();
    // One period first, and then four of them to be exact.
    let one = (178..267).min_by(|a, b| apart(*a).total_cmp(&apart(*b))).unwrap();
    let four = (one * 4 - 8..one * 4 + 8).min_by(|a, b| apart(*a).total_cmp(&apart(*b))).unwrap();
    4. * RATE / four as f64
}
#[test]
fn bends_the_hand_only() {
    for t in [Timbre::Vco, Timbre::Cinta, Timbre::Cristal, Timbre::Madera] {
        for (wheel, by_hand, want) in [(0., true, 220.), (1., true, 246.94), (-1., true, 196.), (1., false, 220.)] {
            let f = pitch(t, wheel, by_hand);
            assert!((f / want - 1.).abs() < 0.008, "{t:?} {wheel} {by_hand}: {f} Hz, not {want}")
        }
    }
}
