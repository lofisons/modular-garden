// SPDX-License-Identifier: GPL-3.0-only
//! The garden while it is open: the book, its clock, the memory and whoever
//! holds the decks. The window and the agents ask for the same things here.
use crate::tongue::own;
use crate::{
    audio::Audio,
    export::{self, Output},
    library::{AGENTS, Library, PREVIOUS, millis},
    memory::Memory,
    prints::Colours,
    sleeves,
    take::Recorder,
};
use garden_agents::{
    carols::MusicBox,
    deck::{Answer, Deck, Host},
    door::Ask,
};
use garden_core::{
    decks::Disc,
    examples::{self, SEEDS},
    music::Patch,
    project::{Book, Scene, length_of, title_of},
    roots::{Chord, Garden, Take},
};
use garden_engine::{Cmd, Rack, synth::What};
use serde_json::Value;
use std::{
    collections::VecDeque,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard, atomic::Ordering::Relaxed},
    thread,
    time::{Duration, Instant},
};

/// How far ahead of the sound the notes are written.
const AHEAD: f64 = 0.14;
const HISTORY: usize = 50;
const LOCKED: &str = "Detén la canción para editar el jardín.";

struct Song {
    book: Arc<Book>,
    repeat: bool,
    section: usize,
    round: i32,
}
#[derive(Clone, Debug)]
enum Event {
    Step(i64),
    Section(i32),
    Recall(Box<Scene>),
    Done,
}
pub struct Session {
    pub audio: Audio,
    pub library: Library,
    pub book: Arc<Book>,
    pub history: Vec<Arc<Book>>,
    pub redo: Vec<Arc<Book>>,
    gesture: bool,
    pub rack: Option<Rack>,
    pub running: bool,
    /// When the first step of this run sounds.
    pub started: f64,
    /// The last note is out and the sound is fading.
    ending: bool,
    index: i64,
    next: f64,
    /// What sounds: the open book, or a scene of its song.
    patch: Arc<Patch>,
    song: Option<Song>,
    cue: Option<(usize, i64)>,
    /// What the window must show when it is heard.
    later: VecDeque<(f64, Event)>,
    pub tick: i64,
    pub scene: i32,
    pub queued: i32,
    /// The followers alone, while a chord is held and nothing else plays.
    idle: Option<(f64, i64)>,
    pub metronome: bool,
    /// The pitch wheel, -1 to 1, and the modulation wheel, 0 to 1.
    pub wheels: [f64; 2],
    pub memory: Memory,
    pub recorder: Option<Recorder>,
    grid: f64,
    pub deck: Option<Deck>,
    /// Carols by themselves, while nobody else is at the decks.
    pub carols: Option<MusicBox>,
    pub door: Result<String, String>,
    pub status: String,
    pub busy: String,
    /// What the audience's picture is printed with.
    pub colours: Colours,
    pub palettes: Vec<String>,
    pub bars: i32,
    /// Counts what the window has to draw again.
    pub version: u64,
    unsaved: Option<Instant>,
    /// What the film is doing, and whether it has to stop.
    pub filming: String,
    pub cancel: bool,
    /// How many steps are left to play, when there is an end.
    until: Option<i64>,
    /// Only while the sound of this session is the only one on the computer.
    pub epoch: u64,
}
pub type Shared = Arc<Mutex<Session>>;
pub fn lock(s: &Shared) -> MutexGuard<'_, Session> {
    // A panic elsewhere must not silence the garden.
    s.lock().unwrap_or_else(|e| e.into_inner())
}

