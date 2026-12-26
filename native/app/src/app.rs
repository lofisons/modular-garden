// SPDX-License-Identifier: GPL-3.0-only
//! The window: what it remembers, its clock and its keys. frame.rs draws it.
use crate::tongue::{english, speak, system};
use crate::{
    air,
    controls::{self, Range},
    drums,
    export::Output,
    flora::Flora,
    garden, grow,
    hands::Hands,
    live, manual,
    parts::Menu,
    plates,
    prints::{self, Colours},
    seeds,
    session::{Session, Shared, file_name, lock, save_music},
    shelf, sound,
};
use garden_core::{
    music::Patch,
    project::{Book, Scene},
};
use garden_engine::Played;
use rune::{Key, KeyEvent, TextEdit, Tx};
use std::{
    collections::HashSet,
    sync::{Arc, atomic::Ordering::Relaxed},
    time::{Duration, Instant},
};

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum Page {
    Bloom,
    Garden,
    Drums,
    Plates,
    Sound,
    Grow,
    Seeds,
}
impl Page {
    pub const ALL: [Page; 7] = [Page::Bloom, Page::Garden, Page::Drums, Page::Plates, Page::Sound, Page::Grow, Page::Seeds];
    pub fn name(self) -> &'static str {
        ["Bloom en vivo", "Jardín", "Ritmo", "Platos", "Panel de sonido", "Cultivo", "Sesión"][self as usize]
    }
    pub fn guide(self) -> &'static str {
        [
            "Mantén E y 1. Añade F para una novena y S para una séptima mayor. Conecta Ensamble para sumar instrumentos.",
            "Pulsa Capturar → 6 · 4 · 1 · 5 → Terminar → Tocar. Elige una pista en el mezclador para tocar encima.",
            "Pulsa un paso, ajusta su acento o repártelo con Giro. Z X C V y A S D F tocan los pads.",
            "Gira el disco con la mano para scratchear. A y B lanzan o frenan cada plato. Suelta aquí tus audios.",
            "Conecta dos jacks o arrastra desde una fuente. Clic sube la nota del círculo, Mayús la baja.",
            "Escucha cuatro compases, fija lo que te gusta y pulsa Variar motivo.",
            "Guarda copias independientes. Las escenas se reproducen en orden, de arriba hacia abajo.",
        ][self as usize]
    }
}
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum Modal {
    None,
    Value,
    /// A scene that gets another name.
    Scene(usize),
    /// A garden that comes in a link.
    Link,
    /// A garden that leaves the library.
    Remove(usize),
}
/// What the window knows of the session since it last looked.
pub struct Shown {
    pub book: Arc<Book>,
    pub running: bool,
    pub tick: i64,
    pub position: f64,
    pub scene: i32,
    pub queued: i32,
    pub undo: bool,
    pub redo: bool,
    pub status: String,
    pub busy: String,
    pub bars: i32,
    pub metronome: bool,
    /// Whether a take waits for its first chord, its bar and its last one.
    pub take: Option<(bool, i32, i32)>,
    pub awake: bool,
    pub heard: bool,
    pub parts: [Vec<i32>; 5],
    pub sounding: Vec<Played>,
    pub seconds: f64,
    pub epoch: u64,
    pub version: u64,
    pub desk: shelf::Desk,
    pub colours: Colours,
    pub filming: String,
    /// Seconds since the song began.
    pub elapsed: f64,
    pub chord: Option<String>,
    /// The cutoff and the echo as they sound, modulation included.
    pub sound: Option<(f64, f64)>,
    pub wheels: [f64; 2],
    /// Where each disc is, while it turns.
    pub turning: [Option<f64>; 2],
}
impl Shown {
    pub fn of(g: &Session) -> Self {
        let now = g.now();
        Self {
            book: g.book.clone(),
            running: g.running,
            tick: g.tick,
            position: g.position(),
            scene: g.scene,
            queued: g.queued,
            undo: !g.history.is_empty(),
            redo: !g.redo.is_empty(),
            status: g.status.clone(),
            busy: g.busy.clone(),
            bars: g.bars,
            metronome: g.metronome,
            take: g.recorder.as_ref().map(|r| (r.ready(), 1 + (r.position(now) / 16.) as i32, (r.limit() / 16.) as i32)),
            awake: g.rack.is_some(),
            heard: g.audio.heard.load(Relaxed),
            parts: g.rack.as_ref().map(|r| r.monitor(now)).unwrap_or_default(),
            sounding: g.memory.sounding(now),
            seconds: g.memory.seconds(),
            epoch: g.epoch,
            version: g.version,
            desk: shelf::Desk::of(g),
            colours: g.colours.clone(),
            filming: g.filming.clone(),
            elapsed: if g.running { (now - g.started).max(0.) } else { 0. },
            chord: g.rack.as_ref().and_then(|r| r.active.as_ref()).map(|c| c.name.clone()),
            sound: g.rack.as_ref().map(|r| r.colour()),
            wheels: g.wheels,
            turning: [0, 1].map(|i| g.rack.as_ref().and_then(|r| r.turning(i, now))),
        }
    }
}
pub struct Studio {
    pub shared: Shared,
    pub g: Shown,
    /// What the window is printed with: a palette, its accent and whether the
    /// paper has grain.
    pub finish: String,
    pub accent: String,
    pub paper: bool,
    pub page: Page,
    pub menu: Option<Menu>,
    pub modal: Modal,
    pub field: TextEdit,
    pub typing: Option<(String, Range)>,
    pub held: String,
    /// A run of notches is one step back, once it has been still for a while.
    coasting: Option<Instant>,
    pub flora: Flora,
    /// The five tracks and the two sides of the master.
    pub meters: [f32; 7],
    pub live: live::Live,
    pub garden: garden::Bloom,
    pub drums: drums::Drums,
    pub plates: plates::Plates,
    pub sound: sound::Sound,
    pub grow: grow::Grow,
    pub seeds: seeds::Seeds,
    pub hands: Hands,
    pub air: Option<air::Air>,
    pub sight: air::Sight,
    /// How many pixels there are in a point of the window.
    pub scale: f32,
    /// The open page of the manual, and the exercise at hand: which, and its step.
    pub lesson: Option<usize>,
    pub exercise: Option<(usize, usize)>,
    /// The keys of the computer that are down and mean something here.
    pub keys: HashSet<String>,
    drawn: f64,
}
impl Studio {
    pub fn new(shared: Shared) -> Self {
        let (g, library) = {
            let mut s = lock(&shared);
            s.palettes = prints::names();
            (Shown::of(&s), s.library.clone())
        };
        let saved = std::fs::read_to_string(library.file("ventana.txt")).unwrap_or_default();
        let mut lines = saved.lines();
        let mut print = lines.next().unwrap_or_default().split_whitespace();
        // The three finishes the window had before Silk are palettes of it.
        let finish = match print.next().unwrap_or_default() {
            "warm" => "orchid",
            "cool" => "frosted",
            id => id,
        };
        let known = silk::PALETTES.iter().find(|p| p.id == finish).unwrap_or(&silk::PALETTES[0]);
        let accent = print.next().and_then(|a| known.accents.iter().find(|x| x.id == a)).unwrap_or(&known.accents[0]);
        let kept: Vec<_> = print.collect();
        let paper = kept.contains(&"papel");
        speak(if kept.contains(&"es") { false } else { kept.contains(&"en") || system() });
        let page = lines.next().and_then(|n| Page::ALL.into_iter().find(|p| p.name() == n)).unwrap_or(Page::Bloom);
        let g = {
            let mut now = lock(&shared);
            now.colours = Colours::read(lines);
            Shown { colours: now.colours.clone(), ..g }
        };
        let mut s = Self {
            seeds: seeds::Seeds::new(&g.book, &library),
            hands: Hands::new(&library),
            shared,
            g,
            finish: known.id.into(),
            accent: accent.id.into(),
            paper,
            page,
            menu: None,
            modal: Modal::None,
            field: TextEdit::default(),
            typing: None,
            held: String::new(),
            coasting: None,
            flora: Flora::default(),
            meters: [0.; 7],
            live: Default::default(),
            garden: Default::default(),
            drums: Default::default(),
            plates: Default::default(),
            sound: Default::default(),
            grow: Default::default(),
            air: None,
            sight: Default::default(),
            scale: 1.,
            lesson: None,
            exercise: None,
            keys: HashSet::new(),
            drawn: 0.,
        };
        s.look();
        s
    }
    pub fn keep(&self) {
        let path = lock(&self.shared).library.file("ventana.txt");
        let text = format!("{} {}{} {}\n{}\n{}\n", self.finish, self.accent, if self.paper { " papel" } else { "" }, if english() { "en" } else { "es" }, self.page.name(), self.g.colours.text().join("\n"));
        let _ = std::fs::write(path, text);
    }
    /// Do something with the session, then look at it again.
    pub fn with<T>(&mut self, f: impl FnOnce(&mut Session) -> T) -> T {
        let shared = self.shared.clone();
        let mut g = lock(&shared);
        let out = f(&mut g);
        self.g = Shown::of(&g);
        out
    }
    pub fn change(&mut self, f: impl FnOnce(&mut Patch)) {
        self.with(|g| g.change(f))
    }
    pub fn say(&mut self, text: impl Into<String>) {
        self.with(|g| g.say(text))
    }
    pub fn p(&self) -> &Patch {
        self.g.book.scenes.get(self.g.scene as usize).map_or(&self.g.book.patch, |s| &s.patch)
    }
    pub fn locked(&self) -> bool {
        self.g.scene >= 0
    }
    pub fn coast(&mut self) {
        self.with(|g| g.begin());
        self.coasting = Some(Instant::now())
    }
    pub fn go(&mut self, page: Page) {
        if page == self.page {
            return;
        }
        self.quiet();
        if self.page == Page::Plates {
            self.leave_plates()
        }
        self.with(|g| {
            g.seal();
            g.end()
        });
        self.page = page;
        if page == Page::Plates {
            self.look()
        }
        self.keep()
    }
    /// Every key and pad goes up.
    /// Pitch is the first wheel and modulation the second.
    pub fn wheel(&mut self, which: usize, to: f64) {
        let mut all = self.g.wheels;
        if all[which] != to {
            all[which] = to;
            self.with(|g| g.lean(all))
        }
    }
    pub fn quiet(&mut self) {
        self.wheel(0, 0.);
        self.keys.clear();
        self.live.reset();
        self.sing();
        self.garden.pressed.clear();
        self.with(|g| g.calm(|r, now| r.release_all(now)))
    }
    pub fn silence(&mut self) {
        self.quiet();
        self.with(|g| {
            g.stop();
            g.say("Silencio · Esc")
        })
    }
    pub fn save_wav(&mut self, tx: &mut Tx) {
        let (p, book) = (self.p().clone(), self.g.book.clone());
        let name = file_name(&book.title, p.bpm, "wav");
        let scene = Scene { title: book.title.clone(), patch: p, bars: self.g.bars, repeats: 1 };
        self.export(tx, name, vec![scene], Output::Wav, false)
    }
    pub fn export(&mut self, tx: &mut Tx, name: String, scenes: Vec<Scene>, as_: Output, loud: bool) {
        let kind = match as_ {
            Output::Wav => "Audio WAV",
            Output::Midi => "Archivo MIDI",
            Output::Stems => "Pistas en ZIP",
        };
        self.pick_path(tx, name, kind, as_.ending(), move |s, path| save_music(&s.shared, scenes, as_, loud, path))
    }
    /// Ask where to write a file. The name keeps its ending.
    pub fn pick_path(
        &mut self,
        tx: &mut Tx,
        name: String,
        kind: &str,
        ending: &'static str,
        act: impl FnOnce(&mut Studio, std::path::PathBuf) + 'static,
    ) {
        let options = rune::FileDialogOptions { file_name: Some(name), ..Default::default() }.filter(kind, &[ending]);
        tx.save_file(options, move |s: &mut Studio, answer, tx| {
            tx.instant();
            match answer {
                Ok(Some(mut path)) => {
                    if path.extension().is_none_or(|e| !e.eq_ignore_ascii_case(ending)) {
                        let mut name = path.file_name().unwrap_or_default().to_owned();
                        name.push(format!(".{ending}"));
                        path.set_file_name(name)
                    }
                    act(s, path)
                }
                Ok(None) => (),
                Err(e) => s.say(format!("No se pudo elegir el archivo · {e}")),
            }
        })
    }
}

