// SPDX-License-Identifier: GPL-3.0-only
//! What an audience sees: Silk's instruments, played by the garden. The score
//! is known before it sounds, so a note can leave the disc and get to its key
//! on time. What a hand plays is added as it is heard. It is `src/stage.ts`.
use crate::tongue::tr;
use crate::{
    app::settle,
    export,
    feast,
    memory::Memory,
    prints::Print,
    session::Session,
    shelf::Desk,
    teller::{Caption, Teller},
};
use garden_core::{
    project::{Book, length_of},
    rhythm::drum_key,
    score::{Performance, plan},
};
use garden_engine::Played;
use silk_film::{
    Camera, Crew, Film, Format, Label, Look as Sheet, Machine, Part, Played as Note, Shot, Turn, W,
    film::Place,
};
use std::{collections::HashMap, sync::Arc};

pub const LAYOUTS: [(&str, Format); 3] = [("16:9", Format::Wide), ("1:1", Format::Square), ("9:16", Format::Upright)];
/// Which instrument is on the sheet, or one and then the other.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Scene {
    Garden,
    Analog,
    Turns,
}
pub const SCENES: [(&str, Scene); 3] = [("Jardín MG–02", Scene::Garden), ("Modular MG–01", Scene::Analog), ("Por turnos", Scene::Turns)];
/// How a picture is made.
#[derive(Clone, Copy, PartialEq)]
pub struct Look {
    pub print: Print,
    pub layout: Format,
    /// Two thirds of the size, for a slower computer or a lighter file.
    pub light: bool,
    pub scene: Scene,
    /// Without it, the whole sheet is seen all the time.
    pub camera: bool,
    pub still: bool,
}
impl Look {
    pub fn size(&self) -> (u32, u32) {
        let (w, h) = self.layout.size();
        if self.light { (w * 2 / 3, h * 2 / 3) } else { (w, h) }
    }
}
const PARTS: [Part; 5] = [Part::Lead, Part::Chords, Part::Bass, Part::Drums, Part::Lead];
const GM: [i32; 8] = [36, 38, 42, 46, 37, 39, 45, 70];
/// How far ahead a note can be seen on its way.
const HORIZON: f64 = 4.2;
const SIDE: f64 = 180.;
fn pitch(id: usize, n: i32) -> i32 {
    if id == 3 { GM[drum_key(n).clamp(0, 7) as usize] } else { n }
}