impl Session {
    pub fn new(audio: Audio, library: Library) -> Self {
        let (book, warning) = library.restore();
        let mut s = Self::alone(audio, library, book);
        s.deck = Some(Deck::new(s.book.clone()));
        s.status = warning.unwrap_or("").into();
        s
    }
    /// A garden by itself: no agents, nothing read from the disk.
    pub fn alone(audio: Audio, library: Library, book: Book) -> Self {
        let book = Arc::new(book);
        let patch = Arc::new(book.patch.clone());
        Self {
            memory: Memory::new(audio.tape.clone()),
            audio,
            library,
            history: vec![],
            redo: vec![],
            gesture: false,
            rack: None,
            running: false,
            started: 0.,
            ending: false,
            index: 0,
            next: 0.,
            song: None,
            cue: None,
            later: VecDeque::new(),
            tick: -1,
            scene: -1,
            queued: -1,
            idle: None,
            metronome: false,
            wheels: [0.; 2],
            recorder: None,
            grid: 0.,
            deck: None,
            carols: None,
            door: Err("Abriendo la puerta de los agentes.".into()),
            status: String::new(),
            busy: String::new(),
            colours: Colours::default(),
            palettes: vec![],
            bars: length_of(&patch).max(8),
            version: 0,
            unsaved: None,
            filming: String::new(),
            cancel: false,
            until: None,
            epoch: 0,
            patch,
            book,
        }
    }
    pub fn now(&self) -> f64 {
        self.audio.tape.now()
    }
    pub fn say(&mut self, text: impl Into<String>) {
        self.status = text.into();
        self.version += 1
    }

    // ---- The clock ----

