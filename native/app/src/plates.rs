// SPDX-License-Identifier: GPL-3.0-only
//! Platos: two turntables under the hand, the crate and the editor of a disc.
use crate::{
    app::*,
    controls::{self, Range, Travel, dial},
    frame::{GAP, pick_in},
    kana::katakana,
    kit::*,
    parts::*,
    pieces::aside,
    session::{Session, Shared, lock},
    sleeves::{self, KINDS, Sleeve},
};
use garden_core::{
    decks::{Decks, Disc, Mix, NAMES, Side, Tool, to_pad, to_pads, work},
    rhythm::{Clip, INSTRUMENTS},
};
use garden_engine::platter::pressed;
use crate::tongue::{Told, own, text, tr};
use rune::{Color, Drag, El, LineCap, Phase, ScrollSpec, Shape, TextAnchor, TextPath, TextStyle, Tx, canvas, el, row};
use std::{
    cell::RefCell,
    collections::HashMap,
    f32::consts::{FRAC_PI_2, TAU},
    path::{Path, PathBuf},
    sync::{
        Arc,
        atomic::{AtomicBool, AtomicU64, Ordering::Relaxed},
    },
    time::{Duration, Instant},
};

/// Seconds of the disc in one turn of it.
const TURN: f32 = 1.8;
const HUES: [usize; 2] = [0, 2];
const LOCKED: &str = "Detén la canción para editar el jardín.";

#[derive(Clone, Copy)]
struct Hand {
    side: usize,
    angle: f32,
    time: f64,
    on: bool,
}
/// What the threads that read files leave for the window.
#[derive(Clone, Default)]
struct Desk {
    busy: Arc<AtomicBool>,
    /// The crate has changed.
    stale: Arc<AtomicBool>,
    /// Which disc is being tried by ear. An older request gives up.
    ear: Arc<AtomicU64>,
}
#[derive(Default)]
pub struct Plates {
    pub chosen: usize,
    pub picked: Option<String>,
    pub sleeves: Vec<Sleeve>,
    hearing: Option<(String, Instant)>,
    pad: usize,
    hand: Option<Hand>,
    mark: Option<(bool, f64)>,
    /// Where each disc is. When it stops, it stays there.
    at: [f64; 2],
    desk: Desk,
    lines: Lines,
}
/// The drawings of the discs that are on a side, by their audio and size.
type Peaks = Arc<Vec<[f32; 2]>>;
type Lines = RefCell<HashMap<(String, usize), Peaks>>;

