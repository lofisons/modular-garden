//! Who plays, what comes next and what has just happened. The garden keeps
//! the clock. An agent decides by phrases and the deck places it on a bar.
use crate::orders::{Action, Dial, Motif, ROWS, TRACKS, clean, factory, mode_id, perform, scale_id, side, turn};
use garden_core::{
    decks::Disc,
    music::{NOTES, Patch},
    project::{self, Book},
    roots,
};
use serde_json::{Map, Value, json};
use std::{collections::HashMap, sync::Arc};

pub const PHRASE: i64 = 4;
pub const LONGEST_WAIT: u64 = 45;
const MAX_ACTIONS: usize = 8;
const MAX_PLANS: usize = 12;
const MAX_MOTIFS: usize = 24;
const HORIZON: i64 = 128;
const IDLE: u64 = 10 * 60_000;

/// The instrument, as the deck needs it.
pub trait Host {
    /// Milliseconds since 1970.
    fn now(&self) -> u64;
    fn book(&self) -> Arc<Book>;
    /// Take a book that already sounds.
    fn adopt(&mut self, book: Arc<Book>, undoable: bool);
    fn playing(&self) -> bool;
    /// A person is playing the song of the book from start to end.
    fn song(&self) -> bool;
    /// Sixteenths since the jam started, or 0.
    fn position(&self) -> f64;
    fn start(&mut self);
    /// `running`, or why nothing is heard.
    fn audio(&self) -> &'static str;
    /// Short-term level of the master in dBFS.
    fn level(&self) -> Option<f64>;
    fn palettes(&self) -> Vec<String>;
    fn palette(&mut self, name: &str);
    fn seed(&self, name: &str) -> Result<Book, String>;
    /// The names in the person's crate, and one of its discs.
    fn crate_names(&self) -> Vec<String>;
    fn disc(&self, name: &str) -> Result<Disc, String>;
    fn save(&mut self, book: &Book) -> Result<(), String>;
    /// Keep what the person was playing before the first set.
    fn back(&mut self, book: &Book) -> Result<(), String>;
}
#[derive(Clone, Debug)]
pub struct Entry {
    pub dj: String,
    pub bar: i64,
    pub say: String,
    pub at: u64,
    /// What did not happen, for the agent and the desk. Never on air.
    pub failed: bool,
}
pub struct Plan {
    pub id: String,
    pub dj: String,
    pub bar: i64,
    pub actions: Vec<Action>,
    seeds: HashMap<String, Book>,
    discs: HashMap<String, Disc>,
    revision: Option<i64>,
}
struct Ramp {
    dial: Dial,
    to: f64,
    bars: f64,
    from: f64,
    start: i64,
    last: f64,
}
#[derive(Clone)]
pub struct Seat {
    pub dj: String,
    since: u64,
    seen: u64,
}
/// What a call leaves for whoever holds the line. Nobody waits inside the deck.
pub enum Answer {
    Done(Value),
    /// The music has just been asked for: look again in a moment.
    Settle(String),
    Wait(Wait),
}
pub struct Wait {
    dj: Option<String>,
    until: Option<i64>,
    end: u64,
}
type Call<T> = Result<T, String>;

pub struct Deck {
    /// A person can close the door for changes. Reading stays possible.
    pub open: bool,
    pub on_air: Option<Seat>,
    pub queue: Vec<Seat>,
    pub plans: Vec<Plan>,
    pub log: Vec<Entry>,
    /// Changes made by a person since the window opened.
    pub revision: i64,
    last_touch: Option<u64>,
    ramps: Vec<Ramp>,
    motifs: Vec<(String, Motif)>,
    ours: Arc<Book>,
    chord_start: i64,
    last_step: i64,
    count: usize,
    levels: Vec<f64>,
    backed: bool,
}
impl Deck {
    pub fn new(book: Arc<Book>) -> Self {
        Self {
            open: true,
            on_air: None,
            queue: vec![],
            plans: vec![],
            log: vec![],
            revision: 0,
            last_touch: None,
            ramps: vec![],
            motifs: vec![],
            ours: book,
            chord_start: 0,
            last_step: -1,
            count: 0,
            levels: vec![],
            backed: false,
        }
    }