    /// The rack, awake. A new turn starts with an empty memory.
    pub fn start(&mut self) -> &mut Rack {
        if self.rack.is_none() {
            self.memory.begin();
            let now = self.now();
            let mut r = Rack::new(self.patch.clone(), now, false);
            r.lean(self.wheels[0], self.wheels[1], now);
            self.rack = Some(r)
        }
        self.rack.as_mut().unwrap()
    }
    fn flush(&mut self) {
        let Some(rack) = &mut self.rack else { return };
        for cmd in rack.out.drain(..) {
            let _ = self.audio.send.send(cmd);
        }
        for e in rack.played.drain(..) {
            self.memory.add(e)
        }
        for (key, at) in rack.cut.drain(..) {
            self.memory.cut(key, at)
        }
        if std::mem::take(&mut rack.overload) {
            self.say("Hay demasiadas voces a la vez. Acorta las notas o baja Release.")
        }
    }
    /// Do something with the sound right now.
    pub fn touch<T>(&mut self, f: impl FnOnce(&mut Rack, f64) -> T) -> T {
        let now = self.now();
        let out = f(self.start(), now);
        self.flush();
        out
    }
    /// Pitch and vibrato. They stay where they are while nothing sounds.
    pub fn lean(&mut self, wheels: [f64; 2]) {
        self.wheels = wheels;
        self.calm(|r, now| r.lean(wheels[0], wheels[1], now))
    }
    /// The same, but silence stays silence.
    pub fn calm(&mut self, f: impl FnOnce(&mut Rack, f64)) {
        let now = self.now();
        if let Some(r) = &mut self.rack {
            f(r, now)
        }
        self.flush()
    }
    pub fn position(&self) -> f64 {
        if !self.running || self.index == 0 {
            return 0.;
        }
        (self.index as f64 - (self.next - self.now()) * self.patch.bpm / 15.).max(0.)
    }
    /// How many steps of this part are written.
    pub fn steps(&self) -> i64 {
        self.index
    }
    pub fn repeats(&self) -> bool {
        self.song.as_ref().is_some_and(|s| s.repeat)
    }
    /// When the first step of this part began, at the tempo it has now.
    pub fn bar_zero(&self) -> (f64, f64) {
        (self.next - self.index as f64 * 15. / self.patch.bpm, self.patch.bpm)
    }
    /// The steps that come after what is already written, as they are known
    /// now: the same turns as `pump`, without taking them.
    pub fn coming(&self, end: f64, mut f: impl FnMut(&Patch, i64, f64)) {
        if !self.running || self.ending {
            return;
        }
        let (mut index, mut next, mut patch, mut cue) = (self.index, self.next, &*self.patch, self.cue);
        let mut song = self.song.as_ref().map(|s| (s, s.section, s.round));
        while next < end {
            if let Some((i, quantum)) = cue
                && index % quantum == 0
            {
                (cue, song) = (None, None);
                if let Some(scene) = self.book.scenes.get(i) {
                    (patch, index) = (&scene.patch, 0)
                }
            }
            if let Some((s, section, round)) = &mut song {
                let scenes = &s.book.scenes;
                if index == scenes[*section].bars as i64 * 16 {
                    *round += 1;
                    if *round >= scenes[*section].repeats {
                        (*round, *section) = (0, *section + 1);
                        if *section == scenes.len() {
                            if !s.repeat {
                                return;
                            }
                            *section = 0
                        }
                        patch = &scenes[*section].patch
                    }
                    index = 0
                }
            }
            if self.until == Some(index) {
                return;
            }
            f(patch, index, next);
            index += 1;
            next += 15. / patch.bpm
        }
    }
    fn sound(&mut self, patch: Arc<Patch>, at: f64) {
        self.patch = patch.clone();
        if let Some(r) = &mut self.rack {
            r.update(patch, at)
        }
    }
    pub fn play(&mut self) {
        self.run(None)
    }
    /// The open garden for a while, and then its echo.
    pub fn play_bars(&mut self, bars: i32) {
        self.until = Some(bars as i64 * 16);
        self.run(None)
    }
    fn close_down(&mut self) {
        self.ending = true;
        let _ = self.audio.send.send(Cmd { at: self.next + 0.75, what: What::Fade(0.26) });
        self.later.push_back((self.next + 2.5, Event::Done))
    }
    fn run(&mut self, song: Option<Song>) {
        if self.running {
            return;
        }
        self.start();
        self.next = self.now() + 0.12;
        self.started = self.next;
        self.index = 0;
        self.running = true;
        self.ending = false;
        self.version += 1;
        if let Some(s) = &song {
            let first = Arc::new(s.book.scenes[0].patch.clone());
            self.sound(first, self.next);
            self.scene = 0
        }
        // The clock plays the first note. An agent that starts the music has the
        // deck in its hand now, and its opening would miss the first bar.
        self.song = song
    }
    fn conduct(&mut self) {
        let Some(mut deck) = self.deck.take() else { return };
        let step = self.index;
        let changed = deck.beat(self, step);
        self.deck = Some(deck);
        if changed {
            self.sound(Arc::new(self.book.patch.clone()), self.next)
        }
    }
    fn pump(&mut self) {
        let now = self.now();
        if !self.running || self.ending {
            return;
        }
        if self.next < now {
            self.next = now + 0.02
        }
        while self.next < now + AHEAD {
            if let Some((i, quantum)) = self.cue
                && self.index % quantum == 0
            {
                self.cue = None;
                self.song = None;
                if let Some(scene) = self.book.scenes.get(i).cloned() {
                    self.sound(Arc::new(scene.patch.clone()), self.next);
                    self.index = 0;
                    self.later.push_back((self.next, Event::Recall(Box::new(scene))))
                }
            }
            if let Some(s) = &mut self.song
                && self.index == s.book.scenes[s.section].bars as i64 * 16
            {
                s.round += 1;
                if s.round >= s.book.scenes[s.section].repeats {
                    s.round = 0;
                    s.section += 1;
                    if s.section == s.book.scenes.len() {
                        if !s.repeat {
                            self.close_down();
                            break;
                        }
                        s.section = 0
                    }
                    let which = s.section;
                    let patch = Arc::new(s.book.scenes[which].patch.clone());
                    self.sound(patch, self.next);
                    self.later.push_back((self.next, Event::Section(which as i32)))
                }
                self.index = 0
            }
            if self.until == Some(self.index) {
                self.close_down();
                break;
            }
            if self.song.is_none() && self.index % 4 == 0 {
                self.conduct()
            }
            let (i, at, step) = (self.index, self.next, 15. / self.patch.bpm);
            self.index += 1;
            let rack = self.rack.as_mut().unwrap();
            if self.metronome && i % 4 == 0 {
                rack.click(at, i % 16 == 0)
            }
            self.memory.pulse(i, at, step);
            rack.schedule(i, at, now, false);
            self.later.push_back((at, Event::Step(i)));
            self.next += step
        }
        self.flush()
    }
    /// Called some hundred times a second, whatever the window is doing.
    pub fn pulse(&mut self) {
        self.pump();
        let now = self.now();
        if let Some((mut next, mut step)) = self.idle
            && !self.running
            && self.rack.is_some()
        {
            next = next.max(now);
            while next < now + 0.045 {
                self.rack.as_mut().unwrap().schedule(step, next, now, true);
                step += 1;
                next += 15. / self.patch.bpm
            }
            self.idle = Some((next, step));
            self.flush()
        }
        while self.later.front().is_some_and(|e| e.0 <= now) {
            let (_, event) = self.later.pop_front().unwrap();
            self.version += 1;
            match event {
                Event::Step(i) => {
                    self.tick = i;
                    if i % 4 == 0 {
                        self.wind()
                    }
                }
                Event::Section(i) => self.scene = i,
                Event::Recall(s) => {
                    self.queued = -1;
                    self.scene = -1;
                    self.edit(|b| b.patch = s.patch.clone());
                    self.say(format!("Escena · {}", own(&s.title)))
                }
                Event::Done => {
                    self.stop();
                    self.say("Canción terminada.");
                    break;
                }
            }
        }
        if let Some(r) = &self.recorder
            && r.full(now)
        {
            self.finish_take()
        }
    }
    /// The followers keep turning under a held chord.
    pub fn idle(&mut self, on: bool) {
        if on != self.idle.is_some() {
            self.idle = on.then_some((self.now(), 0))
        }
    }
    pub fn stop(&mut self) {
        self.seal();
        self.cue = None;
        self.song = None;
        self.until = None;
        self.later.clear();
        self.idle = None;
        self.memory.close();
        self.flush();
        if self.rack.take().is_some() {
            let _ = self.audio.send.send(Cmd { at: self.now(), what: What::Hush });
        }
        let was = self.running;
        self.running = false;
        self.ending = false;
        self.index = 0;
        self.tick = -1;
        self.queued = -1;
        self.scene = -1;
        self.patch = Arc::new(self.book.patch.clone());
        self.version += 1;
        if was && let Some(mut deck) = self.deck.take() {
            deck.restarted(self);
            if self.carols.take().is_some() {
                deck.dismiss(self)
            }
            self.deck = Some(deck)
        }
    }
    pub fn toggle(&mut self) {
        if self.running { self.stop() } else { self.play() }
    }