impl Studio {
    fn decks(&self) -> Decks {
        self.p().decks.clone().unwrap_or_default()
    }
    fn set_side(&mut self, i: usize, f: impl FnOnce(&mut Side)) {
        self.change(|p| f(&mut p.decks.get_or_insert_default().sides[i]))
    }
    fn set_disc(&mut self, f: impl FnOnce(&mut Disc)) {
        let i = self.plates.chosen;
        self.set_side(i, |s| {
            if let Some(d) = &mut s.clip {
                f(d)
            }
        })
    }
    pub fn spin(&mut self, i: usize) {
        let side = &self.decks().sides[i];
        if side.clip.is_none() {
            return self.say("Pon un disco en ese plato. Está en la caja.");
        }
        let on = !side.on;
        self.plates.chosen = i;
        self.change(|p| {
            let d = p.decks.get_or_insert_default();
            if on { d.mix.get_or_insert(Mix::Decks); }
            d.sides[i].on = on;
        });
        if on && !self.g.running {
            self.with(|g| g.play())
        }
    }
    fn breakfast(&mut self) {
        if self.locked() { return self.say(LOCKED); }
        let mut jam = Decks { mix: Some(Mix::Decks), ..Default::default() };
        for (side, name) in jam.sides.iter_mut().zip(["Tostador", "Cafetera"]) {
            let Some(clip) = garden_core::bank::disc(name) else { return self.say("No se pudo abrir la caja de audios.") };
            side.clip = Some(clip);
            side.on = true;
        }
        self.hear(None);
        self.plates.chosen = 1;
        self.change(|p| {
            p.bpm = 82.;
            p.decks = Some(jam)
        });
        self.with(|g| g.play());
        self.say("A · Batería   B · Teclas → Corta B en 8 pads")
    }
    fn free_side(&self) -> usize {
        let d = self.decks();
        d.sides.iter().position(|s| s.clip.is_none()).unwrap_or(if d.sides[0].on && !d.sides[1].on { 1 } else { 0 })
    }
    /// Work with a file happens apart, one at a time.
    fn fetch(&mut self, job: impl FnOnce(&Shared, &Desk) -> Result<String, String> + Send + 'static) {
        if self.plates.desk.busy.swap(true, Relaxed) {
            return self.say("Todavía estoy leyendo el audio anterior.");
        }
        self.say("Leyendo…");
        let (shared, desk) = (self.shared.clone(), self.plates.desk.clone());
        std::thread::spawn(move || {
            let said = job(&shared, &desk).unwrap_or_else(|e| e);
            desk.busy.store(false, Relaxed);
            lock(&shared).say(said)
        });
    }
    /// From the crate to a side.
    pub fn lay(&mut self, id: String, i: usize) {
        self.hear(None);
        self.plates.chosen = i;
        self.fetch(move |shared, _| {
            let (library, bpm) = open(shared)?;
            let d = sleeves::take(&library, &id, bpm)?;
            sleeves::ready(&d);
            put(&mut lock(shared), i, d)
        })
    }
    /// From any file, which stays in the crate as well.
    pub fn bring(&mut self, path: &Path, side: Option<usize>) {
        let (i, path) = (side.unwrap_or_else(|| self.free_side()), path.to_owned());
        self.plates.chosen = i;
        self.fetch(move |shared, desk| {
            let (library, bpm) = open(shared)?;
            let d = sleeves::read(&path, bpm)?;
            let kept = sleeves::keep(&library, &d);
            desk.stale.store(true, Relaxed);
            let said = put(&mut lock(shared), i, d)?;
            kept.map(|_| said)
        })
    }
    /// By ear, before it goes on a side.
    fn hear(&mut self, id: Option<String>) {
        let turn = self.plates.desk.ear.fetch_add(1, Relaxed) + 1;
        let Some(id) = id else {
            if self.plates.hearing.take().is_some() {
                self.with(|g| g.calm(|r, now| r.hear(None, now)))
            }
            return;
        };
        let long = self.plates.sleeves.iter().find(|s| s.id == id).map_or(0., |s| s.seconds);
        let long = if long > 0. { long } else { 90. };
        self.plates.hearing = Some((id.clone(), Instant::now() + Duration::from_secs_f64(long)));
        let (shared, desk) = (self.shared.clone(), self.plates.desk.clone());
        std::thread::spawn(move || {
            let (library, bpm) = {
                let g = lock(&shared);
                (g.library.clone(), g.book.patch.bpm)
            };
            let d = sleeves::take(&library, &id, bpm);
            let d = d.inspect(|d| _ = sleeves::ready(d));
            let mut g = lock(&shared);
            if desk.ear.load(Relaxed) == turn {
                match d {
                    Ok(d) => g.touch(|r, now| r.hear(Some(&d), now)),
                    Err(e) => g.say(e),
                }
            }
        });
    }
    fn use_tool(&mut self, tool: Tool) {
        let i = self.plates.chosen;
        let Some(d) = self.decks().sides[i].clip.clone() else { return };
        // The work is done here, with the garden free.
        match work(&d, tool).filter(sleeves::ready) {
            Some(d) => self.set_side(i, |s| s.clip = Some(d)),
            None => self.say("Ese disco no se puede leer."),
        }
    }
    fn sample(&mut self, whole: Option<usize>) {
        if self.locked() { return self.say(LOCKED); }
        let chosen = self.plates.chosen;
        let Some(d) = self.decks().sides[chosen].clip.clone() else { return };
        let (from, clips): (usize, Option<Vec<Clip>>) = match whole {
            Some(pad) => (pad, to_pad(&d).map(|c| vec![c])),
            None => (0, to_pads(&d, 8)),
        };
        let Some(clips) = clips else { return self.say("Ese disco no se puede leer.") };
        self.change(|p| {
            if whole.is_none() {
                let d = p.decks.get_or_insert_default();
                d.mix = Some(Mix::Pads);
                d.sides[chosen].on = false;
                d.cross = 0.;
                let mut kit = garden_core::rhythm::Kit::from_masks(&[]);
                kit.size = 32;
                p.kit = Some(kit);
            }
            if whole.is_some() && p.focus().is_some() {
                p.decks.get_or_insert_default().mix = Some(Mix::Pads);
                p.kit.get_or_insert_with(|| garden_core::rhythm::Kit::from_masks(&[]));
            }
            for (i, (r, c)) in p.kit_mut().rows[from..].iter_mut().zip(clips).enumerate() {
                if whole.is_none() { r.name = format!("{:02}", i + 1); }
                r.clip = Some(c)
            }
        });
        if whole.is_none() { self.go(Page::Drums); }
        self.say(match whole {
            Some(i) => format!("Guardado en el pad · {}", INSTRUMENTS[i]),
            None => "Toca Z X C V · A S D F o graba los pads".into(),
        })
    }
    /// What the page has to notice by itself.
    pub fn turn_plates(&mut self) {
        for i in 0..2 {
            if let Some(t) = self.g.turning[i] {
                self.plates.at[i] = t
            }
        }
        if self.plates.hearing.as_ref().is_some_and(|h| h.1 < Instant::now()) {
            self.plates.hearing = None
        }
        if self.plates.desk.stale.swap(false, Relaxed) {
            self.look()
        }
    }
    /// The crate as it is in the folder now.
    pub fn look(&mut self) {
        let library = lock(&self.shared).library.clone();
        self.plates.sleeves = sleeves::list(&library);
        let p = &mut self.plates;
        if p.picked.as_ref().is_some_and(|id| !p.sleeves.iter().any(|s| s.id == *id)) {
            p.picked = None
        }
    }
    pub fn leave_plates(&mut self) {
        self.plates.hand = None;
        self.hear(None);
        self.with(|g| {
            let on = g.running;
            g.calm(|r, now| (0..2).for_each(|i| r.free(i, on, now)))
        })
    }
    fn scratch(&mut self, i: usize, d: &Drag) {
        let c = d.w / 2.;
        let angle = (d.y - c).atan2(d.x - c);
        match d.phase {
            Phase::Down => {
                self.plates.chosen = i;
                self.plates.hand = Some(Hand { side: i, angle, time: d.time(), on: false })
            }
            _ => {
                let Some(mut h) = self.plates.hand.filter(|h| h.side == i) else { return };
                if !h.on && d.dx.hypot(d.dy) > 3. {
                    h.on = true;
                    self.with(|g| g.touch(|r, now| r.grab(i, now)))
                }
                if h.on {
                    // The short way round.
                    let by = (angle - h.angle + TAU * 1.5).rem_euclid(TAU) - TAU / 2.;
                    let dt = d.time() - h.time;
                    self.with(|g| g.calm(|r, now| r.drag(i, (by / TAU * TURN) as f64, dt, now)))
                }
                (h.angle, h.time) = (angle, d.time());
                self.plates.hand = Some(h);
                if matches!(d.phase, Phase::Up) || d.cancelled {
                    self.plates.hand = None;
                    if h.on {
                        self.with(|g| {
                            let on = g.running;
                            g.calm(|r, now| r.free(i, on, now))
                        })
                    }
                }
            }
        }
        self.turn_plates()
    }
    /// The highs and lows of a disc, whole, in this many columns.
    fn peaks(&self, d: &Disc, size: usize) -> Peaks {
        let mut kept = self.plates.lines.borrow_mut();
        if kept.len() > 12 {
            kept.clear()
        }
        kept.entry((d.hash.clone(), size))
            .or_insert_with(|| {
                let Some(s) = pressed(d) else { return Arc::new(vec![[0.; 2]; size]) };
                let x = &s.sides[0];
                let part = |i: usize| {
                    let (a, b) = (i * x.len() / size, (i + 1) * x.len() / size);
                    x[a..b].iter().step_by(1 + (b - a) / 400).fold([0f32, 0.], |m, v| [m[0].min(*v), m[1].max(*v)])
                };
                Arc::new((0..size).map(part).collect())
            })
            .clone()
    }
}
fn open(shared: &Shared) -> Result<(crate::library::Library, f64), String> {
    let g = lock(shared);
    if g.scene >= 0 { Err(LOCKED.into()) } else { Ok((g.library.clone(), g.book.patch.bpm)) }
}
fn put(g: &mut Session, i: usize, d: Disc) -> Result<String, String> {
    if g.scene >= 0 {
        return Err(LOCKED.into());
    }
    let said = format!("{} · {:.0} BPM · Plato {}", own(&d.name), d.bpm(), NAMES[i]);
    g.change(|p| p.decks.get_or_insert_default().sides[i].clip = Some(d));
    Ok(said)
}
/// A and B launch their disc, or let it brake.
pub fn key(s: &mut Studio, name: &str, down: bool) -> bool {
    let Some(i) = ["a", "b"].iter().position(|k| *k == name) else { return false };
    if down {
        s.spin(i)
    }
    true
}

