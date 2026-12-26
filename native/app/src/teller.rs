// SPDX-License-Identifier: GPL-3.0-only
//! Reads the agents' log out loud, one line at a time, as if it were being typed.
use crate::tongue::tr;
use crate::{library::millis, shelf::Desk};
use garden_agents::deck::Entry;

/// Who is at the decks, and the line being typed.
#[derive(Clone)]
pub struct Caption {
    pub who: String,
    pub line: Option<Line>,
}
#[derive(Clone)]
pub struct Line {
    pub all: String,
    /// How many letters of it are out.
    typed: usize,
}
impl Line {
    pub fn said(&self) -> &str {
        self.all.char_indices().nth(self.typed).map_or(&self.all, |(i, _)| &self.all[..i])
    }
    pub fn typing(&self) -> bool {
        self.typed < self.all.chars().count()
    }
}
pub struct Teller {
    seen: u64,
    line: Option<String>,
    began: u64,
}
const LETTER: u64 = 34;
const HOLD: u64 = 2400;
/// The number of the bar is there from the start.
const BAR: usize = 5;
impl Teller {
    pub fn new() -> Self {
        Self { seen: millis(), line: None, began: 0 }
    }
    pub fn caption(&mut self, desk: &Desk, still: bool) -> Option<Caption> {
        let who = desk.who.clone()?;
        Some(Caption { who, line: self.next(&desk.log, millis(), still) })
    }
    fn next(&mut self, log: &[Entry], now: u64, still: bool) -> Option<Line> {
        let typing = self.line.as_ref().map_or(0, |l| l.chars().count() as u64 * LETTER);
        if (self.line.is_none() || now.saturating_sub(self.began) > typing + HOLD / 2)
            && let Some(next) = log.iter().find(|e| e.at > self.seen && !e.failed)
        {
            // Orders that land together share a line.
            let mut said: Vec<String> = vec![];
            for e in log.iter().filter(|e| e.at == next.at && !e.failed) {
                let say = tr(&*e.say);
                if !said.contains(&say) {
                    said.push(say)
                }
            }
            self.line = Some(format!("{:03}  {}", next.bar + 1, said.join("  /  ")));
            self.seen = next.at;
            self.began = now
        }
        let all = self.line.clone()?;
        let typed = if still { usize::MAX } else { BAR + (now.saturating_sub(self.began) / LETTER) as usize };
        Some(Line { all, typed })
    }
}