    // ---- The book ----

    /// What the window shows: the open garden, or the scene that sounds.
    pub fn shown(&self) -> &Patch {
        self.book.scenes.get(self.scene as usize).map_or(&self.book.patch, |s| &s.patch)
    }
    fn remember(&mut self) {
        if self.history.len() >= HISTORY {
            self.history.remove(0);
        }
        self.history.push(self.book.clone());
        self.redo.clear()
    }
    fn set(&mut self, book: Arc<Book>) {
        self.book = book;
        self.unsaved = Some(Instant::now());
        self.version += 1;
        self.bars = self.bars.max(length_of(&self.book.patch))
    }
    fn commit(&mut self, book: Book) {
        let same = book.patch == self.book.patch;
        self.set(Arc::new(book));
        if !same || self.scene < 0 && *self.patch != self.book.patch {
            let now = self.now();
            self.sound(Arc::new(self.book.patch.clone()), now);
            self.flush()
        }
        if let Some(mut deck) = self.deck.take() {
            deck.see(self);
            self.deck = Some(deck)
        }
    }
    /// A finger goes down on a control: the whole gesture is one step back.
    pub fn begin(&mut self) {
        if !self.gesture {
            self.remember();
            self.gesture = true
        }
    }
    pub fn end(&mut self) {
        if std::mem::take(&mut self.gesture) && self.history.last().is_some_and(|b| **b == *self.book) {
            // Nothing moved in the end.
            self.history.pop();
            self.version += 1
        }
    }
    pub fn edit(&mut self, f: impl FnOnce(&mut Book)) {
        if self.scene >= 0 {
            return self.say(LOCKED);
        }
        let mut book = (*self.book).clone();
        f(&mut book);
        if book == *self.book {
            return;
        }
        if !self.gesture {
            self.remember()
        }
        if book.scenes != self.book.scenes && self.queued >= 0 {
            self.queued = -1;
            self.cue = None
        }
        self.commit(book);
        self.status.clear()
    }
    pub fn change(&mut self, f: impl FnOnce(&mut Patch)) {
        self.edit(|b| f(&mut b.patch))
    }
    /// An edit that may refuse, and says why.
    pub fn attempt(&mut self, f: impl FnOnce(&mut Patch) -> Result<(), String>) -> bool {
        let mut patch = self.book.patch.clone();
        match f(&mut patch) {
            Ok(()) => {
                self.change(|p| *p = patch);
                true
            }
            Err(e) => {
                self.say(e);
                false
            }
        }
    }
    pub fn undo(&mut self, again: bool) {
        if self.recorder.is_some() {
            return;
        }
        let Some(target) = (if again { self.redo.pop() } else { self.history.pop() }) else { return };
        if self.scene >= 0 || self.queued >= 0 {
            self.stop()
        }
        self.gesture = false;
        if again { &mut self.history } else { &mut self.redo }.push(self.book.clone());
        self.commit((*target).clone());
        self.epoch += 1;
        self.say(if again { "Cambio recuperado" } else { "Cambio deshecho" })
    }
    pub fn open(&mut self, book: Book) {
        self.stop();
        self.gesture = false;
        let before = self.book.clone();
        let untouched = *before == Book::default() || examples::examples().contains(&before);
        let kept = *before == book || untouched || self.library.put(&before, Some(PREVIOUS)).is_ok();
        self.remember();
        let title = own(&book.title);
        self.bars = length_of(&book.patch);
        self.commit(book);
        self.epoch += 1;
        self.say(if kept {
            format!("Abierto · {title} · pulsa Tocar")
        } else {
            "No pude guardar el respaldo local. Deshacer recupera la sesión anterior.".into()
        })
    }
    /// What has to reach the disk, a moment after the last change.
    pub fn due(&mut self, at_once: bool) -> Option<Arc<Book>> {
        let ripe = self.unsaved.is_some_and(|t| at_once || t.elapsed() > Duration::from_millis(180));
        ripe.then(|| {
            self.unsaved = None;
            self.book.clone()
        })
    }