pub fn view(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let d = s.decks();
    let half = ((w - GAP) / 2.).round();
    let tall = 330.;
    let mut controls = row().gap(10.).items_center()
        .child(k.push("breakfast", "", "Desayuno · 82 BPM", Look::Primary, s.locked(), |s, _| s.breakfast()));
    for (id, label, mix) in [("decks", "Solo platos", Mix::Decks), ("pads", "+ Pads", Mix::Pads), ("garden", "+ Jardín", Mix::Garden)] {
        let active = d.mix.as_ref().unwrap_or(&Mix::Garden) == &mix;
        controls = controls.child(k.push(&format!("mix-{id}"), "", label, if active { Look::Lit } else { Look::Plain }, s.locked(), move |s, _| {
            s.change(|p| p.decks.get_or_insert_default().mix = Some(mix.clone()))
        }));
    }
    let top = 48.;
    let mut out = area([0., 0., w, 0.]).child(controls.absolute(0., 0.));
    for i in 0..2 {
        let wide = if i == 0 { half } else { w - GAP - half };
        out = out.child(plate(s, k, i, &d.sides[i], wide, tall).absolute(i as f32 * (half + GAP), top))
    }
    let y = top + tall + GAP;
    out = out.child(k.rack([0., 0., w, 64.], "").child(cross(s, k, d.cross, w)).absolute(0., y));
    let y = y + 64. + GAP;
    let foot = 384.;
    let left = ((w - GAP) * 0.44).round();
    out = out.child(shelf(s, k, left, foot).absolute(0., y));
    out = out.child(editor(s, k, w - GAP - left, foot, &d).absolute(left + GAP, y));
    (out, y + foot)
}
fn plate(s: &Studio, k: Kit, i: usize, side: &Side, w: f32, h: f32) -> El {
    let tone = k.band(HUES[i]);
    let on = side.on && s.g.running && side.clip.is_some();
    let bpm = s.p().bpm;
    let name = format!("Plato {}", NAMES[i]);
    let size = (h - 58.).min(w * 0.46);
    let said = side.clip.as_ref().map_or(String::new(), |d| format!("{:.0} BPM → {:.0} · {} pulsos", d.bpm(), d.bpm() * side.pace(bpm), d.beats));
    let x = 14. + size + 18.;
    let room = w - x - 14.;
    let title = side.clip.as_ref().map_or("Elige uno en la caja o suelta aquí un audio.".into(), |d| own(&d.name));
    let set = move |f: fn(&mut Side, f64)| move |s: &mut Studio, v: f64| s.set_side(i, |x| f(x, v));
    let both = |v: f32| if v == 0. { "0".to_owned() } else { format!("{v:+.0}") };
    let pace = (side.pace(bpm) * 100.).clamp(25., 200.);
    let dials = [
        ("Nivel", Range::new(side.level, [0., 100.], 80., set(|x, v| x.level = v))),
        ("Filtro", Range::new(side.tone, [-100., 100.], 0., set(|x, v| x.tone = v)).both().said(both)),
        ("Eco", Range::new(side.echo, [0., 100.], 0., set(|x, v| x.echo = v))),
        (
            "Velocidad",
            Range::new(pace, [25., 200.], 100., set(|x, v| {
                x.speed = v;
                x.sync = false
            }))
            .unit("%"),
        ),
    ];
    let sync = side.sync;
    let go = if side.on { "■ Frenar" } else { "▶ Lanzar" };
    let line = row()
        .size(room, 36.)
        .gap(9.)
        .items_center()
        .child(k.push(&format!("spin-{i}"), "", go, if side.on { Look::Lit } else { Look::Primary }, side.clip.is_none(), move |s, _| s.spin(i)).hint(format!("Tecla {}", NAMES[i])))
        .child(k.push(&format!("sync-{i}"), "", "A tiempo", if sync { Look::Lit } else { Look::Plain }, false, move |s, _| s.set_side(i, |x| {
            x.sync = !sync;
            x.speed = pace.round()
        })).hint("Sigue el tempo y el compás del jardín"));
    let mut r = k
        .rack([0., 0., w, h], &name)
        .child(aside(k, w, said))
        .child(platter(s, k, i, side.clip.as_ref(), [14., 44., size, size], tone, on))
        .child(label(title, [x, 46., room, 24.], 14., 520., if side.clip.is_some() { k.ink } else { k.muted }))
        .child(line.absolute(x, 76.));
    let one = room / 2.;
    for (j, (name, a)) in dials.into_iter().enumerate() {
        let at = [x + one * (j % 2) as f32, 122. + 98. * (j / 2) as f32, one, 94.];
        r = r.child(dial(s, k, &format!("plate-{i}-{j}"), name, at, a, tone))
    }
    let r = r.key(format!("plate-{i}"));
    let r = if s.plates.chosen == i { r.border(2., tone) } else { r };
    r.on_drop_files(move |s: &mut Studio, files: &[PathBuf], tx: &mut Tx| {
        tx.instant();
        if let Some(f) = files.first() {
            s.bring(f, Some(i))
        }
    })
    .accepts_extensions(&KINDS)
}
fn circle(c: f32, r: f32) -> Vec<[f32; 2]> {
    arc(c, c, r, 0., 360., 96)
}
/// The disc is an outline: its name over the hub, its katakana under it, and
/// around them its own sound, lit up to where it is.
fn platter(s: &Studio, k: Kit, i: usize, disc: Option<&Disc>, r: Rect, tone: Color, on: bool) -> El {
    let size = r[2];
    let (c, u) = (size / 2., size / 100.);
    let mut pen = Shape::new();
    for (f, wide, a) in [(0.985, 1.5, 0.6), (0.8, 1., 0.16), (0.383, 1., 0.3), (0.29, 1., 0.16), (0.27, 1., 0.16), (0.125, 1.5, 0.6)] {
        pen = pen.stroke_with(circle(c, c * f), true, wide, LineCap::Butt, k.ink.alpha(a))
    }
    let at = s.plates.at[i];
    if let Some(d) = disc {
        let (n, all) = (120usize, s.peaks(d, 480));
        let whole = d.n as f64 / d.rate as f64;
        let done = ((at - d.from) / (d.to - d.from)).clamp(0., 1.);
        let most = all.iter().fold(0.02f32, |m, p| m.max(p[1] - p[0]));
        for j in 0..n {
            let part = j as f64 / n as f64;
            let t = (d.from + part * (d.to - d.from)) / whole;
            let p = all[((t * all.len() as f64) as usize).min(all.len() - 1)];
            let theta = part as f32 * TAU - FRAC_PI_2;
            let (from, to) = (0.83 * c, (0.845 + 0.105 * (p[1] - p[0]) / most) * c);
            let on = |r: f32| [c + theta.cos() * r, c + theta.sin() * r];
            let lit = part <= done && (on_or_moved(at, d));
            pen = pen.line(on(from), on(to), 0.9 * u, LineCap::Round, if lit { tone } else { k.muted.alpha(0.42) })
        }
    }
    // The mark that stays put, over the disc that turns.
    pen = pen.line([c, 0.015 * c], [c, 0.075 * c], 2., LineCap::Round, if on { tone } else { k.muted });
    let title = disc.map_or(tr("SIN DISCO"), |d| d.name.to_uppercase().chars().take(34).collect());
    let under = disc.map_or("モジュラーガーデン".to_owned(), |d| katakana(&d.name).chars().take(26).collect());
    let turn = if k.motion || s.plates.hand.is_some() { (at as f32 / TURN).fract() * TAU } else { 0. };
    let round = |words: String, style: TextStyle, r: f32, over: bool| {
        let mid = if over { -FRAC_PI_2 } else { FRAC_PI_2 } + turn;
        let half = if over { FRAC_PI_2 } else { -FRAC_PI_2 };
        let path = TextPath::arc([c, c], r * u, mid - half, mid + half).anchor(TextAnchor::Middle).start_offset_frac(0.5);
        rune::text(words).font(style).color(if disc.is_some() { k.ink } else { k.muted }).text_path(path).absolute(0., 0.).size(size, size)
    };
    let big = (72. / title.chars().count().max(1) as f32).min(5.2) * u;
    let small = (84. / (under.chars().count().max(1) as f32 * 1.15)).min(5.) * u;
    let held = s.plates.hand.is_some_and(|h| h.side == i && h.on);
    let place = disc.map_or(String::new(), |d| format!(" · {} · {:.1} s", own(&d.name), at - d.from));
    let e = area(r)
        .key(format!("disc-{i}"))
        .role("img")
        .named(format!("Disco del plato {}{place}", NAMES[i]))
        .radius(c)
        .fill(k.screen)
        .border(2., k.edge)
        .cursor(if held { rune::Cursor::Grabbing } else { rune::Cursor::Grab })
        .child(canvas(pen.view_box(size, size)).size(size, size).absolute(0., 0.))
        .child(round(title, TextStyle::new(big, 600.).family(FIGURES).tracking(big * 0.08), 27.5, true))
        .child(round(under, TextStyle::new(small, 400.).family(crate::frame::DELA).tracking(small * 0.13), 31.5, false));
    if disc.is_none() {
        return e;
    }
    e.on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
        tx.instant();
        s.scratch(i, d)
    })
}
fn on_or_moved(at: f64, d: &Disc) -> bool {
    at > d.from
}
fn cross(s: &Studio, k: Kit, value: f64, w: f32) -> El {
    let a = Range::patch(value, [-100., 100.], 0., |p, v| p.decks.get_or_insert_default().cross = v).both().said(|v| match v {
        0. => "0".into(),
        v if v < 0. => format!("A {:.0}", -v),
        v => format!("B {v:.0}"),
    });
    let wide = (w - 28. - 2. * 44.).min(760.);
    let x = (w - wide) / 2.;
    let held = s.held == "cross";
    let cx = 23. + (wide - 46.) * a.place(a.value);
    let mut marks = Shape::new();
    for i in 0..=20 {
        let px = 23. + (wide - 46.) * i as f32 / 20.;
        let long = if i % 10 == 0 { 8. } else { 5. };
        marks = marks.line([px, 5.], [px, 5. + long], 1., LineCap::Butt, k.muted.alpha(if i % 10 == 0 { 0.9 } else { 0.4 }))
    }
    let slot = area([8., 29., wide - 16., 7.]).fill(k.screen).border(1., k.edge);
    // Foot and cap, as on every fader, but on their side.
    let mut ribs = Shape::new();
    for i in 0..3 {
        for from in [6., 21.] {
            ribs = ribs.rect([from + i as f32 * 3., 2., 1., 34.], k.edge)
        }
    }
    let ribs = ribs.rect([15.5, 2., 4., 34.], k.ink);
    let line = if held { k.ink } else { k.edge };
    let cap = area([cx - 17.5, 12., 35., 44.]).fill(k.silk.side).border(2., line).child(area([0., if held { 3. } else { 0. }, 35., 39.]).fill(k.raised).border(2., line).child(page(ribs, [0., 0., 35., 39.])));
    let letter = |i: usize, x: f32| k.loud(NAMES[i], [x, 0., 30., 64.], 18.).color(k.ink);
    let e = controls::gestures(s, k, area([x, 0., wide, 64.]), "cross", "Crossfader", a, Travel::Along).cursor(rune::Cursor::ResizeEw);
    area([0., 0., w, 64.]).child(letter(0, x - 28.)).child(letter(1, x + wide + 14.)).child(e.child(page(marks, [0., 0., wide, 20.])).child(slot).child(cap))
}
/// The crate: what the house gives and what the person brought.
fn shelf(s: &Studio, k: Kit, w: f32, h: f32) -> El {
    let p = &s.plates;
    let busy = p.desk.busy.load(Relaxed);
    let inner = w - 28.;
    let load = k.push("crate-load", "folder", if busy { "Leyendo…" } else { "Cargar audio" }, Look::Plain, busy, |_, tx| {
        tx.open_file(rune::FileDialogOptions::default().filter("Audio", &KINDS), |s: &mut Studio, answer, tx| {
            tx.instant();
            match answer {
                Ok(Some(path)) => s.bring(&path, None),
                Ok(None) => (),
                Err(e) => s.say(format!("No se pudo elegir el archivo · {e}")),
            }
        })
    });
    let mut list = rune::col().w(inner - 8.).gap(2.).px(4.).py(4.);
    for (n, x) in p.sleeves.iter().enumerate() {
        let on = p.picked.as_ref() == Some(&x.id);
        let hears = p.hearing.as_ref().is_some_and(|h| h.0 == x.id);
        let tone = k.band(if x.mine() { 1 } else { 0 });
        let id = |i: &String| i.clone();
        let (a, b, c, d) = (id(&x.id), id(&x.id), id(&x.id), id(&x.id));
        let mut wave = Shape::new();
        for (j, v) in x.peaks.iter().enumerate() {
            let px = 1. + j as f32 * 1.5;
            let tall = (v * 10.).max(0.6);
            wave = wave.line([px, 12. - tall], [px, 12. + tall], 1., LineCap::Butt, tone.alpha(0.85))
        }
        let about = [
            if x.bpm > 0. { format!("{:.0} BPM", x.bpm) } else { String::new() },
            x.key.clone().unwrap_or_default(),
            if x.mine() { "tuyo".into() } else { String::new() },
        ];
        let about = about.into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" · ");
        let line = k
            .pressable(row().size(inner - 16., 34.).px(6.).gap(9.).items_center(), format!("sleeve-{n}"), own(&x.name))
            .role("option")
            .a11y_selected(on)
            .on_press(move |s: &mut Studio, tx: &mut Tx| {
                s.plates.picked = Some(a.clone());
                tx.instant()
            });
        let line = if on { line.fill(k.raised) } else { line.hover(veil(0.05)) };
        let ear = k.push(&format!("hear-{n}"), if hears { "stop" } else { "headphones" }, "", Look::Quiet, false, move |s, _| {
            let same = s.plates.hearing.as_ref().is_some_and(|h| h.0 == b);
            s.hear((!same).then(|| b.clone()))
        });
        let to = |i: usize, id: String| k.push(&format!("lay-{n}-{i}"), "", NAMES[i], Look::Quiet, busy, move |s, _| s.lay(id.clone(), i)).named(format!("Al plato {}", NAMES[i]));
        list = list.child(
            line.child(ear.named(if hears { "Dejar de oír" } else { "Oír" }))
                .child(canvas(wave.view_box(86., 24.)).size(86., 24.))
                .child(words(own(&x.name), 13., 500., k.ink).truncate().shrink().grow(1.))
                .child(text(about).font(TextStyle::new(11., 450.).family(FIGURES)).color(k.muted).truncate())
                .child(to(0, c))
                .child(to(1, d)),
        )
    }
    let tall = h - 46. - 56.;
    let own = p.picked.as_ref().is_some_and(|id| p.sleeves.iter().any(|s| s.id == *id && s.mine()));
    let foot = row()
        .size(inner, 34.)
        .gap(9.)
        .items_center()
        .child(load)
        .children(own.then(|| {
            k.push("crate-out", "bin", "Sacar", Look::Quiet, false, |s, _| {
                let Some(id) = s.plates.picked.take() else { return };
                let library = lock(&s.shared).library.clone();
                let said = sleeves::discard(&library, &id).err().unwrap_or_else(|| "Ya no está en la caja.".into());
                s.look();
                s.say(said)
            })
        }))
        .child(words("WAV, MP3, FLAC, OGG o M4A · hasta 90 s", 12., 440., k.muted).truncate().shrink());
    k.rack([0., 0., w, h], "Caja de audios")
        .child(
            k.glass([14., 44., inner, tall]).role("listbox").named("Caja de audios").child(
                el().key("crate-list").size(inner, tall).scroll(ScrollSpec::default()).scroll_edge_fade(8.).child(list),
            ),
        )
        .child(foot.absolute(14., h - 46.))
        .on_drop_files(|s: &mut Studio, files: &[PathBuf], tx: &mut Tx| {
            tx.instant();
            if let Some(f) = files.first() {
                s.bring(f, None)
            }
        })
        .accepts_extensions(&KINDS)
}
fn editor(s: &Studio, k: Kit, w: f32, h: f32, decks: &Decks) -> El {
    let i = s.plates.chosen;
    let tone = k.band(HUES[i]);
    let tabs = crate::pieces::strip(k, "edit-side", [w - 90., 7., 76., 28.], &NAMES, i, |s, i| s.plates.chosen = i);
    let r = k.rack([0., 0., w, h], &format!("Editor · {}", decks.sides[i].clip.as_ref().map_or("sin disco".into(), |d| own(&d.name)))).child(tabs);
    let Some(d) = &decks.sides[i].clip else {
        return r.child(k.story("Pon un disco en este plato para recortarlo, darle la vuelta o repartirlo en los pads.", [16., 52., w - 32., 60.], 13.5));
    };
    let inner = w - 28.;
    let tool = |id: &str, name: &str, icon: &str, t: Tool| k.push(id, icon, name, Look::Plain, false, move |s, _| s.use_tool(t));
    let first = row()
        .size(inner, 36.)
        .gap(9.)
        .items_center()
        .child(tool("tool-trim", "Recortar", "scissors", Tool::Trim))
        .child(tool("tool-loud", "Normalizar", "", Tool::Loud))
        .child(tool("tool-reverse", "Al revés", "", Tool::Reverse))
        .child(tool("tool-soft", "Suavizar orillas", "", Tool::Soft));
    let beats = Range::new(d.beats as f64, [1., 512.], d.beats as f32, |s, v| s.set_disc(|d| d.beats = v as u32));
    let figure = k.figure_box("disc-beats", "", format!("{}", d.beats), [0., 0., 58., 34.], move |s, tx| controls::typed(s, "Pulsos", beats.clone(), tx));
    let pads = INSTRUMENTS.iter().map(|n| n.to_string()).collect();
    let second = row()
        .size(inner, 36.)
        .gap(9.)
        .items_center()
        .child(words("Pulsos", 13., 450., k.muted))
        .child(el().size(58., 34.).child(figure))
        .child(k.push("beats-half", "", "½", Look::Plain, d.beats % 2 == 1, |s, _| s.set_disc(|d| d.beats /= 2)).hint("La mitad de pulsos"))
        .child(k.push("beats-twice", "", "×2", Look::Plain, d.beats > 256, |s, _| s.set_disc(|d| d.beats *= 2)).hint("El doble de pulsos"))
        .child(words(format!("{:.1} BPM · {:.2} s", d.bpm(), d.to - d.from), 12.5, 440., k.muted).truncate());
    let third = row()
        .size(inner, 36.)
        .gap(9.)
        .items_center()
        .child(k.push("pads-slice", "grid", "Cortar en 8 pads", Look::Plain, false, |s, _| s.sample(None)).hint("Reemplaza el kit y pausa este plato. Puedes deshacer."))
        .child(pick_in(k, "pad-to", "", "Pad de destino", INSTRUMENTS[s.plates.pad], 104., pads, false, |s, i| s.plates.pad = i))
        .child(k.push("pad-put", "", "Al pad", Look::Plain, false, |s, _| s.sample(Some(s.plates.pad))))
        .child(k.push("crate-keep", "save", "A la caja", Look::Plain, false, |s, _| {
            let Some(d) = s.decks().sides[s.plates.chosen].clip.clone() else { return };
            let library = lock(&s.shared).library.clone();
            let said = sleeves::keep(&library, &d).map(|_| "Guardado en la caja.".into()).unwrap_or_else(|e| e);
            s.look();
            s.say(said)
        }));
    let tall = h - 44. - 3. * 46. - 12.;
    r.child(marks(s, k, [14., 44., inner, tall], d, i, tone))
        .child(first.absolute(14., h - 142.))
        .child(second.absolute(14., h - 96.))
        .child(third.absolute(14., h - 50.))
}
/// The whole disc, with the two marks of the part that turns.
fn marks(s: &Studio, k: Kit, [x, y, w, h]: Rect, d: &Disc, i: usize, tone: Color) -> El {
    let whole = d.n as f64 / d.rate as f64;
    let (a, b) = (d.from, d.to);
    let from = s.plates.mark.filter(|m| !m.0).map_or(a, |m| m.1);
    let to = s.plates.mark.filter(|m| m.0).map_or(b, |m| m.1);
    let at = |t: f64| (t / whole) as f32 * w;
    let peaks = s.peaks(d, 480);
    let one = w / peaks.len() as f32;
    let mut pen = Shape::new().rect([at(from), 0., at(to) - at(from), h], tone.alpha(0.09));
    // One line for each beat of what turns.
    if d.beats <= 128 {
        for j in 1..d.beats {
            let px = at(from + (to - from) * j as f64 / d.beats as f64);
            pen = pen.line([px, 0.], [px, h], 1., LineCap::Butt, veil(if j % 4 == 0 { 0.2 } else { 0.08 }))
        }
    }
    for (j, [lo, hi]) in peaks.iter().enumerate() {
        let px = (j as f32 + 0.5) * one;
        let inside = px >= at(from) && px <= at(to);
        let (up, down) = (h / 2. - hi * h * 0.44 - 0.5, h / 2. - lo * h * 0.44 + 0.5);
        pen = pen.line([px, up], [px, down], (one * 0.7).max(0.8), LineCap::Butt, if inside { tone } else { k.muted.alpha(0.35) })
    }
    for t in [from, to] {
        pen = pen.rect([(at(t) - 1.).clamp(0., w - 2.), 0., 2., h], k.ink)
    }
    if s.g.turning[i].is_some() {
        pen = pen.rect([at(s.plates.at[i]), 0., 1.5, h], k.tone)
    }
    let small = |v: String| text(v).font(TextStyle::new(10.5, 450.).family(FIGURES)).color(k.ink);
    k.glass([x, y, w, h])
        .key("disc-marks")
        .role("group")
        .named("Marcar la parte que gira")
        .child(page(pen, [0., 0., w, h]))
        .child(row().size(w - 16., 14.).justify_end().child(small(format!("{from:.2} – {to:.2} s"))).absolute(8., 5.))
        .on_drag(move |s: &mut Studio, g: &mut Drag, tx: &mut Tx| {
            tx.instant();
            let t = (g.x / g.w) as f64 * whole;
            let end = match s.plates.mark {
                Some((end, _)) => end,
                None => (t - a).abs() >= (t - b).abs() && t >= a,
            };
            let t = if end { t.clamp((a + 0.05).min(whole), whole) } else { t.clamp(0., (b - 0.05).max(0.)) };
            s.plates.mark = Some((end, t));
            if matches!(g.phase, Phase::Up) || g.cancelled {
                s.plates.mark = None;
                if !g.cancelled {
                    s.set_disc(|d| *(if end { &mut d.to } else { &mut d.from }) = t)
                }
            }
        })
}