/// What was heard in one instant: everything the film is told, and what is
/// drawn on it. It can wait in line, but none can be skipped.
pub struct Moment {
    t: f64,
    title: String,
    section: String,
    place: Place,
    turns: [(&'static str, f64); 10],
    /// How long a side of the disc is, while there is sound.
    side: Option<f64>,
    loud: [f64; 2],
    wave: Vec<f32>,
    struck: Vec<Note>,
    lasts: Vec<Note>,
    coming: Option<Vec<Note>>,
    /// Where its bar 0 would have begun, and its tempo.
    beat: Option<(f64, f64)>,
    count: Option<String>,
    night: feast::Night,
    caption: Option<Caption>,
}
impl Moment {
    pub fn awake(&self) -> bool {
        self.side.is_some()
    }
}
/// Listens to a garden, one instant after another.
pub struct Ear {
    zero: f64,
    last: f64,
    meters: [f32; 7],
    /// Which turn at the instrument it is, and the notes of it that were told.
    turn: u64,
    done: HashMap<u64, bool>,
    planned: Option<(Arc<Book>, i32, i64, [bool; 2], Vec<i32>)>,
    teller: Teller,
}
impl Ear {
    /// `now`: the clock of the tape. Its films begin a little after nothing.
    pub fn new(now: f64) -> Self {
        Self { zero: now - 0.1, last: now, meters: [0.; 7], turn: 0, done: HashMap::new(), planned: None, teller: Teller::new() }
    }
    pub fn listen(&mut self, g: &Session, now: f64, still: bool) -> Moment {
        let now = now.max(self.last);
        let dt = (now - self.last).min(0.25) as f32;
        self.last = now;
        let t = now - self.zero;
        let p = g.shown();
        let song = g.scene >= 0;
        let scenes = &g.book.scenes;
        let steps = length_of(p) as f64 * 16.;
        let seconds = if song { export::seconds(scenes) } else { steps * 15. / p.bpm };
        let elapsed = if g.running { (now - g.started).max(0.) } else { 0. };
        let place = Place {
            seconds,
            now: match song {
                true if g.repeats() => elapsed % seconds,
                true => elapsed.min(seconds),
                false => g.position() % steps * 15. / p.bpm,
            },
            marks: if song { (1..scenes.len()).map(|i| export::seconds(&scenes[..i])).collect() } else { vec![] },
        };
        let cutoff = g.rack.as_ref().map_or(p.cutoff, |r| r.colour().0);
        let level = |id: usize| p.levels.get(id).copied().unwrap_or(46.) / 100.;
        let tape = &g.audio.tape;
        settle(&mut self.meters, tape, g.rack.is_some(), dt);
        if self.turn != g.memory.turn {
            (self.turn, self.planned) = (g.memory.turn, None);
            self.done.clear()
        }
        let desk = Desk::of(g);
        let caption = self.teller.caption(&desk, still);
        let mut m = Moment {
            t,
            title: Some(g.book.title.trim()).filter(|t| !t.is_empty()).unwrap_or("Modular Garden").into(),
            section: if song { scenes[g.scene as usize].title.clone() } else { tr("En vivo") },
            place,
            turns: [
                ("cutoff", (cutoff / 100.).ln() / 100f64.ln()),
                ("q", (p.q - 0.1) / 12.),
                ("attack", p.env.attack),
                ("decay", p.env.decay),
                ("sustain", p.env.sustain),
                ("release", p.env.release),
                ("lead", level(0)),
                ("chords", level(1)),
                ("bass", level(2)),
                ("drums", level(3)),
            ],
            side: g.rack.is_some().then_some(if song { seconds.max(20.) } else { SIDE }),
            loud: [self.meters[5], self.meters[6]].map(|v| v as f64 * 0.6),
            wave: vec![],
            struck: vec![],
            lasts: vec![],
            coming: None,
            beat: g.running.then(|| g.bar_zero()).map(|(at, bpm)| (at - self.zero, bpm)),
            count: caption.as_ref().map(|c| c.who.clone()).or(song.then(|| format!("{}/{}", g.scene + 1, scenes.len()))),
            night: feast::Night::of(g, t, elapsed, now, still),
            caption,
        };
        let Some(rack) = &g.rack else { return m };
        m.wave = tape.latest(2048).iter().map(|f| (f[0] + f[1]) / 2.).collect();
        let held = rack.monitor(now);
        let (on, keys) = ([g.running, rack.active.is_some()], held.concat());
        let same = self.planned.as_ref().is_some_and(|(book, scene, steps, was, had)| Arc::ptr_eq(book, &g.book) && (*scene, *steps, *was) == (g.scene, g.steps(), on) && *had == keys);
        if !same {
            self.planned = Some((g.book.clone(), g.scene, g.steps(), on, keys));
            m.coming = Some(self.ahead(g, now, &held))
        }
        self.heard(&g.memory, now, &mut m);
        m
    }
    fn note(&self, e: &Played) -> Note {
        Note { at: e.at - self.zero, long: e.end - e.at, pitch: pitch(e.id, e.n), force: e.v.clamp(0., 1.), part: PARTS[e.id] }
    }
    /// What has begun since the last time, and what has ended.
    fn heard(&mut self, memory: &Memory, now: f64, m: &mut Moment) {
        let known: Vec<&Played> = memory.known(now - 8.).collect();
        for e in known.iter().filter(|e| e.at <= now) {
            match self.done.get(&e.key) {
                None => m.struck.push(self.note(e)),
                // a held key has no end until it is let go
                Some(false) => m.lasts.push(self.note(e)),
                Some(true) => continue,
            }
            self.done.insert(e.key, e.end <= now);
        }
        if self.done.len() > 4096 {
            self.done.retain(|k, _| known.iter().any(|e| e.key == *k))
        }
    }
    fn ahead(&self, g: &Session, now: f64, held: &[Vec<i32>; 5]) -> Vec<Note> {
        let mut next: Vec<Note> = g.memory.known(now).filter(|e| e.at > now).map(|e| self.note(e)).collect();
        let active = g.rack.as_ref().and_then(|r| r.active.as_ref());
        let state = Performance { active, parts: active.map(|_| held), ..Default::default() };
        g.coming(now + HORIZON, |p, tick, at| {
            let (step, garden) = (15. / p.bpm, p.roots());
            let alone = garden.tracks.iter().any(|t| t.solo);
            for v in plan(p, tick, &state) {
                let track = &garden.tracks[v.id];
                if p.volume == 0. || p.levels.get(v.id) == Some(&0.) || track.mute || alone && !track.solo {
                    continue;
                }
                next.push(Note { at: at - self.zero + v.at * step, long: v.len * step, pitch: pitch(v.id, v.n), force: v.v.clamp(0., 1.), part: PARTS[v.id] })
            }
        });
        next
    }
}

/// The same sheet for as long as somebody watches, whoever plays on it.
pub struct Room {
    film: Film,
    turns: Vec<Turn>,
    bar: i64,
    crew: Crew,
}
impl Room {
    pub fn new(hands: usize) -> Self {
        let film = Film::live("", "Modular Garden", String::new(), 90., SIDE);
        Self { film, turns: vec![Turn { at: 0., on: Machine::Garden }], bar: -1, crew: Crew::new(hands) }
    }
    /// Tells the film what has happened since the last time.
    pub fn take(&mut self, m: &Moment, scene: Scene) {
        let (film, t) = (&mut self.film, m.t);
        film.music.title.clone_from(&m.title);
        film.name(t, &m.section);
        film.set_place(m.place.clone());
        for (name, v) in m.turns {
            film.turn(name, t, v.clamp(0., 1.))
        }
        let Some(side) = m.side else {
            film.rest(t);
            film.hear(t, 0., 0., &[]);
            self.bar = -1;
            return;
        };
        film.play(t, side);
        film.hear(t, m.loud[0], m.loud[1], &m.wave);
        if let Some(next) = &m.coming {
            film.ahead(t, next)
        }
        for n in &m.struck {
            if film.has(n.part, n.pitch, n.at) { film.last(n.part, n.pitch, n.at, n.long) } else { film.strike(*n) }
        }
        for n in &m.lasts {
            film.last(n.part, n.pitch, n.at, n.long)
        }
        let Some((first, bpm)) = m.beat else { return };
        film.beat_from(first, bpm);
        let (bar, _) = film.beat(t);
        if bar == self.bar {
            return;
        }
        self.bar = bar;
        film.direct(bar, true);
        if scene == Scene::Turns && (bar + 1) % 16 == 0 {
            let last = *self.turns.last().unwrap();
            let on = if last.on == Machine::Garden { Machine::Analog } else { Machine::Garden };
            self.turns = vec![last, Turn { at: film.bar_at(bar + 1), on }]
        }
    }
    /// The last moment that was taken, on a picture of a size.
    pub fn draw(&mut self, rgba: &mut Vec<u8>, size: (u32, u32), m: &Moment, look: &Look) {
        let Print { inks, feast, paper } = look.print;
        let machines = match look.scene {
            Scene::Garden => vec![Turn { at: 0., on: Machine::Garden }],
            Scene::Analog => vec![Turn { at: 0., on: Machine::Analog }],
            Scene::Turns => self.turns.clone(),
        };
        let bloom = machines.iter().rfind(|n| n.at <= m.t).is_none_or(|n| n.on == Machine::Garden);
        let sheet = Sheet {
            format: look.layout,
            machines,
            camera: if look.camera && !feast { Camera::Auto } else { Camera::Fixed(Shot::Whole) },
            still: look.still,
            paper,
            disc: Label { words: "モジュラーガーデン".into(), ..Default::default() },
            count: m.count.clone().unwrap_or_else(|| if feast { tr("Felices fiestas") } else { String::new() }),
            ..Sheet::new(inks, Machine::Garden)
        };
        let (s, film) = (look.layout.sheet(), &self.film);
        rgba.resize((size.0 * size.1 * 4) as usize, 0);
        self.crew.draw(rgba, size, film, m.t, &sheet, &|p| {
            if feast {
                let turn = if look.still { 0. } else { film.needle(m.t).at / 11.8 * std::f64::consts::TAU };
                m.night.dress(p, s, bloom.then_some(turn))
            }
            let Some(line) = m.caption.as_ref().and_then(|c| c.line.as_ref()) else { return };
            // what they say goes on a slip at the foot of the sheet, over any shot
            let (x, y, room) = (s.m, s.h - 58., s.w - s.m * 2. - 40.);
            let all = p.wide(&line.all, 20., W.face).min(room);
            let said = line.said();
            p.box_(x, y, all + 44., 40., inks.ink, 1.5, inks.ground);
            p.fill(x, y, 6., 40., inks.tone);
            p.word(said, x + 20., y + 27., 20., W.max(room));
            if line.typing() {
                let at = p.wide(said, 20., W.face).min(room);
                p.fill(x + 24. + at, y + 11., 10., 19., inks.ink)
            }
        })
    }
}