    // ---- Song and scenes ----

    pub fn arrange(&mut self, once: bool) {
        if self.scene >= 0 {
            return self.stop();
        }
        self.stop();
        if self.book.scenes.is_empty() {
            return;
        }
        let book = self.book.clone();
        let repeat = book.repeat && !once;
        self.run(Some(Song { book, repeat, section: 0, round: 0 }))
    }
    pub fn cue(&mut self, i: usize, quantum: i64) {
        if self.queued == i as i32 {
            self.queued = -1;
            self.cue = None;
            self.version += 1;
            return;
        }
        let Some(scene) = self.book.scenes.get(i).cloned() else { return };
        if self.running {
            self.cue = Some((i, quantum));
            self.queued = i as i32;
            self.version += 1
        } else {
            self.edit(|b| b.patch = scene.patch.clone());
            self.say(format!("Escena · {}", own(&scene.title)))
        }
    }

    // ---- Playing by hand ----

    pub fn perform(&mut self, chord: Option<Chord>, bass: Option<i32>, velocity: f64, garden: Option<&Garden>) {
        if chord.is_some() {
            self.start();
        }
        let now = self.now();
        if self.rack.is_some()
            && let Some(r) = &mut self.recorder
        {
            r.play(now, chord.clone().map(|c| Chord { bass, velocity: Some(velocity), ..c }))
        }
        self.calm(|r, now| r.perform(chord, bass, velocity, garden, now));
        self.version += 1
    }
    pub fn record(&mut self, grid: f64, layer: Option<Take>) {
        self.start();
        self.grid = grid;
        self.recorder = Some(Recorder::new(self.patch.bpm, layer, self.position(), self.now()));
        self.say("Esperando el primer acorde")
    }
    pub fn finish_take(&mut self) {
        let Some(r) = self.recorder.take() else { return };
        match r.finish(self.now(), self.grid) {
            Some(take) => {
                let said = format!("{} acordes guardados", take.events.len());
                self.change(|p| {
                    let g = p.roots_mut();
                    g.take = Some(take);
                    g.use_take = true
                });
                self.say(said)
            }
            None => self.say("Toma vacía · se conservó la anterior"),
        }
    }
    /// Leaving in the middle of a take keeps it.
    pub fn seal(&mut self) {
        if self.recorder.as_ref().is_some_and(|r| !r.ready()) {
            self.finish_take()
        }
        self.recorder = None
    }

