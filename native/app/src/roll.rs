// SPDX-License-Identifier: GPL-3.0-only
//! The piano roll: what a hand writes in a track, and the harvest note by note.
use crate::{app::*, frame::pick_in, kit::*, memory::finish, parts::*, pieces::*};
use garden_core::{
    music::{Patch, Print, Printed, note},
    project::length_of,
    rhythm::{INSTRUMENTS, drum_key},
    roots::{Hit, Mode, NAMES, Track},
    score::{Performance, cell_at, plan},
};
use crate::tongue::{Told, text};
use rune::{Color, Drag, El, LineCap, Phase, Shape, TextStyle, Tx, el, row};

/// Start and length in beats.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Note {
    pub pitch: i32,
    pub start: f64,
    pub length: f64,
    pub velocity: f64,
    /// Where it is written: a step and its place there, or an event.
    seat: (i32, usize),
}
type Done = Result<(), String>;
fn drum(id: usize) -> bool {
    id == 3
}
pub fn notes(p: &Patch, id: usize) -> Vec<Note> {
    if let Some(print) = &p.print {
        let mine = print.events.iter().enumerate().filter(|e| e.1.id == id);
        return mine
            .map(|(i, e)| Note {
                pitch: if drum(id) { 36 + e.n } else { e.n },
                start: e.at / 4.,
                length: e.len / 4.,
                velocity: e.v,
                seat: (0, i),
            })
            .collect();
    }
    pattern(&p.roots().tracks[id], drum(id))
}
fn pattern(t: &Track, drums: bool) -> Vec<Note> {
    let step = t.division as f64 / 4.;
    let inside = t.cells.range(0..t.size);
    inside
        .flat_map(|(&at, hits)| {
            hits.iter().enumerate().map(move |(k, h)| Note {
                pitch: if drums { 36 + drum_key(h.n) } else { h.n },
                start: at as f64 * step,
                length: h.len * step,
                velocity: h.v,
                seat: (at, k),
            })
        })
        .collect()
}
/// Take one note away, put one in its place, or both.
pub fn write(p: &mut Patch, id: usize, old: Option<Note>, new: Option<Note>) -> Done {
    if let Some(print) = p.print.take() {
        let Print { mut events, bars } = print;
        let before = old.map(|o| events.remove(o.seat.1));
        if let Some(n) = new {
            events.push(Printed {
                at: n.start * 4.,
                len: (n.length * 4.).clamp(0.000001, bars as f64 * 16.),
                id,
                n: if drum(id) { n.pitch - 36 } else { n.pitch },
                v: n.velocity,
                tune: before.as_ref().and_then(|e| e.tune),
                decay: before.as_ref().and_then(|e| e.decay),
            })
        }
        p.print = if events.is_empty() { None } else { Some(finish(events, bars)?) };
        return Ok(());
    }
    let t = &mut p.roots_mut().tracks[id];
    if let Some(o) = old
        && let Some(cell) = t.cells.get_mut(&o.seat.0)
    {
        cell.remove(o.seat.1);
        if cell.is_empty() {
            t.cells.remove(&o.seat.0);
        }
    }
    if let Some(n) = new {
        let step = t.division as f64 / 4.;
        let at = ((n.start / step).round() as i32).clamp(0, t.size - 1);
        let cell = t.cells.entry(at).or_default();
        if cell.len() >= 32 {
            return Err("Ese paso ya tiene 32 notas.".into());
        }
        cell.push(Hit { n: if drum(id) { n.pitch - 36 } else { n.pitch }, v: n.velocity, len: (n.length / step).clamp(0.001, 64.) });
        if t.mode == Mode::Manual {
            t.mode = Mode::Loop
        }
    }
    Ok(())
}
/// What the five tracks would play, written down.
pub fn freeze(p: &Patch, bars: i32) -> Result<Print, String> {
    let total = bars as i64 * 16;
    let mut events = vec![];
    for tick in 0..total {
        for e in plan(p, tick, &Performance::default()) {
            let at = tick as f64 + e.at;
            if at < total as f64 && e.v != 0. {
                events.push(Printed { at: at.max(0.), len: e.len.min(total as f64), id: e.id, n: e.n, v: e.v, tune: e.tune, decay: e.decay })
            }
        }
    }
    finish(events, bars)
}

