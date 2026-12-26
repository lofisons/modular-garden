// SPDX-License-Identifier: GPL-3.0-only
//! The picture on the window. It is painted apart from it: a page that is
//! busy does not hold the show, and a slow computer only shows fewer frames.
use crate::{
    session::{Shared, lock},
    stage::{Ear, Look, Moment, Room},
};
use rune::Pixels;
use std::{
    sync::{
        Arc, Mutex,
        mpsc::{Receiver, Sender, TryRecvError, channel},
    },
    thread,
    time::{Duration, Instant},
};

const FRAME: Duration = Duration::from_micros(33_333);
enum Ask {
    Show(Look, (u32, u32)),
    Still(Look, Sender<Vec<u8>>),
}
type Shown = Arc<Mutex<Option<((u32, u32), Pixels)>>>;
pub struct Screen {
    ask: Sender<Ask>,
    asked: Mutex<Option<(Look, (u32, u32))>>,
    shown: Shown,
}
impl Screen {
    pub fn new(shared: &Shared) -> Self {
        let (ask, asks) = channel();
        let shown: Shown = Default::default();
        let (garden, screen) = (shared.clone(), shown.clone());
        thread::spawn(move || paint(&garden, &asks, &screen));
        Self { ask, asked: Mutex::new(None), shown }
    }
    /// What is to be seen, and in how many pixels. Says what there is by now.
    pub fn show(&self, look: Look, size: (u32, u32)) -> Option<((u32, u32), Pixels)> {
        let mut asked = self.asked.lock().unwrap_or_else(|e| e.into_inner());
        if *asked != Some((look, size)) {
            *asked = Some((look, size));
            let _ = self.ask.send(Ask::Show(look, size));
        }
        self.shown.lock().unwrap_or_else(|e| e.into_inner()).clone()
    }
    /// This very instant, at the size of its look.
    pub fn still(&self, look: Look) -> Receiver<Vec<u8>> {
        let (to, from) = channel();
        let _ = self.ask.send(Ask::Still(look, to));
        from
    }
}
/// The tape goes on in small jumps, a block of sound at a time. This clock
/// follows it without them, and never goes back.
struct Clock {
    at: f64,
    seen: Instant,
}
impl Clock {
    fn tick(&mut self, tape: f64) -> f64 {
        self.at += self.seen.elapsed().as_secs_f64();
        self.seen = Instant::now();
        let off = tape - self.at;
        self.at += if off > 0.2 { off } else { (off * 0.08).max(-0.012) };
        self.at
    }
}
fn paint(garden: &Shared, asks: &Receiver<Ask>, screen: &Shown) {
    // While somebody plays, the sound comes first.
    let hands = thread::available_parallelism().map_or(2, |n| n.get()).saturating_sub(1).clamp(1, 6);
    let tape = lock(garden).audio.tape.clone();
    let (mut room, mut ear) = (Room::new(hands), Ear::new(tape.now()));
    let mut clock = Clock { at: tape.now(), seen: Instant::now() };
    let (mut look, mut last, mut quiet) = (None, None::<Moment>, 0);
    loop {
        let began = Instant::now();
        loop {
            match asks.try_recv() {
                Ok(Ask::Show(l, size)) => (look, quiet) = (Some((l, size)), 0),
                Ok(Ask::Still(l, to)) => {
                    let mut rgba = vec![];
                    if let Some(m) = &last {
                        room.draw(&mut rgba, l.size(), m, &l)
                    }
                    let _ = to.send(rgba);
                }
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => return,
            }
        }
        if let Some((look, size)) = look {
            let m = ear.listen(&lock(garden), clock.tick(tape.now()), look.still);
            room.take(&m, look.scene);
            // With nothing to hear, the arm goes back and then nothing moves.
            quiet = if m.awake() || look.print.feast && !look.still { 0 } else { quiet + 1 };
            if quiet < 45 || quiet % 15 == 0 {
                let mut rgba = vec![];
                room.draw(&mut rgba, size, &m, &look);
                *screen.lock().unwrap_or_else(|e| e.into_inner()) = Some((size, Pixels::from_rgba(size.0, size.1, rgba)))
            }
            last = Some(m)
        }
        thread::sleep(FRAME.saturating_sub(began.elapsed()).max(Duration::from_millis(2)))
    }
}
