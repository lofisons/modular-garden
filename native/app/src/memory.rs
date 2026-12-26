// SPDX-License-Identifier: GPL-3.0-only
//! What has just been played, to keep it as sound or as notes. Bars are cut
//! where they really were, tempo changes included.
use garden_core::{
    music::{Print, Printed},
};
use garden_engine::{Played, Tape};
use std::sync::Arc;

pub const MAX_PRINT: usize = 16000;
const NEAR: f64 = 1e-6;

#[derive(Clone, Debug)]
pub struct Cut {
    pub bars: i32,
    pub from: f64,
    pub to: f64,
    edges: Vec<f64>,
}
impl Cut {
    fn step(&self, time: f64) -> f64 {
        let e = &self.edges;
        if time <= self.from {
            return 0.;
        }
        if time >= self.to {
            return e.len() as f64 - 1.;
        }
        let lo = e.partition_point(|x| *x <= time) - 1;
        let step = lo as f64 + (time - e[lo]) / (e[lo + 1] - e[lo]);
        if (step - step.round()).abs() < NEAR { step.round() } else { step }
    }
}
#[derive(Default)]
struct BarClock {
    bars: Vec<Vec<f64>>,
    open: Vec<f64>,
}
impl BarClock {
    fn pulse(&mut self, index: i64, at: f64, duration: f64) {
        let slot = (index % 16) as usize;
        if slot == 0 {
            self.open = vec![at]
        }
        // A scene can interrupt a bar. Never join two parts across a gap.
        if self.open.len() != slot + 1 || (self.open[slot] - at).abs() > NEAR {
            self.open.clear();
            return;
        }
        self.open.push(at + duration);
        if slot == 15 {
            self.bars.push(std::mem::take(&mut self.open));
            if self.bars.len() > 34 {
                self.bars.remove(0);
            }
        }
    }
    fn cut(&self, count: i32, now: f64, oldest: f64) -> Option<Cut> {
        let mut back: Vec<&Vec<f64>> = vec![];
        for bar in self.bars.iter().rev() {
            if back.len() >= count.min(32) as usize || bar[0] < oldest - NEAR {
                break;
            }
            if bar[16] > now + NEAR {
                continue;
            }
            if back.last().is_some_and(|next| (next[0] - bar[16]).abs() > NEAR) {
                break;
            }
            back.push(bar)
        }
        let to = back.first()?[16];
        let mut edges: Vec<f64> = back.iter().rev().flat_map(|b| b[..16].iter().copied()).collect();
        edges.push(to);
        Some(Cut { bars: back.len() as i32, from: edges[0], to, edges })
    }
}
pub struct Memory {
    tape: Arc<Tape>,
    clock: BarClock,
    events: Vec<Played>,
    /// Counts the turns: the notes of one say nothing of the next.
    pub turn: u64,
    /// When the last turn ended, while nothing plays.
    end: Option<f64>,
}
impl Memory {
    pub fn new(tape: Arc<Tape>) -> Self {
        Self { tape, clock: BarClock::default(), events: vec![], turn: 0, end: Some(0.) }
    }
    /// A new turn at the instrument starts with an empty memory.
    pub fn begin(&mut self) {
        self.tape.mark();
        self.clock = BarClock::default();
        self.events.clear();
        self.turn += 1;
        self.end = None
    }
    pub fn close(&mut self) {
        let now = self.tape.now();
        self.end = Some(now);
        for e in &mut self.events {
            e.end = e.end.min(now)
        }
    }
    pub fn now(&self) -> f64 {
        self.end.unwrap_or_else(|| self.tape.now())
    }
    pub fn seconds(&self) -> f64 {
        (self.now() - self.tape.oldest()).max(0.)
    }
    pub fn pulse(&mut self, index: i64, at: f64, duration: f64) {
        self.clock.pulse(index, at, duration)
    }
    pub fn add(&mut self, e: Played) {
        self.events.push(e);
        if self.events.len() > MAX_PRINT * 2 {
            self.events.drain(..2048);
        }
    }
    pub fn cut(&mut self, key: u64, at: f64) {
        if let Some(e) = self.events.iter_mut().rev().find(|e| e.key == key) {
            e.end = e.end.min(at)
        }
    }
    /// What ends after a second, and what is already written for later.
    pub fn known(&self, from: f64) -> impl Iterator<Item = &Played> {
        self.events.iter().rev().take(512).filter(move |e| e.audible && e.end > from)
    }
    /// What sounds at this moment.
    pub fn sounding(&self, now: f64) -> Vec<Played> {
        if self.end.is_some() {
            return vec![];
        }
        let near = self.events.iter().rev().take(512);
        near.filter(|e| e.audible && e.at <= now && now < e.end).copied().collect()
    }
    pub fn last_bars(&self, count: i32) -> Option<Cut> {
        self.clock.cut(count, self.now(), self.tape.oldest())
    }
    pub fn audio(&self, seconds: f64, cut: Option<&Cut>) -> Result<Vec<[f32; 2]>, String> {
        let (from, to) = match cut {
            Some(c) => (c.from, c.to),
            None => ((self.now() - seconds).max(self.tape.oldest()), self.now()),
        };
        if to - from < 0.01 {
            return Err("Aún no hay audio en la memoria.".into());
        }
        let at = |t: f64| (t * self.tape.rate).round() as u64;
        Ok(self.tape.read(at(from), at(to)))
    }
    /// The heard timing, in steps of the current tempo or of its own bars.
    pub fn print(&self, bars: i32, bpm: f64, cut: Option<&Cut>) -> Result<Print, String> {
        let bars = cut.map_or(bars, |c| c.bars);
        let now = cut.map_or(self.now(), |c| c.to);
        let step = 15. / bpm;
        let size = bars as f64 * 16.;
        let start = cut.map_or((now - size * step).max(0.), |c| c.from);
        let mut events = vec![];
        for e in &self.events {
            if !e.audible || e.end <= start || e.at >= now || e.end <= e.at {
                continue;
            }
            let (at, len) = match cut {
                Some(c) => (c.step(e.at), c.step(e.end) - c.step(e.at)),
                None => {
                    let from = e.at.max(start);
                    ((from - start) / step, (e.end.min(now) - from) / step)
                }
            };
            if at >= size || len < 0.001 {
                continue;
            }
            events.push(Printed { at, len: len.min(size), id: e.id, n: e.n, v: e.v, tune: e.tune, decay: e.decay })
        }
        finish(events, bars)
    }
}
/// Notes that the reader of .garden files will take back.
pub fn finish(mut events: Vec<Printed>, bars: i32) -> Result<Print, String> {
    if events.is_empty() {
        return Err("Conserva una nota o vuelve al patrón.".into());
    }
    if events.len() > MAX_PRINT {
        return Err("Demasiadas notas. Elige menos compases.".into());
    }
    events.sort_by(|a, b| a.at.total_cmp(&b.at));
    let mut count = (-1, 0);
    for e in &events {
        let step = e.at.floor() as i64;
        count = if step == count.0 { (step, count.1 + 1) } else { (step, 1) };
        if count.1 > 128 || e.at >= bars as f64 * 16. {
            return Err("Demasiadas notas en un paso.".into());
        }
    }
    Ok(Print { bars, events })
}
