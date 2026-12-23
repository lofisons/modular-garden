// SPDX-License-Identifier: GPL-3.0-only
//! The way out of the sound. The clock of the garden is the count of frames
//! this file has asked for, so it must never stop: without a device, a quiet
//! thread keeps it going until one comes back.
use cpal::{
    FromSample, SampleFormat, SizedSample, Stream, StreamConfig, SupportedBufferSize,
    traits::{DeviceTrait, HostTrait, StreamTrait},
};
use garden_engine::{Cmd, Synth, Tape};
use std::{
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering::*},
        mpsc::{Receiver, Sender, channel},
    },
    thread,
    time::{Duration, Instant},
};

struct Source {
    synth: Synth,
    inbox: Receiver<Cmd>,
    /// Where the device is between two of our frames, when its rate is another.
    at: f64,
    pair: [[f32; 2]; 2],
}
impl Source {
    fn listen(&mut self) {
        while let Ok(cmd) = self.inbox.try_recv() {
            self.synth.send(cmd)
        }
    }
    fn next(&mut self, ratio: f64) -> [f32; 2] {
        if ratio == 1. {
            return self.synth.next();
        }
        self.at += ratio;
        while self.at >= 1. {
            self.at -= 1.;
            self.pair = [self.pair[1], self.synth.next()]
        }
        let [a, b] = self.pair;
        [0, 1].map(|c| a[c] + (b[c] - a[c]) * self.at as f32)
    }
}
pub struct Audio {
    pub tape: Arc<Tape>,
    pub send: Sender<Cmd>,
    /// Whether a real device is playing.
    pub heard: Arc<AtomicBool>,
}
fn play<T: SizedSample + FromSample<f32>>(
    device: &cpal::Device,
    config: &StreamConfig,
    source: Arc<Mutex<Source>>,
    rate: f64,
    broken: Arc<AtomicBool>,
) -> Option<Stream> {
    let channels = config.channels as usize;
    let ratio = rate / config.sample_rate.0 as f64;
    let stream = device.build_output_stream(
        config,
        move |out: &mut [T], _| {
            // Only the quiet thread asks for it too, and never while we play.
            let Ok(mut s) = source.try_lock() else {
                out.fill(T::from_sample(0f32));
                return;
            };
            s.listen();
            for frame in out.chunks_mut(channels) {
                let y = s.next(ratio);
                if channels == 1 {
                    frame[0] = T::from_sample((y[0] + y[1]) * 0.5);
                    continue;
                }
                for (i, x) in frame.iter_mut().enumerate() {
                    *x = T::from_sample(if i < 2 { y[i] } else { 0. })
                }
            }
        },
        move |_| broken.store(true, Relaxed),
        None,
    );
    let stream = stream.ok()?;
    stream.play().ok()?;
    Some(stream)
}
fn device() -> Option<(cpal::Device, StreamConfig, SampleFormat)> {
    let device = cpal::default_host().default_output_device()?;
    let found = device.default_output_config().ok()?;
    let mut config = found.config();
    if let SupportedBufferSize::Range { min, max } = found.buffer_size()
        && cfg!(target_os = "linux")
    {
        // ALSA otherwise offers a buffer as long as a phrase.
        config.buffer_size = cpal::BufferSize::Fixed(512.clamp(*min, *max))
    }
    Some((device, config, found.sample_format()))
}
fn start(source: &Arc<Mutex<Source>>, rate: f64, broken: &Arc<AtomicBool>) -> Option<Stream> {
    let (device, config, format) = device()?;
    let (s, b) = (source.clone(), broken.clone());
    broken.store(false, Relaxed);
    match format {
        SampleFormat::F32 => play::<f32>(&device, &config, s, rate, b),
        SampleFormat::I16 => play::<i16>(&device, &config, s, rate, b),
        SampleFormat::I32 => play::<i32>(&device, &config, s, rate, b),
        SampleFormat::U16 => play::<u16>(&device, &config, s, rate, b),
        SampleFormat::U8 => play::<u8>(&device, &config, s, rate, b),
        _ => None,
    }
}
/// Sound without a clock of its own: whoever holds it turns the handle.
pub struct Hand(Source);
impl Hand {
    pub fn turn(&mut self, frames: u64) {
        self.0.listen();
        for _ in 0..frames {
            self.0.synth.next();
        }
    }
}
pub fn by_hand(rate: f64) -> (Audio, Hand) {
    let tape = Arc::new(Tape::new(rate, 6.));
    let (send, inbox) = channel();
    let source = Source { synth: Synth::new(tape.clone()), inbox, at: 0., pair: [[0.; 2]; 2] };
    (Audio { tape, send, heard: Arc::new(AtomicBool::new(true)) }, Hand(source))
}
/// `quiet` never touches the sound of the computer.
pub fn open(quiet: bool) -> Audio {
    let rate = if quiet { None } else { device().map(|d| d.1.sample_rate.0 as f64) };
    let rate = rate.filter(|r| (32000. ..=96000.).contains(r)).unwrap_or(48000.);
    let tape = Arc::new(Tape::new(rate, garden_engine::tape::SECONDS + 1.));
    let (send, inbox) = channel();
    let source = Source { synth: Synth::new(tape.clone()), inbox, at: 0., pair: [[0.; 2]; 2] };
    let source = Arc::new(Mutex::new(source));
    let heard = Arc::new(AtomicBool::new(false));
    let (clock, lit) = (tape.clone(), heard.clone());
    let work = move || {
        let broken = Arc::new(AtomicBool::new(false));
        let mut stream = None;
        let (mut tried, mut head, mut moved): (Option<Instant>, u64, Instant) = (None, 0, Instant::now());
        // Where the quiet clock was at a given moment.
        let mut anchor = (Instant::now(), 0u64);
        loop {
            thread::sleep(Duration::from_millis(8));
            if clock.head() != head {
                head = clock.head();
                moved = Instant::now()
            }
            // A device can go without a word: it just stops asking.
            let gone = broken.load(Relaxed) || moved.elapsed() > Duration::from_millis(1500);
            if stream.is_some() && gone {
                stream = None;
                tried = Some(Instant::now());
                anchor = (Instant::now(), clock.head())
            }
            if stream.is_none() && !quiet && tried.is_none_or(|t| t.elapsed() > Duration::from_secs(2)) {
                tried = Some(Instant::now());
                stream = start(&source, rate, &broken);
                moved = Instant::now();
                anchor = (Instant::now(), clock.head())
            }
            lit.store(stream.is_some(), Relaxed);
            if stream.is_some() {
                continue;
            }
            let due = anchor.1 + (anchor.0.elapsed().as_secs_f64() * rate) as u64;
            if let Ok(mut s) = source.lock() {
                s.listen();
                // Never a burst longer than a quarter of a second.
                let behind = due.saturating_sub(clock.head());
                let most = rate as u64 / 4;
                for _ in 0..behind.min(most) {
                    s.synth.next();
                }
                if behind > most {
                    anchor = (Instant::now(), clock.head())
                }
            }
        }
    };
    let _ = thread::Builder::new().name("sound".into()).spawn(work);
    Audio { tape, send, heard }
}