    // ---- The clock ----

    /// On every beat, just before its notes are planned.
    pub fn beat(&mut self, h: &mut dyn Host, step: i64) -> bool {
        if step < self.last_step {
            self.restarted(h)
        }
        self.last_step = step;
        self.see(h);
        // The average of two bars. One beat alone may fall on a silence.
        if let Some(l) = h.level() {
            if self.levels.len() > 7 {
                self.levels.remove(0);
            }
            self.levels.push(10f64.powf(l / 10.))
        }
        if !self.open {
            return false;
        }
        let before = h.book();
        let (mut book, mut undoable) = (before.clone(), false);
        if step % 16 == 0 {
            let bar = step / 16;
            let (due, later) = std::mem::take(&mut self.plans).into_iter().partition(|p| p.bar <= bar);
            self.plans = later;
            let due: Vec<Plan> = due;
            for plan in due {
                match self.apply(h, &plan, &book, bar, step) {
                    Ok(next) => {
                        if next != *book {
                            book = Arc::new(next);
                            undoable = true
                        }
                    }
                    Err(why) => self.note(h, &plan.dj, bar, format!("{}: {why}", plan.id), true),
                }
            }
        }
        if let Some(next) = self.glide(&book, step) {
            book = Arc::new(next)
        }
        if Arc::ptr_eq(&book, &before) {
            return false;
        }
        self.ours = book.clone();
        h.adopt(book, undoable);
        true
    }
    /// All of a plan or nothing of it.
    fn apply(&mut self, h: &mut dyn Host, plan: &Plan, from: &Book, bar: i64, step: i64) -> Call<Book> {
        if plan.bar < bar {
            return Err("late, its bar had passed".into());
        }
        if plan.revision.is_some_and(|r| r != self.revision) {
            return Err("a person changed the garden since you read it".into());
        }
        let mut book = from.clone();
        let mut start = self.chord_start;
        let mut ramps: Vec<Ramp> = vec![];
        let (mut moved, mut said, mut kept, mut palette) = (vec![], vec![], vec![], None);
        for action in &plan.actions {
            free(&book.patch, action)?;
            let now = perform(&book.patch, action, bar)?;
            if let Some(p) = now.patch {
                book.patch = p
            }
            if let Some((i, name)) = now.disc {
                let disc = plan.discs.get(&name).cloned().ok_or("that disc is gone")?;
                side(&mut book.patch, i).clip = Some(disc)
            }
            if let Some(name) = now.seed {
                book = plan.seeds.get(&name).cloned().ok_or("that seed is gone")?;
                if let Some(g) = &mut book.patch.garden {
                    g.chords = turn(&g.chords, bar)
                }
            }
            if let Some((name, parts)) = now.recall {
                let motif = kept
                    .iter()
                    .chain(&self.motifs)
                    .find(|(n, _): &&(String, Motif)| *n == name)
                    .ok_or_else(|| format!("no motif called {name}"))?;
                motif.1.recall(&mut book.patch, &parts, bar);
                project::check(&book.patch)?
            }
            if let Some(t) = now.title {
                book.title = t
            }
            palette = now.palette.or(palette);
            if action.moves_harmony() {
                start = bar
            }
            if let Some(name) = now.keep {
                kept.push((name, Motif::keep(&book.patch, start)))
            }
            for g in now.glides {
                let from = g.dial.read(&book.patch);
                ramps.retain(|r| r.dial != g.dial);
                if g.bars > 0. {
                    ramps.push(Ramp { dial: g.dial, to: g.to, bars: g.bars, from, last: from, start: step })
                } else {
                    g.dial.write(&mut book.patch, g.to)
                }
                moved.push(g.dial)
            }
            said.push(now.say)
        }
        self.chord_start = start;
        if plan.actions.iter().any(|a| a.op == "seed.load") {
            self.ramps.clear()
        }
        self.ramps.retain(|r| !moved.contains(&r.dial));
        self.ramps.extend(ramps);
        for (name, motif) in kept {
            self.motifs.retain(|m| m.0 != name);
            self.motifs.push((name, motif));
            if self.motifs.len() > MAX_MOTIFS {
                self.motifs.remove(0);
            }
        }
        if let Some(name) = palette {
            h.palette(&name)
        }
        for s in said {
            self.note(h, &plan.dj, bar, s, false)
        }
        Ok(book)
    }
    fn glide(&mut self, book: &Book, step: i64) -> Option<Book> {
        let mut next: Option<Book> = None;
        self.ramps.retain_mut(|r| {
            let now = r.dial.read(&next.as_ref().unwrap_or(book).patch);
            // The fader is no longer where we left it. Somebody has it in the hand.
            if (now - r.last).abs() > 1e-6 {
                return false;
            }
            let f = ((step - r.start) as f64 / (r.bars * 16.)).min(1.);
            let v = if r.dial == Dial::Cutoff {
                r.from * (r.to / r.from).powf(f)
            } else {
                r.from + (r.to - r.from) * f
            };
            r.last = if f == 1. { r.to } else { roots::round(v * 100.) / 100. };
            if r.last != now {
                r.dial.write(&mut next.get_or_insert_with(|| book.clone()).patch, r.last)
            }
            f < 1.
        });
        next
    }
    /// Notice what a person changed.
    pub fn see(&mut self, h: &dyn Host) {
        let book = h.book();
        if Arc::ptr_eq(&book, &self.ours) {
            return;
        }
        if book.patch.roots().chords != self.ours.patch.roots().chords {
            self.chord_start = 0
        }
        self.ours = book;
        self.revision += 1;
        self.last_touch = Some(h.now())
    }
    /// Bars start again from one: what was promised for later has no place.
    pub fn restarted(&mut self, h: &dyn Host) {
        self.drop_plans(h, 0, "the count started again");
        self.levels.clear();
        self.last_step = -1
    }
    fn drop_plans(&mut self, h: &dyn Host, bar: i64, why: &str) {
        for p in std::mem::take(&mut self.plans) {
            self.note(h, &p.dj, bar, format!("{}: {why}", p.id), true)
        }
        self.ramps.clear()
    }
    /// A person takes the garden back, or lends it again.
    pub fn lend(&mut self, h: &dyn Host, open: bool) {
        self.open = open;
        if !open {
            self.drop_plans(h, bar_of(h), "a person took control")
        }
    }
    pub fn dismiss(&mut self, h: &dyn Host) {
        if let Some(s) = self.on_air.clone() {
            self.leave(h, &s.dj, None)
        }
    }

