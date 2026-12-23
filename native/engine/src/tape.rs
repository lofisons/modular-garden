//! The last minutes of the master. The sound writes, anyone reads, nobody waits.
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering::*};

pub const SECONDS: f64 = 160.;
pub struct Tape {
    pub rate: f64,
    data: Box<[AtomicU32]>,
    head: AtomicU64,
    start: AtomicU64,
    /// Short-term loudness and peak of each track, after its fader.
    rms: [AtomicU32; 5],
    peak: [AtomicU32; 5],
    /// What the filter and the echo are doing right now.
    pub cutoff: AtomicU32,
    pub echo: AtomicU32,
}
impl Tape {
    pub fn new(rate: f64, seconds: f64) -> Self {
        let frames = (rate * seconds) as usize;
        Self {
            rate,
            data: (0..frames * 2).map(|_| AtomicU32::new(0)).collect(),
            head: AtomicU64::new(0),
            start: AtomicU64::new(0),
            rms: Default::default(),
            peak: Default::default(),
            cutoff: AtomicU32::new(0),
            echo: AtomicU32::new(0),
        }
    }
    fn frames(&self) -> u64 {
        self.data.len() as u64 / 2
    }
    pub fn push(&self, frame: [f32; 2]) {
        let at = self.head.load(Relaxed);
        let i = (at % self.frames()) as usize * 2;
        self.data[i].store(frame[0].to_bits(), Relaxed);
        self.data[i + 1].store(frame[1].to_bits(), Relaxed);
        self.head.store(at + 1, Release);
    }
    /// Frames played since the device opened: the clock of everything.
    pub fn head(&self) -> u64 {
        self.head.load(Acquire)
    }
    pub fn now(&self) -> f64 {
        self.head() as f64 / self.rate
    }
    /// Forget what came before.
    pub fn mark(&self) {
        self.start.store(self.head(), Release)
    }
    pub fn oldest(&self) -> f64 {
        let kept = self.head().saturating_sub(self.frames() - self.rate as u64 / 2);
        kept.max(self.start.load(Acquire)) as f64 / self.rate
    }
    pub fn read(&self, from: u64, to: u64) -> Vec<[f32; 2]> {
        let head = self.head();
        (from..to)
            .map(|at| {
                if at >= head || at + self.frames() <= head {
                    return [0.; 2];
                }
                let i = (at % self.frames()) as usize * 2;
                [i, i + 1].map(|i| f32::from_bits(self.data[i].load(Relaxed)))
            })
            .collect()
    }
    /// The latest samples, for a scope or a meter.
    pub fn latest(&self, count: u64) -> Vec<[f32; 2]> {
        let head = self.head();
        self.read(head.saturating_sub(count), head)
    }
    pub(crate) fn meter(&self, id: usize, rms: f32, peak: f32) {
        self.rms[id].store(rms.to_bits(), Relaxed);
        self.peak[id].store(peak.to_bits(), Relaxed);
    }
    pub fn rms(&self) -> [f32; 5] {
        self.rms.each_ref().map(|x| f32::from_bits(x.load(Relaxed)))
    }
    pub fn peaks(&self) -> [f32; 5] {
        self.peak.each_ref().map(|x| f32::from_bits(x.load(Relaxed)))
    }
}
