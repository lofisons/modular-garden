// SPDX-License-Identifier: GPL-3.0-only
//! Chords recorded as they are played. The clock is the sound's own.
use garden_core::roots::{Change, Chord, Take};

pub const MAX_BARS: i32 = 32;
const MAX_EVENTS: usize = 1024;

/// An overdub replaces only the part played over, and keeps both ends of a long note.
fn overlay(events: Vec<Change>, next: Change) -> Vec<Change> {
    let (left, right) = (next.at, next.at + next.len);
    let mut out = vec![];
    for e in events {
        let end = e.at + e.len;
        if end <= left || e.at >= right {
            out.push(e);
            continue;
        }
        if e.at < left {
            out.push(Change { len: left - e.at, ..e.clone() })
        }
        if end > right {
            out.push(Change { at: right, len: end - right, ..e })
        }
    }
    out.push(next);
    out.sort_by(|a, b| a.at.total_cmp(&b.at));
    out
}
pub fn snap(take: Take, grid: f64) -> Take {
    if grid == 0. {
        return take;
    }
    let near = |n: f64| (n / grid + 0.5).floor() * grid;
    let mut events: Vec<Change> = vec![];
    for e in take.events {
        let at = near(e.at).min(16. * take.bars as f64 - grid);
        let len = (near(e.at + e.len) - at).max(grid);
        match events.last_mut() {
            Some(p) if p.at == at => {
                events.pop();
            }
            Some(p) => p.len = p.len.min(at - p.at),
            None => (),
        }
        events.push(Change { at, len, ..e })
    }
    Take { bars: take.bars, events }
}
pub struct Recorder {
    bpm: f64,
    layer: Option<Take>,
    phase: f64,
    clock: f64,
    open: Option<(f64, Chord)>,
    started: Option<f64>,
    events: Vec<Change>,
}
impl Recorder {
    pub fn new(bpm: f64, layer: Option<Take>, phase: f64, clock: f64) -> Self {
        Self { bpm, layer, phase, clock, open: None, started: None, events: vec![] }
    }
    pub fn limit(&self) -> f64 {
        self.layer.as_ref().map_or(MAX_BARS, |l| l.bars) as f64 * 16.
    }
    pub fn ready(&self) -> bool {
        self.started.is_none()
    }
    pub fn position(&self, now: f64) -> f64 {
        self.started.map_or(0., |s| ((now - s) * self.bpm / 15.).max(0.))
    }
    pub fn full(&self, now: f64) -> bool {
        self.position(now) >= self.limit() || self.events.len() >= MAX_EVENTS
    }
    pub fn play(&mut self, now: f64, chord: Option<Chord>) {
        let chord = chord.filter(|c| !c.notes.is_empty());
        if self.started.is_none() {
            if chord.is_none() {
                return;
            }
            self.started = Some(now)
        }
        let at = self.position(now).min(self.limit());
        if let Some((from, chord)) = self.open.take()
            && at - from >= 0.012
        {
            self.events.push(Change { at: from, len: at - from, chord })
        }
        if !self.full(now) {
            self.open = chord.map(|c| (at, c))
        }
    }
    pub fn finish(mut self, now: f64, grid: f64) -> Option<Take> {
        self.play(now, None);
        if self.events.is_empty() {
            return None;
        }
        // A small grace on Stop avoids a whole empty bar from a late click.
        let played = (self.position(now).min(self.limit()) - 0.3) / 16.;
        let bars = self.layer.as_ref().map_or((played.ceil() as i32).max(1), |l| l.bars);
        let size = bars as f64 * 16.;
        let shift = (self.started? - self.clock) * self.bpm / 15. + self.phase;
        let mut raw = vec![];
        for e in self.events {
            let at = if self.layer.is_some() { (e.at + shift).rem_euclid(size) } else { e.at };
            if at >= size {
                continue;
            }
            let len = e.len.min(size - at);
            if self.layer.is_some() && len < e.len {
                raw.push(Change { at: 0., len: e.len - len, chord: e.chord.clone() })
            }
            raw.push(Change { at, len, chord: e.chord })
        }
        raw.sort_by(|a, b| a.at.total_cmp(&b.at));
        let take = snap(Take { bars, events: raw }, grid);
        let take = match self.layer {
            None => take,
            Some(l) => Take { bars, events: take.events.into_iter().fold(l.events, overlay) },
        };
        (take.events.len() <= MAX_EVENTS).then_some(take)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn chord(n: i32) -> Chord {
        Chord { name: "x".into(), root: 0, notes: vec![n], ..Chord::rest() }
    }
    #[test]
    fn records_and_overdubs() {
        // 60 BPM: a sixteenth is a quarter of a second.
        let mut r = Recorder::new(60., None, 0., 0.);
        r.play(5., Some(chord(60)));
        r.play(7., Some(chord(64)));
        let take = r.finish(9.02, 0.).unwrap();
        assert_eq!((take.bars, take.events.len()), (1, 2));
        assert_eq!((take.events[1].at, take.events[1].len.round()), (8., 8.));
        let mut r = Recorder::new(60., Some(take), 0., 100.);
        r.play(101., Some(chord(70)));
        let take = r.finish(102., 1.).unwrap();
        let shape: Vec<_> = take.events.iter().map(|e| (e.at, e.len.round(), e.chord.notes[0])).collect();
        assert_eq!(shape, [(0., 4., 60), (4., 4., 70), (8., 8., 64)]);
        assert!(Recorder::new(60., None, 0., 0.).finish(9., 0.).is_none());
    }
}