    // ---- The door ----

    pub fn call(&mut self, h: &mut dyn Host, name: &str, args: &Value) -> Call<Answer> {
        use Answer::*;
        self.see(h);
        let dj = &args["dj"];
        match name {
            "get_garden" => {
                let who = stage_name(dj, true)?;
                return Ok(Done(self.state(h, who.as_deref())));
            }
            "take_decks" => {
                let who = stage_name(dj, false)?.unwrap_or_default();
                return self.take(h, &who).map(Done);
            }
            "wait" => {
                let until = whole(args, "untilBar")?;
                let end = h.now() + LONGEST_WAIT * 1000;
                return Ok(Wait(self::Wait { dj: stage_name(dj, true)?, until, end }));
            }
            _ => (),
        }
        let who = stage_name(dj, false)?.unwrap_or_default();
        if name == "hand_over" {
            return self.pass(h, &who, &args["to"]).map(Done);
        }
        if !self.open || h.song() {
            return Err("A person has the garden now. You can still read it with get_garden. Wait until open is true.".into());
        }
        match &mut self.on_air {
            Some(s) if s.dj == who => s.seen = h.now(),
            other => {
                let on = other.as_ref().map_or("Nobody is".into(), |s| format!("{} is", s.dj));
                return Err(format!("{on} on the decks. Call take_decks first."));
            }
        }
        match name {
            "start_music" => {
                if h.playing() {
                    return Ok(Done(self.state(h, Some(&who))));
                }
                h.start();
                Ok(Settle(who))
            }
            "plan" => self.plan(h, &who, args).map(Done),
            "cancel_plan" => {
                let before = self.plans.len();
                let id = args["id"].as_str();
                self.plans.retain(|p| p.dj != who || id.is_some_and(|id| p.id != id));
                Ok(Done(json!({"cancelled": before - self.plans.len()})))
            }
            "harvest" => {
                let title: String =
                    clean(args["title"].as_str().unwrap_or("")).chars().take(64).collect();
                if title.is_empty() {
                    return Err("title: expected a name for the saved garden".into());
                }
                let patch = h.book().patch.clone();
                h.save(&Book { title: title.clone(), patch, scenes: vec![], repeat: false })?;
                self.note(h, &who, bar_of(h), format!("cosecha «{title}»"), false);
                Ok(Done(json!({"saved": title})))
            }
            _ => Err(format!("Unknown tool {name}")),
        }
    }
    /// Whether whoever waits has something to hear.
    pub fn ready(&mut self, h: &dyn Host, w: &Wait) -> Option<Value> {
        let now = h.now();
        for s in self.on_air.iter_mut().chain(&mut self.queue) {
            if Some(&s.dj) == w.dj.as_ref() {
                s.seen = now
            }
        }
        let come = match w.until {
            Some(bar) => bar_of(h) + 1 >= bar || !h.playing(),
            None => self.open && w.dj.is_some() && self.on_air.as_ref().map(|s| &s.dj) == w.dj.as_ref(),
        };
        (come || now >= w.end).then(|| self.state(h, w.dj.as_deref()))
    }
    fn take(&mut self, h: &mut dyn Host, dj: &str) -> Call<Value> {
        let now = h.now();
        let idle = |s: &Seat| now.saturating_sub(s.seen) > IDLE;
        self.queue.retain(|q| !idle(q) || q.dj == dj);
        if let Some(s) = self.on_air.clone().filter(|s| s.dj != dj && idle(s)) {
            self.leave(h, &s.dj, Some(dj))
        }
        match &mut self.on_air {
            Some(s) if s.dj == dj => s.seen = now,
            Some(_) => match self.queue.iter_mut().find(|q| q.dj == dj) {
                Some(q) => q.seen = now,
                None => {
                    // A name is free. A crowd of them is not.
                    if self.queue.len() >= 16 {
                        return Err("The queue is full. Try again later.".into());
                    }
                    self.queue.push(Seat { dj: dj.into(), since: now, seen: now })
                }
            },
            None => {
                if !self.backed {
                    // What the person was playing stays in their library.
                    let book = h.book();
                    h.back(&book)?;
                    self.backed = true
                }
                self.seat(h, dj)
            }
        }
        Ok(self.state(h, Some(dj)))
    }
    fn seat(&mut self, h: &dyn Host, dj: &str) {
        self.queue.retain(|q| q.dj != dj);
        let now = h.now();
        self.on_air = Some(Seat { dj: dj.into(), since: now, seen: now });
        self.note(h, dj, bar_of(h), "a los platos".into(), false)
    }
    /// What a DJ leaves gliding or promised still belongs to the handover.
    fn leave(&mut self, h: &dyn Host, dj: &str, to: Option<&str>) {
        if self.on_air.as_ref().is_none_or(|s| s.dj != dj) {
            return;
        }
        self.on_air = None;
        if let Some(next) = to.map(str::to_owned).or_else(|| self.queue.first().map(|q| q.dj.clone())) {
            self.seat(h, &next)
        }
    }
    fn pass(&mut self, h: &dyn Host, dj: &str, to: &Value) -> Call<Value> {
        if self.on_air.as_ref().is_none_or(|s| s.dj != dj) {
            self.queue.retain(|q| q.dj != dj);
            return Ok(self.state(h, Some(dj)));
        }
        let next = stage_name(to, true)?;
        if let Some(n) = &next
            && !self.queue.iter().any(|q| q.dj == *n)
        {
            let all: Vec<_> = self.queue.iter().map(|q| q.dj.as_str()).collect();
            let all = if all.is_empty() { "nobody".into() } else { all.join(", ") };
            return Err(format!("{n} is not waiting. In the queue: {all}."));
        }
        self.leave(h, dj, next.as_deref());
        Ok(self.state(h, Some(dj)))
    }
    fn plan(&mut self, h: &mut dyn Host, dj: &str, args: &Value) -> Call<Value> {
        let list = args["actions"].as_array().filter(|l| (1..=MAX_ACTIONS).contains(&l.len()));
        let list = list.ok_or(format!("actions: expected 1 to {MAX_ACTIONS}"))?;
        let list = list
            .iter()
            .enumerate()
            .map(|(i, a)| Action::read(a, &format!("actions[{i}]")))
            .collect::<Call<Vec<_>>>()?;
        let revision = whole(args, "expectedRevision")?;
        if revision.is_some_and(|r| r != self.revision) {
            return Err(format!("A person changed the garden (revision {}). Read it again.", self.revision));
        }
        let running = h.playing();
        let here = bar_of(h);
        // Notes are planned a little ahead of the ear.
        let soonest = if running { here.max(self.last_step.div_euclid(16)) + 1 } else { 0 };
        let mut bar = if running { up(soonest) } else { 0 };
        if let Some(at) = whole(args, "atBar")? {
            bar = at - 1;
            if bar < soonest {
                return Err(format!("atBar: the soonest is {}, now is {}", soonest + 1, here + 1));
            }
            if bar > soonest + HORIZON {
                return Err(format!("atBar: plan at most {HORIZON} bars ahead"));
            }
        }
        if self.plans.len() >= MAX_PLANS {
            return Err(format!("{MAX_PLANS} plans are waiting. Let some of them sound."));
        }
        if self.plans.iter().any(|p| p.bar == bar) {
            return Err(format!("Bar {} already has a plan. Cancel it or choose another bar.", bar + 1));
        }
        let given: String = clean(args["id"].as_str().unwrap_or("")).chars().take(32).collect();
        if !given.is_empty() && self.plans.iter().any(|p| p.id == given) {
            return Err(format!("id: {given} is already waiting"));
        }
        let book = h.book();
        let mut discs = HashMap::new();
        for a in list.iter().filter(|a| a.op == "disc.load" && factory(a.word("name")).is_none()) {
            let name = a.word("name").to_owned();
            discs.insert(name.clone(), h.disc(&name)?);
        }
        // Say now what would fail later. A seed changes everything after it.
        let mut trial = book.patch.clone();
        for a in list.iter().take_while(|a| a.op != "seed.load") {
            free(&trial, a)?;
            let step = perform(&trial, a, bar)?;
            trial = step.patch.unwrap_or(trial);
            if let Some((i, name)) = step.disc {
                side(&mut trial, i).clip = discs.get(&name).cloned()
            }
        }
        let mut seeds = HashMap::new();
        for a in &list {
            free(&book.patch, a)?;
            if a.op == "seed.load" {
                let name = a.word("name").to_owned();
                seeds.insert(name.clone(), h.seed(&name)?);
            }
            if a.op == "palette.set" {
                let name = a.word("name").to_lowercase();
                let all = h.palettes();
                if !all.iter().any(|p| p == name.split(':').next().unwrap_or("")) {
                    return Err(format!("palette: {}", all.join(", ")));
                }
            }
        }
        let id = if given.is_empty() {
            self.count += 1;
            format!("p{}", self.count)
        } else {
            given
        };
        let answer = json!({
            "accepted": id,
            "atBar": bar + 1,
            "now": here + 1,
            "inSeconds": if running { tidy(json!(seconds_to(h, bar))) } else { "when the music starts".into() },
        });
        self.plans.push(Plan { id, dj: dj.into(), bar, actions: list, seeds, discs, revision });
        self.plans.sort_by_key(|p| p.bar);
        Ok(answer)
    }
    fn note(&mut self, h: &dyn Host, dj: &str, bar: i64, say: String, failed: bool) {
        if self.log.len() > 59 {
            self.log.remove(0);
        }
        self.log.push(Entry { dj: dj.into(), bar, say, at: h.now(), failed })
    }

