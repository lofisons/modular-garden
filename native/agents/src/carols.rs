//! The songbook, arranged. `arrange` dresses a carol with the same orders any
//! agent has, `book` leaves it as a song with its scenes, and the music box
//! plays them all one after another, with nobody to ask.
use crate::{
    deck::{Deck, Host, bar_of},
    looks::look,
    orders::{Action, CAROLS, Carol, perform},
};
use garden_core::{
    examples::examples,
    project::{Book, Scene},
};
use serde_json::{Value, json};
use std::collections::VecDeque;

/// Clothes for a carol: a look for the sound, who sings the second time, and the drums.
pub struct Dress {
    look: &'static str,
    second: &'static str,
    swing: i32,
    /// Kick, snare, hat and the sleigh bells.
    drums: [&'static str; 4],
    level: i32,
}
#[rustfmt::skip]
pub const DRESSES: [Dress; 6] = [
    // By the fire, with the felt down.
    Dress { look: "chimenea", second: "Cajita", swing: 12, level: 40,
        drums: ["x.........x.....", "........o.......", "................", "x...o...x...o..."] },
    // A slow beat with a hot drink.
    Dress { look: "chocolate", second: "Cajita", swing: 18, level: 48,
        drums: ["X.....x...x.....", "....x.......x...", "o...o...o...o.o.", "o...x...o...x..."] },
    // A music box by the window.
    Dress { look: "cajita", second: "Fieltro", swing: 0, level: 38,
        drums: ["x...............", "................", "................", "x...o...x...o..."] },
    // Everybody sings in the yard.
    Dress { look: "posada", second: "Cajita", swing: 8, level: 50,
        drums: ["X...x...X...x...", "....x.......x..o", "..o...o...o...o.", "x.o.x.o.x.o.x.o."] },
    // Under the blanket.
    Dress { look: "cobija", second: "Fieltro", swing: 16, level: 42,
        drums: ["X.........x.....", "....o.......o...", "................", "....x.......x..."] },
    // Snow falls and nobody is out.
    Dress { look: "nevada", second: "Junco", swing: 0, level: 46,
        drums: ["................", "................", "................", "x.......x......."] },
];
fn level(track: &str, to: i32, bars: i32) -> Value {
    json!({"op": "mix.set", "track": track, "level": to, "bars": bars})
}
/// The orders of a whole carol, each list with the bar where it lands.
pub fn arrange(c: &Carol, d: &Dress) -> Vec<(i64, Vec<Value>)> {
    let last = c.parts.len() - 1;
    // A short one is sung twice.
    let turns = if last < 6 { 2 } else { 1 };
    let sung = last * turns;
    let sing = |part: usize| json!({"op": "carol.set", "name": c.name, "part": part});
    let voice = |track: &str, sound: &str| json!({"op": "track.sound", "track": track, "sound": sound});
    let follow = |track: &str, mode: &str| json!({"op": "track.mode", "track": track, "mode": mode});
    let l = look(d.look).expect("in the wardrobe");
    let [lead, pad, bass, _, air] = std::array::from_fn(|i| l.levels[i] as i32);
    let mut out = vec![
        (0, vec![
            sing(0),
            json!({"op": "tempo.set", "bpm": c.bpm, "bars": 2}),
            json!({"op": "sound.dress", "name": d.look, "bars": 2}),
        ]),
        (1, vec![
            follow("pad", "follow"),
            follow("bass", "follow"),
            follow("air", "grow"),
            level("lead", lead, 2),
            level("pad", pad, 2),
            level("bass", bass, 2),
        ]),
        (2, ["kick", "snare", "hat", "shaker"].iter().zip(d.drums).map(|(row, steps)| json!({"op": "drums.set", "row": row, "steps": steps, "swing": d.swing})).collect()),
    ];
    for i in 0..sung {
        let mut now = vec![sing(i % last + 1)];
        if i == 1 {
            now.push(level("drums", d.level, 4))
        }
        if i == sung / 2 {
            now.push(voice("lead", d.second));
            now.push(level("air", air, 4))
        }
        if i == sung - 1 {
            now.push(level("drums", 0, 4));
            now.push(level("air", 0, 4))
        }
        out.push((4 + 4 * i as i64, now))
    }
    out
}
/// A carol as a song: a scene for every phrase, to edit it, film it or export it.
pub fn book(c: &Carol, d: &Dress) -> Book {
    let mut patch = examples()[0].patch.clone();
    let mut scenes = vec![];
    let orders = arrange(c, d);
    let last = c.parts.len() - 1;
    for phrase in 0..=orders.last().map_or(0, |o| o.0 / 4) {
        for (_, list) in orders.iter().filter(|o| o.0 / 4 == phrase) {
            for order in list {
                let done = Action::read(order, "carol").and_then(|a| perform(&patch, &a, 0)).expect("the arrangement");
                patch = done.patch.unwrap_or(patch);
                for g in done.glides {
                    g.dial.write(&mut patch, g.to)
                }
            }
        }
        let title = if phrase == 0 { "Entrada".into() } else { format!("Frase {}", (phrase as usize - 1) % last + 1) };
        scenes.push(Scene { title, patch: patch.clone(), bars: 4, repeats: 1 })
    }
    Book { title: c.title.clone(), patch: scenes[1].patch.clone(), scenes, repeat: false }
}

pub const NAME: &str = "Caja de música";
/// Carols without end. It takes a turn like any DJ, and leaves it to whoever
/// waits once the carol is over.
pub struct MusicBox {
    seed: u64,
    bag: Vec<usize>,
    sung: Option<usize>,
    count: usize,
    todo: VecDeque<(i64, Vec<Value>)>,
    /// The bar where the next carol begins.
    end: i64,
}
impl MusicBox {
    /// Nothing if somebody else is playing.
    pub fn open(deck: &mut Deck, h: &mut dyn Host) -> Result<Self, String> {
        if !deck.open || deck.on_air.is_some() {
            return Err("Ya hay alguien en los platos.".into());
        }
        deck.call(h, "take_decks", &json!({"dj": NAME}))?;
        let end = if h.playing() { bar_of(h) / 4 * 4 + 4 } else { 0 };
        let mut b = Self { seed: h.now(), bag: vec![], sung: None, count: 0, todo: VecDeque::new(), end };
        // The same clean table for everybody who opens it.
        let table = vec![
            json!({"op": "seed.load", "name": "cafe"}),
            json!({"op": "palette.set", "name": "navidad"}),
            json!({"op": "growth.set", "density": 34, "mutation": 12, "human": 14}),
            level("lead", 0, 0), level("drums", 0, 0), level("air", 0, 0),
        ];
        if h.playing() {
            b.todo.push_back((end, table));
            b.end += 4
        } else {
            deck.call(h, "plan", &json!({"dj": NAME, "actions": table}))?;
            deck.call(h, "start_music", &json!({"dj": NAME}))?;
            b.end = 4
        }
        b.fill(deck, h);
        Ok(b)
    }
    fn chance(&mut self, n: usize) -> usize {
        self.seed = self.seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        (self.seed >> 33) as usize % n
    }
    fn next(&mut self) {
        if self.bag.is_empty() {
            self.bag = (0..CAROLS.len() - 1).collect();
            for i in (1..self.bag.len()).rev() {
                let j = self.chance(i + 1);
                self.bag.swap(i, j)
            }
            // What was just sung waits a little.
            if let Some(i) = self.bag.iter().rev().take(3).position(|c| Some(*c) == self.sung) {
                let top = self.bag.len() - 1 - i;
                self.bag.swap(0, top)
            }
            // The one of the new year closes the round.
            self.bag.insert(0, CAROLS.len() - 1)
        }
        let which = self.bag.pop().unwrap();
        if which + 1 < CAROLS.len() {
            self.sung = Some(which)
        }
        let c = &CAROLS[which];
        let mut list = arrange(c, &DRESSES[self.count % DRESSES.len()]);
        if self.count > 0 && self.count % 3 == 0 {
            let night = if self.count % 2 == 1 { "dark" } else { "light" };
            list[0].1.push(json!({"op": "palette.set", "name": "navidad", "mode": night}))
        }
        self.count += 1;
        let long = list.last().map_or(0, |l| l.0) + 4;
        self.todo.extend(list.into_iter().map(|(bar, l)| (bar + self.end, l)));
        self.end += long
    }
    fn fill(&mut self, deck: &mut Deck, h: &mut dyn Host) {
        if self.todo.is_empty() && deck.queue.is_empty() && bar_of(h) + 16 > self.end {
            self.next()
        }
        while let Some((bar, actions)) = self.todo.front() {
            if deck.plans.len() >= 10 {
                break;
            }
            // What a person has fixed stays as it is, and the rest goes on.
            let _ = deck.call(h, "plan", &json!({"dj": NAME, "atBar": bar + 1, "actions": actions}));
            self.todo.pop_front();
        }
    }
    /// On every beat. Says whether it goes on.
    pub fn turn(&mut self, deck: &mut Deck, h: &mut dyn Host) -> bool {
        if !deck.open || deck.on_air.as_ref().is_none_or(|s| s.dj != NAME) {
            return false;
        }
        if !h.playing() {
            deck.dismiss(h);
            return false;
        }
        self.fill(deck, h);
        if self.todo.is_empty() && deck.plans.is_empty() && !deck.queue.is_empty() && bar_of(h) + 1 >= self.end {
            deck.dismiss(h);
            return false;
        }
        true
    }
}