// ---- The clock of the window ----

pub fn setup(s: &mut Studio, wake: rune::Waker) {
    let bell = wake.clone();
    crate::session::clock(s.shared.clone(), move || bell());
    s.hands.wake = Some(Arc::new(move || wake()));
    let ask = crate::session::ask(s.shared.clone());
    let door = garden_agents::door::open(crate::port(), ask);
    s.with(|g| {
        g.door = door.map_err(|e| format!("No se pudo abrir la puerta de los agentes · {e}"));
        g.version += 1
    })
}
pub fn poll(s: &mut Studio, now: f64, tx: &mut Tx) -> bool {
    if s.hands.look() {
        s.let_go()
    }
    while let Some(m) = s.hands.next() {
        crate::hands::heard(s, m)
    }
    if s.coasting.is_some_and(|t| t.elapsed() > Duration::from_millis(400)) {
        s.coasting = None;
        if s.held.is_empty() {
            s.with(|g| g.end())
        }
    }
    let (before, was) = (s.g.version, s.g.awake);
    s.with(|_| ());
    s.follow();
    // Meters and the flower breathe thirty times a second, not more.
    let moving = s.g.awake || s.air.is_some();
    let due = now - s.drawn >= 0.0325;
    let stir = before != s.g.version || was != s.g.awake;
    if moving && due || stir {
        let dt = (now - s.drawn).clamp(0., 0.23) as f32;
        (s.drawn, s.scale) = (now, tx.scale());
        let tape = lock(&s.shared).audio.tape.clone();
        s.flora.read(&tape, s.g.awake, dt);
        settle(&mut s.meters, &tape, s.g.awake, dt);
        air::film(s)
    }
    tx.wake_at(now + if moving || s.coasting.is_some() { 0.033 } else { 2.6 });
    tx.instant();
    moving && due || stir
}
impl Studio {
    /// What has to follow the session, whoever moved it.
    fn follow(&mut self) {
        if self.live.epoch != self.g.epoch {
            self.live.epoch = self.g.epoch
        }
        if self.live.ran && !self.g.running {
            self.live.reset();
            self.garden.rec = false;
            self.garden.pressed.clear()
        }
        self.live.ran = self.g.running;
        self.sing();
        self.agree();
        self.turn_plates();
        air::agree(self);
        self.trace()
    }
}
/// The five tracks and the two sides of the master, falling slower than they rise.
pub fn settle(meters: &mut [f32; 7], tape: &garden_engine::Tape, awake: bool, dt: f32) {
    let fall = 0.5f32.powf(dt / 0.12);
    let peaks = if awake { tape.peaks() } else { [0.; 5] };
    let wave = if awake { tape.latest(1600) } else { vec![] };
    let side = |c: usize| wave.iter().fold(0f32, |m, f| m.max(f[c].abs()));
    let now = [peaks[0], peaks[1], peaks[2], peaks[3], peaks[4], side(0), side(1)];
    for (m, x) in meters.iter_mut().zip(now) {
        *m = x.max(*m * fall)
    }
}