    // ---- What it tells ----

    pub fn state(&self, h: &dyn Host, dj: Option<&str>) -> Value {
        let book = h.book();
        let p = &book.patch;
        let g = p.roots();
        let (playing, bar, now) = (h.playing(), bar_of(h), h.now());
        let next = up(bar + 1);
        let chords = turn(&g.chords, -self.chord_start);
        let on = self.on_air.as_ref();
        let mut decks = Map::new();
        decks.insert("dj".into(), json!(on.map(|s| &s.dj)));
        if let Some(dj) = dj {
            decks.insert("yours".into(), json!(on.is_some_and(|s| s.dj == dj)));
        }
        decks.insert("minutes".into(), json!(on.map_or(0, |s| now.saturating_sub(s.since) / 60000)));
        decks.insert("waiting".into(), json!(self.queue.iter().map(|q| &q.dj).collect::<Vec<_>>()));
        let level = (playing && !self.levels.is_empty()).then(|| {
            roots::round(10. * (self.levels.iter().sum::<f64>() / self.levels.len() as f64).log10())
        });
        let size = p.kit.as_ref().map_or(8, |k| k.size);
        let mut drums = Map::new();
        for (i, name) in ROWS.iter().enumerate() {
            let row = p.kit.as_ref().map(|k| &k.rows[i]);
            let text: String = (0..size)
                .map(|s| match row {
                    None if p.drums.get(i).is_some_and(|m| m & (1 << s) != 0) => 'x',
                    None => '.',
                    Some(r) => match r.steps.get(&s).map_or(0., |x| x.level) {
                        0. => '.',
                        v if v > 0.9 => 'X',
                        v if v > 0.55 => 'x',
                        _ => 'o',
                    },
                })
                .collect();
            if text.contains(['x', 'X', 'o']) {
                let mute = if row.is_some_and(|r| r.mute) { "muted " } else { "" };
                drums.insert((*name).into(), format!("{mute}{text}").into());
            }
        }
        let tracks: Vec<_> = TRACKS
            .iter()
            .enumerate()
            .map(|(i, name)| {
                let t = &g.tracks[i];
                json!({
                    "track": name,
                    "mode": mode_id(t.mode),
                    "sound": if i == 3 { "kit" } else { p.timbre(i).name() },
                    "level": if t.mute { 0. } else { roots::round(p.level(i)) },
                    "pan": t.pan,
                })
            })
            .collect();
        let mut garden = json!({
            "title": book.title,
            "key": format!("{} {}", NOTES[p.root as usize], scale_id(p.scale)),
            "chords": if g.use_take { "a recorded take".into() } else { json!(chords.iter().map(|c| &c.name).collect::<Vec<_>>()) },
            "chordNow": (!chords.is_empty()).then(|| (bar - self.chord_start).rem_euclid(chords.len() as i64) + 1),
            "melody": p.steps,
            "tracks": tracks,
            "drums": drums,
            "filter": {"cutoff": roots::round(p.cutoff), "q": p.q},
            "space": {"echo": roots::round(p.echo), "room": roots::round(p.room)},
        });
        let plates = p.decks.clone().unwrap_or_default();
        let two = |x: f64| roots::round(x * 100.) / 100.;
        garden["turntables"] = json!({"cross": roots::round(plates.cross)});
        for (name, s) in ["a", "b"].into_iter().zip(&plates.sides) {
            let mut v = json!({"disc": s.clip.as_ref().map(|d| &d.name)});
            if let Some(d) = &s.clip {
                v["bpm"] = json!(roots::round(d.bpm() * 10.) / 10.);
                v["beats"] = json!(d.beats);
                v["from"] = json!(two(d.from));
                v["to"] = json!(two(d.to));
                v["seconds"] = json!(two(d.n as f64 / d.rate as f64))
            }
            v["on"] = json!(s.on);
            v["level"] = json!(roots::round(s.level));
            v["tone"] = json!(roots::round(s.tone));
            v["echo"] = json!(roots::round(s.echo));
            v["speed"] = if s.sync { "in time".into() } else { json!(s.speed) };
            garden["turntables"][name] = v
        }
        if p.print.is_some() {
            garden["harvestedNotes"] = "playing instead of the pattern".into()
        }
        if let Some(growth) = &p.growth {
            let mut v = serde_json::to_value(growth).unwrap_or_default();
            if let Some(o) = v.as_object_mut() {
                o.remove("locks");
            }
            garden["growth"] = v
        }
        tidy(json!({
            "open": self.open && !h.song(),
            "decks": decks,
            "transport": {
                "playing": playing,
                "sound": h.audio(),
                "bar": bar + 1,
                "bpm": roots::round(p.bpm * 10.) / 10.,
                "nextPhrase": {"bar": next + 1, "inSeconds": playing.then(|| seconds_to(h, next))},
                "levelDb": level,
            },
            "person": {
                "revision": self.revision,
                "secondsSinceLastTouch": self.last_touch.map(|t| (now.saturating_sub(t) + 500) / 1000),
                "fixedTracks": (0..5).filter(|i| p.locked(*i)).map(|i| TRACKS[i]).collect::<Vec<_>>(),
            },
            "garden": garden,
            "gliding": self.ramps.iter().map(|r| json!({
                "what": r.dial.name(),
                "to": r.to,
                "endsAtBar": r.start as f64 / 16. + r.bars + 1.,
            })).collect::<Vec<_>>(),
            "plans": self.plans.iter().map(|x| json!({
                "id": x.id,
                "dj": x.dj,
                "atBar": x.bar + 1,
                "orders": x.actions.iter().map(|a| &a.op).collect::<Vec<_>>(),
            })).collect::<Vec<_>>(),
            "motifs": self.motifs.iter().map(|m| &m.0).collect::<Vec<_>>(),
            "crate": h.crate_names().into_iter().take(80).collect::<Vec<_>>(),
            "recent": self.log.iter().rev().take(10).rev().map(|e| {
                format!("{} · {} · {}{}", e.bar + 1, e.dj, if e.failed { "NOT DONE " } else { "" }, e.say)
            }).collect::<Vec<_>>(),
        }))
    }
}
fn up(bar: i64) -> i64 {
    bar.div_euclid(PHRASE) * PHRASE + if bar.rem_euclid(PHRASE) == 0 { 0 } else { PHRASE }
}
pub fn bar_of(h: &dyn Host) -> i64 {
    if h.playing() { ((h.position() / 16.).floor() as i64).max(0) } else { 0 }
}
fn seconds_to(h: &dyn Host, bar: i64) -> f64 {
    let left = (bar as f64 * 16. - h.position()) * 150. / h.book().patch.bpm;
    (roots::round(left) / 10.).max(0.)
}
fn whole(args: &Value, key: &str) -> Call<Option<i64>> {
    match &args[key] {
        Value::Null => Ok(None),
        v => match v.as_f64().filter(|x| x.fract() == 0. && x.abs() < 1e9) {
            Some(x) => Ok(Some(x as i64)),
            None => Err(format!("{key}: expected a whole number")),
        },
    }
}
fn stage_name(v: &Value, optional: bool) -> Call<Option<String>> {
    if v.is_null() && optional {
        return Ok(None);
    }
    let s = clean(v.as_str().unwrap_or(""));
    if s.is_empty() || s.chars().count() > 24 {
        return Err("dj: expected your stage name, up to 24 characters".into());
    }
    Ok(Some(s))
}
fn free(p: &Patch, a: &Action) -> Call<()> {
    let fixed: Vec<_> = a.touches().into_iter().filter(|i| p.locked(*i)).map(|i| TRACKS[i]).collect();
    if fixed.is_empty() { Ok(()) } else { Err(format!("{}: a person fixed {}", a.op, fixed.join(", "))) }
}
/// 78 rather than 78.0.
pub fn tidy(v: Value) -> Value {
    match v {
        Value::Number(n) => match n.as_f64() {
            Some(x) if n.is_f64() && x.fract() == 0. && x.abs() < 1e15 => json!(x as i64),
            _ => Value::Number(n),
        },
        Value::Array(l) => l.into_iter().map(tidy).collect(),
        Value::Object(o) => o.into_iter().map(|(k, v)| (k, tidy(v))).collect(),
        v => v,
    }
}
