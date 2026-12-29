//! Arrange individual songbook entries using the same orders as the agents.
use crate::{
    looks::Look,
    orders::{Action, Carol, perform},
};
use garden_core::{
    examples::examples,
    project::{Book, Scene},
};
use serde_json::{Value, json};

fn level(track: &str, to: i32, bars: i32) -> Value {
    json!({"op": "mix.set", "track": track, "level": to, "bars": bars})
}
/// The orders of a whole carol, each list with the bar where it lands.
pub fn arrange(c: &Carol, l: &Look) -> Vec<(i64, Vec<Value>)> {
    let last = c.parts.len() - 1;
    // A short one is sung twice.
    let turns = if last < 6 { 2 } else { 1 };
    let sung = last * turns;
    let sing = |part: usize| json!({"op": "carol.set", "name": c.name, "part": part});
    let voice = |track: &str, sound: &str| json!({"op": "track.sound", "track": track, "sound": sound});
    let follow = |track: &str, mode: &str| json!({"op": "track.mode", "track": track, "mode": mode});
    let [lead, pad, bass, _, air] = std::array::from_fn(|i| l.levels[i] as i32);
    let mut out = vec![
        (0, vec![
            sing(0),
            json!({"op": "tempo.set", "bpm": c.bpm, "bars": 2}),
            json!({"op": "sound.dress", "name": l.name, "bars": 2}),
        ]),
        (1, vec![
            follow("pad", "follow"),
            follow("bass", "follow"),
            follow("air", "grow"),
            level("lead", lead, 2),
            level("pad", pad, 2),
            level("bass", bass, 2),
        ]),
        (2, ["kick", "snare", "hat", "shaker"].iter().zip(&l.carol.drums).map(|(row, steps)| json!({"op": "drums.set", "row": row, "steps": steps, "swing": l.carol.swing})).collect()),
    ];
    for i in 0..sung {
        let mut now = vec![sing(i % last + 1)];
        if i == 1 {
            now.push(level("drums", l.carol.level, 4))
        }
        if i == sung / 2 {
            now.push(voice("lead", &l.carol.second));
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
pub fn book(c: &Carol, l: &Look) -> Book {
    let mut patch = examples()[0].patch.clone();
    let mut scenes = vec![];
    let orders = arrange(c, l);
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