    // ---- Agents ----

    pub fn lend(&mut self, open: bool) {
        self.with_deck(|d, h| d.lend(h, open))
    }
    /// Open the music box.
    pub fn carol(&mut self) {
        match self.with_deck(|d, h| Some(MusicBox::open(d, h))) {
            Some(Ok(b)) => self.carols = Some(b),
            Some(Err(e)) => self.say(e),
            None => (),
        }
    }
    fn wind(&mut self) {
        if let Some(mut b) = self.carols.take()
            && self.with_deck(|d, h| b.turn(d, h))
        {
            self.carols = Some(b)
        }
    }
    pub fn dismiss(&mut self) {
        self.with_deck(|d, h| d.dismiss(h))
    }
    fn with_deck<T: Default>(&mut self, f: impl FnOnce(&mut Deck, &mut Self) -> T) -> T {
        let Some(mut deck) = self.deck.take() else { return T::default() };
        let out = f(&mut deck, self);
        self.deck = Some(deck);
        self.version += 1;
        out
    }
}
impl Host for Session {
    fn now(&self) -> u64 {
        millis()
    }
    fn book(&self) -> Arc<Book> {
        self.book.clone()
    }
    fn adopt(&mut self, book: Arc<Book>, undoable: bool) {
        if undoable {
            self.remember()
        }
        self.set(book)
    }
    fn playing(&self) -> bool {
        self.running
    }
    fn song(&self) -> bool {
        self.scene >= 0
    }
    fn position(&self) -> f64 {
        Session::position(self)
    }
    fn start(&mut self) {
        self.play()
    }
    fn audio(&self) -> &'static str {
        match (self.rack.is_some(), self.audio.heard.load(Relaxed)) {
            (false, _) => "off",
            (true, true) => "running",
            (true, false) => "no sound device: the music goes on, but nobody hears it",
        }
    }
    fn level(&self) -> Option<f64> {
        self.rack.as_ref()?;
        let tape = &self.audio.tape;
        let wave = tape.latest(2048);
        let sum: f64 = wave.iter().map(|f| ((f[0] + f[1]) as f64 / 2.).powi(2)).sum();
        Some((10. * (sum / 2048. + 1e-9).log10()).max(-80.))
    }
    fn palettes(&self) -> Vec<String> {
        self.palettes.clone()
    }
    fn palette(&mut self, name: &str) {
        self.colours.ask(name);
        self.version += 1
    }
    fn seed(&self, name: &str) -> Result<Book, String> {
        let low = name.to_lowercase();
        let known = SEEDS.iter().position(|s| *s == low);
        let mut examples: Vec<Book> = examples::examples().into();
        if let Some(i) = known.or_else(|| examples.iter().position(|b| b.title.to_lowercase() == low)) {
            return Ok(examples.swap_remove(i));
        }
        let all = self.library.list();
        match all.iter().find(|e| e.title.to_lowercase() == low) {
            Some(e) => self.library.load(&e.id),
            None => {
                let names: Vec<_> = all.iter().take(20).map(|e| e.title.as_str()).collect();
                let names = if names.is_empty() { "nothing saved yet".into() } else { names.join(", ") };
                Err(format!("No garden called {name}. There is {} and: {names}", SEEDS.join(", ")))
            }
        }
    }
    fn crate_names(&self) -> Vec<String> {
        sleeves::names(&self.library)
    }
    fn disc(&self, name: &str) -> Result<Disc, String> {
        sleeves::named(&self.library, name, self.book.patch.bpm)
    }
    fn save(&mut self, book: &Book) -> Result<(), String> {
        self.version += 1;
        self.library.put(book, None)
    }
    fn back(&mut self, book: &Book) -> Result<(), String> {
        self.library.put(&Book { title: "Antes de los agentes".into(), ..book.clone() }, Some(AGENTS))
    }
}

