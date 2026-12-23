use crate::{music::Patch, rhythm::Clip, score::Voice};

pub const MAX_POLYPHONY: usize = 256;
const TAILS: [f64; 8] = [0.29, 0.2, 0.076, 0.39, 0.095, 0.23, 0.48, 0.14];
pub fn drum_time(index: usize, tune: f64, decay: f64, clip: Option<&Clip>) -> f64 {
    match clip {
        Some(c) => ((c.to - c.from) / 2f64.powf(tune / 12.)).max(0.004),
        None => TAILS[index % 8] * decay,
    }
}
pub fn release_time(p: &Patch, id: usize) -> f64 {
    let r = if id == 4 { 0.96 } else { p.env.release };
    0.05 + r * r * 2.3
}
/// Count the release tails as well as the held notes, so a render and a live
/// jam leave out the same voices.
#[derive(Default)]
pub struct Budget {
    ends: Vec<f64>,
}
impl Budget {
    pub fn begin(&mut self, at: f64) {
        self.ends.retain(|&end| end > at)
    }
    pub fn reserve(&mut self, p: &Patch, e: &Voice, at: f64) -> bool {
        if e.v == 0. {
            return true;
        }
        if self.ends.len() >= MAX_POLYPHONY {
            return false;
        }
        let seconds = 15. / p.bpm;
        let duration = if e.id == 3 {
            let clip = p.kit.as_ref().and_then(|k| k.rows.get(e.n as usize)?.clip.as_ref());
            drum_time(e.n as usize, e.tune.unwrap_or(0.), e.decay.unwrap_or(1.), clip)
        } else {
            (e.len * seconds).max(0.003) + 1.5 * release_time(p, e.id)
        };
        self.ends.push(at + e.at * seconds + duration);
        true
    }
}