#[derive(Clone, Copy, PartialEq)]
enum Hand {
    Move,
    Stretch,
    /// How hard, in the lane below.
    Press,
}
#[derive(Clone, Copy)]
struct Held {
    hand: Hand,
    old: Option<Note>,
    now: Note,
}
#[derive(Default)]
pub struct Roll {
    /// The highest row in sight, by track.
    top: Option<(usize, bool, i32)>,
    left: f64,
    held: Option<Held>,
    pub picked: Option<Note>,
    hide: bool,
    bars: Option<i32>,
}
const KEYS: f32 = 58.;
const LANE: f32 = 46.;
const HEAD: f32 = 18.;
const ROWS: i32 = 14;
const ROW: f32 = 17.;
fn ends(id: usize) -> (i32, i32) {
    if drum(id) { (36, 43) } else { (12, 108) }
}
impl Studio {
    /// The note a hand chose goes away.
    pub fn erase(&mut self) -> bool {
        let id = self.garden.focus;
        let Some(n) = self.garden.sheet.picked.take() else { return false };
        self.with(|g| g.attempt(|p| write(p, id, Some(n), None)));
        true
    }
}
pub fn view(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let id = s.garden.focus;
    let p = s.p();
    let g = p.roots();
    let r = &s.garden.sheet;
    let t = &g.tracks[id];
    let recorded = p.print.as_ref();
    let all = notes(p, id);
    let unit = t.division as f64 / 4.;
    let grid = if recorded.is_some() { 0.25 } else { unit };
    let total = recorded.map_or(t.size as f64 * unit, |x| x.bars as f64 * 4.);
    let (low, high) = ends(id);
    let rows = if drum(id) { 8 } else { ROWS };
    let tall = if drum(id) { 24. } else { ROW };
    let print = recorded.is_some();
    // Open on the notes, or on the part's usual register.
    let top = r.top.filter(|x| (x.0, x.1) == (id, print)).map(|x| x.2).unwrap_or_else(|| {
        let mut n: Vec<_> = all.iter().map(|n| n.pitch).collect();
        n.sort();
        n.get(n.len() / 2).copied().unwrap_or(if id == 2 { 40 } else { 60 }) + ROWS / 2
    });
    let top = top.clamp(low + rows - 1, high);

    let bars = r.bars.unwrap_or(length_of(p));
    let mut line = row().size(w, 36.).gap(10.).items_center();
    let what = if print { "Cosecha" } else { "Patrón" };
    line = line.child(words(format!("{what} · {} {}", all.len(), if all.len() == 1 { "nota" } else { "notas" }), 13., 560., k.ink));
    if !drum(id) {
        line = line.child(k.push("ghosts", "", "Otras pistas", if r.hide { Look::Plain } else { Look::Lit }, false, |s, _| s.garden.sheet.hide ^= true))
    }
    if !print {
        if !all.is_empty() && t.mode != Mode::Loop {
            line = line.child(k.push("only-mine", "", "Solo mis notas", Look::Plain, false, move |s, _| s.change(|p| p.roots_mut().tracks[id].mode = Mode::Loop)))
        }
        line = line
            .child(pick_in(k, "freeze-bars", "Compases", "Compases para fijar", &bars.to_string(), 66., (1..=32).map(|n| n.to_string()).collect(), false, |s, i| {
                s.garden.sheet.bars = Some(i as i32 + 1)
            }))
            .child(k.push("freeze", "", "Fijar las cinco pistas", Look::Plain, false, move |s, _| {
                s.garden.sheet.picked = None;
                s.with(|g| {
                    g.attempt(|p| {
                        p.print = Some(freeze(p, bars)?);
                        Ok(())
                    })
                });
            }))
    }
    line = line.child(k.push("roll-erase", "", "Borrar nota", Look::Plain, r.picked.is_none(), |s, _| {
        s.erase();
    }));

    let field = w - KEYS;
    let beat = (field / total as f32).max(40.);
    let seen = field / beat;
    let left = r.left.clamp(0., (total - seen as f64).max(0.));
    let body = rows as f32 * tall;
    let h = HEAD + body + LANE;
    let ink = k.band(id);
    let x = |at: f64| ((at - left) * beat as f64) as f32;
    let y = |pitch: i32| HEAD + (top - pitch) as f32 * tall;
    let scale = p.scale.steps();
    let mut pen = Shape::new();
    for i in 0..rows {
        let n = top - i;
        let inside = !drum(id) && scale.contains(&(n - p.root).rem_euclid(12));
        let shade = if drum(id) { i % 2 == 0 } else { !is_black(n) };
        pen = pen.rect([0., y(n), field, tall], veil(if shade { 0.03 } else { 0. }));
        if inside {
            pen = pen.rect([0., y(n) + tall - 1., field, 1.], ink.alpha(0.2))
        } else {
            pen = pen.rect([0., y(n) + tall - 1., field, 1.], veil(0.035))
        }
    }
    let lines = (total / grid).round() as i32;
    for i in 0..=lines {
        let at = i as f64 * grid;
        let px = x(at);
        if !(0. ..=field).contains(&px) {
            continue;
        }
        let strong = if (at / 4.).fract() < 1e-6 { 0.24 } else if at.fract() < 1e-6 { 0.12 } else { 0.05 };
        pen = pen.rect([px, if strong > 0.1 { 4. } else { HEAD }, 1., h], veil(strong))
    }
    let mut surface = area([KEYS, 0., field, h]).clip_rounded(0.);
    let mut names = vec![];
    for b in 0..(total / 4.).ceil() as i32 {
        let px = x(b as f64 * 4.);
        if px > -30. && px < field {
            names.push(figure((b + 1).to_string(), [px + 5., 1., 30., 15.], 10., k.muted))
        }
    }
    let block = |pen: Shape, n: &Note, c: Color, lit: bool| {
        let (a, b) = (x(n.start), x(n.start + n.length));
        if b < 0. || a > field || n.pitch > top || n.pitch <= top - rows {
            return pen;
        }
        let r = [a + 0.5, y(n.pitch) + 1., (b - a - 1.5).max(4.), tall - 3.];
        let pen = pen.rect(r, c);
        if lit { pen.stroke_with(vec![[r[0], r[1]], [r[0] + r[2], r[1]], [r[0] + r[2], r[1] + r[3]], [r[0], r[1] + r[3]]], true, 1.5, LineCap::Butt, veil(0.9)) } else { pen }
    };
    if !r.hide && !drum(id) {
        for other in (0..5).filter(|&i| i != id && i != 3) {
            for n in notes(p, other).iter().filter(|n| n.start < total) {
                pen = block(pen, n, k.band(other).alpha(0.2), false)
            }
        }
    }
    let shown: Vec<Note> = match r.held {
        Some(held) => all.iter().filter(|n| held.old != Some(**n)).copied().chain([held.now]).collect(),
        None => all.clone(),
    };
    for n in &shown {
        let lit = r.held.map_or(r.picked == Some(*n), |x| x.now == *n);
        pen = block(pen, n, ink.blend(k.screen, 0.45 * (1. - n.velocity as f32)), lit);
        // Its strength stands under it.
        let px = x(n.start);
        if (0. ..field).contains(&px) {
            let v = n.velocity as f32 * (LANE - 10.);
            pen = pen.rect([px + 1., h - v, 5., v], if lit { veil(0.9) } else { ink })
        }
    }
    pen = pen.rect([0., HEAD + body, field, 1.], veil(0.16));
    if s.g.tick >= 0 {
        let at = if print { (s.g.position / 4.) % total } else { cell_at(t, s.g.tick / t.division as i64) as f64 * unit };
        pen = pen.rect([x(at), 0., 1.5, h], veil(0.75))
    }
    surface = surface.child(page(pen, [0., 0., field, h])).children(names);
    let hand = {
        let list = all.clone();
        move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
            tx.instant();
            let at = |x: f32| left + (x / beat) as f64;
            let row_of = |y: f32| (top - ((y - HEAD) / tall).floor() as i32).clamp(low, high);
            let r = &mut s.garden.sheet;
            if matches!(d.phase, Phase::Down) {
                let (time, pitch) = (at(d.x), row_of(d.y));
                let near = 5. / beat as f64;
                if d.y > HEAD + body {
                    let near = 9. / beat as f64;
                    let hit = list.iter().filter(|n| (n.start - time).abs() < near).min_by(|a, b| (a.start - time).abs().total_cmp(&(b.start - time).abs()));
                    r.held = hit.map(|n| Held { hand: Hand::Press, old: Some(*n), now: *n })
                } else if d.y > HEAD {
                    let hit = list.iter().rev().find(|n| n.pitch == pitch && time >= n.start - near / 2. && time < n.start + n.length.max(4. / beat as f64) + near / 2.);
                    r.held = Some(match hit {
                        Some(n) => {
                            let edge = n.start + n.length - time;
                            let hand = if edge < near && n.length * beat as f64 > 12. { Hand::Stretch } else { Hand::Move };
                            Held { hand, old: Some(*n), now: *n }
                        }
                        None => {
                            let start = ((time / grid).floor() * grid).clamp(0., total - grid);
                            Held { hand: Hand::Stretch, old: None, now: Note { pitch, start, length: grid, velocity: 0.8, seat: (-1, 0) } }
                        }
                    });
                    s.with(|g| g.touch(|r, now| r.audition(id, if drum(id) { pitch - 36 } else { pitch }, now)))
                }
                return;
            }
            let Some(mut held) = r.held else { return };
            if d.cancelled || d.escaped {
                r.held = None;
                return;
            }
            let from = held.old.unwrap_or(held.now);
            let moved = d.dx.abs() > 3. || d.dy.abs() > 3.;
            let snap = |v: f64| (v / grid).round() * grid;
            let was = held.now.pitch;
            if moved || held.hand == Hand::Press {
                match held.hand {
                    Hand::Move => {
                        let by = (d.dx / beat) as f64;
                        // Moving only in pitch keeps the time it was played at.
                        held.now.start = if d.dx.abs() * 2. < beat * grid as f32 { from.start } else { snap(from.start + by).clamp(0., total - grid) };
                        held.now.pitch = (from.pitch - (d.dy / tall).round() as i32).clamp(low, high)
                    }
                    Hand::Stretch => held.now.length = (snap(at(d.x) - held.now.start + grid * 0.3)).clamp(grid, total - held.now.start),
                    Hand::Press => held.now.velocity = (((h - d.y) / (LANE - 10.)).clamp(0.01, 1.) as f64 * 100.).round() / 100.,
                }
            }
            r.held = Some(held);
            if matches!(d.phase, Phase::Up) {
                r.held = None;
                if d.clicks >= 2 && !moved && held.old.is_some() && held.hand != Hand::Press {
                    r.picked = held.old;
                    s.erase();
                } else if held.old != Some(held.now) {
                    let done = s.with(|g| g.attempt(|p| write(p, id, held.old, Some(held.now))));
                    let after = notes(s.p(), id);
                    let same = |n: &&Note| n.pitch == held.now.pitch && (n.start - held.now.start).abs() < 1e-6;
                    s.garden.sheet.picked = if done { after.iter().rev().find(same).copied() } else { None }
                } else {
                    r.picked = held.old
                }
            } else if held.now.pitch != was {
                let n = held.now.pitch;
                s.with(|g| g.touch(|r, now| r.audition(id, if drum(id) { n - 36 } else { n }, now)))
            }
        }
    };
    surface = surface.key("roll").role("application").named(format!("Notas de {}", NAMES[id])).on_drag(hand).on_wheel(move |s: &mut Studio, ev, tx| {
        let r = &mut s.garden.sheet;
        if ev.mods.shift || ev.dx != 0. {
            let by = if ev.dx != 0. { ev.dx } else { ev.dy };
            r.left = (left + by.signum() as f64 * 0.5).clamp(0., (total - seen as f64).max(0.));
        } else if !drum(id) {
            let next = (top - ev.dy.signum() as i32 * 2).clamp(low + rows - 1, high);
            if next == top {
                return false;
            }
            r.top = Some((id, print, next))
        } else {
            return false;
        }
        tx.instant();
        true
    });
    let mut keys = area([0., HEAD, KEYS, body]);
    let (white, black) = if k.silk.dark { (k.ink, k.raised) } else { (k.raised, k.ink) };
    for i in 0..rows {
        let n = top - i;
        let dark = !drum(id) && is_black(n);
        let name = if drum(id) { INSTRUMENTS[(n - 36) as usize].to_owned() } else { note(n) };
        let show = drum(id) || n % 12 == 0 || scale.contains(&(n - p.root).rem_euclid(12));
        let e = k
            .tap(format!("roll-key-{n}"), name.clone(), [0., i as f32 * tall, KEYS - 3., tall - 1.], move |s, _| {
                s.with(|g| g.touch(|r, now| r.audition(id, if drum(id) { n - 36 } else { n }, now)))
            })
            .fill(if drum(id) { k.raised } else if dark { black } else { white });
        let c = if drum(id) { k.ink } else if dark { white } else if k.silk.dark { k.base } else { black };
        keys = keys.child(e.children(show.then(|| {
            text(name).font(TextStyle::new(10., 480.).family(FIGURES)).color(c).truncate().size(KEYS - 10., tall - 1.).align_y(rune::Align::Center).absolute(6., 0.)
        })))
    }
    let sheet = k.glass([0., 42., w, h]).child(keys).child(surface);
    let hint = if drum(id) {
        "Clic escribe un golpe. Arrastra para moverlo, doble clic para borrarlo. La banda de abajo es su fuerza."
    } else if print {
        "La cosecha conserva el ritmo original. El ajuste solo mueve las notas que edites. Doble clic borra."
    } else {
        "Clic escribe, el borde derecho alarga y doble clic borra. La rueda sube y baja. Fija las cinco pistas para editar también lo que genera el jardín."
    };
    let e = el().size(w, h + 70.).child(line.absolute(0., 0.)).child(sheet).child(k.cap(hint, [2., h + 48., w - 4., 18.]));
    (e, h + 70.)
}