/// Keeps the music going and the disk up to date, apart from the window.
pub fn clock(shared: Shared, wake: impl Fn() + Send + 'static) {
    let (bell, rings) = std::sync::mpsc::channel::<()>();
    let (desk, library) = (shared.clone(), lock(&shared).library.clone());
    let write = move || {
        let mut warned = false;
        while rings.recv().is_ok() {
            let bad = library.settle().is_err();
            if bad && !warned {
                lock(&desk).say("Guarda una copia .garden. No se pudo escribir el autoguardado.")
            }
            warned = bad
        }
    };
    let _ = thread::Builder::new().name("disk".into()).spawn(write);
    let run = move || {
        let mut seen = 0;
        loop {
            thread::sleep(Duration::from_millis(8));
            let version = {
                let mut s = lock(&shared);
                s.pulse();
                if let Some(book) = s.due(false) {
                    s.library.later(book);
                    let _ = bell.send(());
                }
                s.version
            };
            if version != seen {
                seen = version;
                wake()
            }
        }
    };
    let _ = thread::Builder::new().name("clock".into()).spawn(run);
}
/// The audios that a plan asks for are read before the garden is taken: the
/// music that is sounding must not wait for a long file.
fn warm(shared: &Shared, args: &Value) {
    let Some(actions) = args["actions"].as_array() else { return };
    let (library, bpm) = {
        let s = lock(shared);
        (s.library.clone(), s.book.patch.bpm)
    };
    for a in actions.iter().filter(|a| a["op"] == "disc.load").take(4) {
        if let Some(d) = a["name"].as_str().and_then(|n| sleeves::named(&library, n, bpm).ok()) {
            sleeves::ready(&d);
        }
    }
}
/// What the door calls. Waits happen here, with the garden free.
pub fn ask(shared: Shared) -> Arc<Ask> {
    Arc::new(move |name: &str, args: &Value| {
        let deck_call = |f: &mut dyn FnMut(&mut Deck, &mut Session) -> Result<Answer, String>| {
            let mut s = lock(&shared);
            let mut deck = s.deck.take().ok_or("The garden is closing.")?;
            let out = f(&mut deck, &mut s);
            s.deck = Some(deck);
            s.version += 1;
            out
        };
        warm(&shared, args);
        match deck_call(&mut |d, h| d.call(h, name, args))? {
            Answer::Done(v) => Ok(v),
            Answer::Settle(dj) => {
                thread::sleep(Duration::from_millis(260));
                match deck_call(&mut |d, h| Ok(Answer::Done(d.state(h, Some(&dj)))))? {
                    Answer::Done(v) => Ok(v),
                    _ => unreachable!(),
                }
            }
            Answer::Wait(w) => loop {
                thread::sleep(Duration::from_millis(60));
                let mut s = lock(&shared);
                let Some(mut deck) = s.deck.take() else { return Err("The garden is closing.".into()) };
                let come = deck.ready(&*s, &w);
                s.deck = Some(deck);
                if let Some(v) = come {
                    return Ok(v);
                }
            },
        }
    })
}
/// Work that takes a while happens out of the way.
pub fn aside(shared: &Shared, label: &str, work: impl FnOnce(&Shared) -> Result<String, String> + Send + 'static) {
    {
        let mut s = lock(shared);
        if !s.busy.is_empty() {
            return;
        }
        s.busy = label.into();
        s.version += 1
    }
    let shared = shared.clone();
    thread::spawn(move || {
        let out = work(&shared);
        let mut s = lock(&shared);
        s.busy.clear();
        s.say(out.unwrap_or_else(|e| e))
    });
}
pub fn save_music(shared: &Shared, scenes: Vec<Scene>, as_: Output, loud: bool, path: PathBuf) {
    aside(shared, "Render…", move |shared| {
        let progress = |text: String| {
            let mut s = lock(shared);
            s.busy = text;
            s.version += 1
        };
        let (data, said) = export::make(&scenes, as_, loud, &progress)?;
        save_file(&path, &data)?;
        Ok(said)
    })
}
pub fn save_file(path: &Path, data: &[u8]) -> Result<(), String> {
    crate::library::write(path, data)
}
/// A name to offer for a file.
pub fn file_name(title: &str, bpm: f64, ending: &str) -> String {
    format!("{}-{bpm}bpm.{ending}", title_of(title))
}