// ---- Keys ----

pub fn key(s: &mut Studio, ev: &KeyEvent, tx: &mut Tx) -> bool {
    tx.instant();
    if ev.is_command('z') {
        if !s.locked() && s.air.is_none() {
            s.with(|g| g.undo(ev.mods.shift))
        }
        return true;
    }
    match &ev.key {
        Key::Escape if s.modal != Modal::None => s.modal = Modal::None,
        Key::Escape if s.air.is_some() => air::back(s, tx),
        Key::Escape => s.silence(),
        Key::Function(11) => tx.toggle_full_screen(),
        Key::Text(t) if t == " " => {
            if !tx.key_repeat() {
                s.with(|g| g.toggle())
            }
        }
        Key::Text(t) if t == "?" && s.air.is_none() && s.modal == Modal::None => manual::open(s, tx),
        _ if s.air.is_some() || s.lesson.is_some() || s.modal != Modal::None || s.locked() => return false,
        _ if ev.mods.cmd || ev.mods.alt => return false,
        _ => {
            let Some(name) = named(&ev.key) else { return false };
            // A key that is already down only repeats itself.
            if s.keys.contains(&name) {
                return true;
            }
            let meant = press(s, &name, true);
            if meant {
                s.keys.insert(name);
            }
            return meant;
        }
    }
    true
}
fn press(s: &mut Studio, name: &str, down: bool) -> bool {
    match s.page {
        Page::Bloom => live::key(s, name, down),
        Page::Garden => garden::key(s, name, down),
        Page::Drums => drums::key(s, name, down),
        Page::Plates => plates::key(s, name, down),
        Page::Sound => sound::key(s, name, down),
        _ => false,
    }
}
fn named(k: &Key) -> Option<String> {
    Some(match k {
        Key::Text(t) => t.to_lowercase(),
        Key::Backspace => "⌫".into(),
        _ => return None,
    })
}
pub fn key_up(s: &mut Studio, ev: &KeyEvent, tx: &mut Tx) -> bool {
    let Some(name) = named(&ev.key) else { return false };
    if !s.keys.remove(&name) {
        return false;
    }
    press(s, &name, false);
    tx.instant();
    true
}
pub fn answer(s: &mut Studio) {
    let done = match s.modal {
        Modal::Value => controls::accept(s),
        Modal::Scene(i) => {
            let name: String = s.field.text.trim().chars().take(48).collect();
            if !name.is_empty() {
                s.with(|g| g.edit(|b| b.scenes[i].title = name))
            }
            true
        }
        Modal::Link => match crate::links::open(&s.field.text) {
            Ok(book) => {
                s.open_book(Ok(book));
                true
            }
            Err(e) => {
                s.say(e);
                false
            }
        },
        Modal::Remove(i) => {
            seeds::remove(s, i);
            true
        }
        Modal::None => true,
    };
    if done {
        s.modal = Modal::None
    }
}
