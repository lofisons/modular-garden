use crate::{
    harmony::{fit, lead_note},
    motion::{Point, locate},
    music::{Link, Patch, Source, Target, fallback, phrase, random},
    rhythm::{Kit, drum_key},
    roots::{Chord, Direction, Garden, Mode, Track},
};
use std::collections::BTreeSet;

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum Origin {
    Loop,
    Auto,
    Kit,
    Take,
}
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Voice {
    pub at: f64,
    pub len: f64,
    pub id: usize,
    pub n: i32,
    pub v: f64,
    pub tune: Option<f64>,
    pub decay: Option<f64>,
    pub origin: Origin,
}
/// What a hand is doing while the plan goes on.
#[derive(Default)]
pub struct Performance<'a> {
    pub active: Option<&'a Chord>,
    pub parts: Option<&'a [Vec<i32>; 5]>,
    pub velocity: Option<f64>,
    pub idle: bool,
    pub resume: BTreeSet<usize>,
}
fn cell(size: i32, offset: i32, direction: Direction, count: i64) -> i64 {
    let (n, pos) = (size as i64, count + offset as i64);
    match direction {
        Direction::Back => n - 1 - pos.rem_euclid(n),
        Direction::Both => {
            let period = (n * 2 - 2).max(1);
            let x = pos.rem_euclid(period);
            x.min(period - x)
        }
        Direction::Forward => pos.rem_euclid(n),
    }
}
pub fn cell_at(t: &Track, count: i64) -> i64 {
    cell(t.size, t.offset, t.direction, count)
}
/// Separate deterministic random streams. Muting or adding a track never consumes another's draw.
pub fn roll(seed: i64, id: i64, step: i64, salt: i64) -> f64 {
    let mul = |a: i32, b: i64| a.wrapping_mul(b as i32) as i64;
    random(seed + mul(104729, id + 1) + mul(31337, step + 1) + mul(7919, salt + 1))
}
pub fn variation(p: &Patch, group: i64, next: i64) -> Vec<i32> {
    let mut steps = p.steps.clone();
    if p.locked(0) {
        return steps;
    }
    for (i, d) in steps.iter_mut().enumerate() {
        let i = i as i64;
        if (i + group) % 4 == 0 || roll(next, 0, i, group) > 0.58 {
            continue;
        }
        *d = if *d < 0 {
            ((i + next) % 5) as i32
        } else {
            (*d + if roll(next, 0, i, 4) < 0.5 { -2 } else { 2 }).clamp(0, 9)
        }
    }
    if steps == p.steps {
        steps[1] = (steps[1] + 2) % 10
    }
    steps
}
/// What a source is worth at a step, from -1 to 1.
pub fn signal(p: &Patch, tick: i64, link: &Link, kick: bool, chord: Option<&Chord>) -> f64 {
    let u = tick as f64 / link.period as f64;
    match link.source {
        Source::Orbit => (2. * std::f64::consts::PI * u).sin(),
        Source::Kick => kick as i32 as f64,
        Source::Clock => (tick % link.period == 0) as i32 as f64,
        Source::Wind => {
            let k = u.floor();
            let near = |k: f64| roll(p.seed, 6, k as i64, 9);
            2. * ((1. - u + k) * near(k) + (u - k) * near(k + 1.)) - 1.
        }
        Source::Pitch => {
            let root = chord.map(|c| c.root).unwrap_or_else(|| {
                phrase(p, p.seed, p.evolve, tick / 2, None).bass % 12
            });
            (root as f64 - 5.5) / 5.5
        }
    }
}
fn cv(p: &Patch, target: Target, tick: i64, kick: bool, chord: Option<&Chord>) -> f64 {
    let mut value = 0.;
    for link in p.links.iter().flatten().filter(|l| l.target == target) {
        value += link.amount * signal(p, tick, link, kick, chord) / 100.
    }
    value.clamp(-1., 1.)
}
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Modulation {
    pub cutoff: f64,
    pub echo: f64,
    pub tune: f64,
}
pub fn modulation(
    p: &Patch,
    tick: i64,
    kick: bool,
    active: Option<&Chord>,
    point: Option<Point>,
) -> Modulation {
    let point = point.unwrap_or_else(|| locate(p.motion.as_ref(), tick as f64));
    let own;
    let chord = match active {
        Some(c) => Some(c),
        None => {
            own = p.roots().chord_at(tick);
            own.as_ref()
        }
    };
    let drift = match &p.growth {
        Some(g) if g.drift != 0. && p.evolve => {
            (tick as f64 * std::f64::consts::PI / 128.).sin() * g.drift / 100.
        }
        _ => 0.,
    };
    let cv = |t| cv(p, t, tick, kick, chord);
    Modulation {
        cutoff: (p.cutoff * 2f64.powf(drift + point.octaves() + cv(Target::Corte) * 3.))
            .clamp(50., 17000.),
        echo: (p.echo + point.echo() + cv(Target::Eco) * 60.).clamp(0., 100.),
        tune: (p.tune + cv(Target::Afinacion) * 35.).clamp(-70., 70.),
    }
}
fn drum_hits(p: &Patch, kit: &Kit, tick: i64, out: &mut Vec<Voice>) {
    let track = &p.roots().tracks[3];
    let clock = cell(kit.size, track.offset, track.direction, tick);
    let solo = kit.rows.iter().any(|r| r.solo);
    for (n, row) in kit.rows.iter().enumerate() {
        let Some(hit) = row.steps.get(&(clock as i32)) else { continue };
        if row.mute || solo && !row.solo || (tick / 16 + 1) % hit.every != 0 {
            continue;
        }
        let locked = p.locked(3);
        let phase = if p.evolve && !locked { tick } else { clock };
        let grow = p.focus().is_none() && track.mode == Mode::Grow && !locked;
        let density = if grow { p.growth.as_ref().map_or(100., |g| g.density) / 100. } else { 1. };
        let seed = if locked { 0 } else { p.seed };
        if hit.level == 0.
            || row.volume == 0.
            || roll(seed, 3, phase, 10 + n as i64) * 100. >= hit.chance * density
        {
            continue;
        }
        let repeat = hit.repeat as f64;
        for i in 0..hit.repeat {
            let at = (tick % 2) as f64 * kit.swing / 100. + hit.nudge / 100. + i as f64 / repeat;
            out.push(Voice {
                id: 3,
                n: n as i32,
                v: hit.level * row.volume / 100. * if i > 0 { 0.74 } else { 1. },
                len: 0.9 / repeat,
                at: at.clamp(if tick != 0 { -0.25 } else { 0. }, 0.98),
                tune: Some(row.pitch + hit.pitch),
                decay: Some(hit.tail / 100.),
                origin: Origin::Kit,
            })
        }
    }
}
/// A Take has unsnapped onsets. Emit all changes inside this tick, including more than one.
fn take_voices(g: &Garden, tick: i64, id: usize, restart: bool, out: &mut Vec<Voice>) {
    let Some(tape) = &g.take else { return };
    let pos = (tick % (tape.bars as i64 * 16)) as f64;
    for e in &tape.events {
        if e.at >= pos + 1. {
            break;
        }
        if e.at < pos && (!restart || e.at + e.len <= pos) {
            continue;
        }
        let c = &e.chord;
        let top;
        let low;
        let tones: &[i32] = match id {
            1 => &c.notes,
            2 => {
                low = [c.bass_note()];
                &low
            }
            _ => {
                top = [(c.notes[c.notes.len() - 1] + 12).min(127)];
                &top
            }
        };
        for &n in tones {
            out.push(Voice {
                id,
                n,
                at: (e.at - pos).max(0.),
                len: e.len - (pos - e.at).max(0.),
                v: c.velocity.unwrap_or(0.8),
                tune: None,
                decay: None,
                origin: Origin::Take,
            })
        }
    }
}
pub fn plan(p: &Patch, tick: i64, state: &Performance) -> Vec<Voice> {
    let g = p.garden.as_ref().unwrap_or_else(|| fallback());
    let mut out = vec![];
    if let Some(mix) = p.focus() {
        if !state.idle && *mix == crate::decks::Mix::Pads && let Some(kit) = &p.kit {
            drum_hits(p, kit, tick, &mut out);
        }
        return out;
    }
    if let (false, Some(print)) = (state.idle, &p.print) {
        let pos = (tick % (print.bars as i64 * 16)) as f64;
        let start = print.events.partition_point(|e| e.at < pos);
        for e in print.events[start..].iter().take_while(|e| e.at < pos + 1.) {
            out.push(Voice {
                at: e.at - pos,
                len: e.len,
                id: e.id,
                n: e.n,
                v: e.v,
                tune: e.tune,
                decay: e.decay,
                origin: Origin::Loop,
            })
        }
        return out;
    }
    let active = state.active;
    if state.idle && (active.is_none() || !g.ensemble) {
        return out;
    }
    let own;
    let chord = match active {
        Some(c) => Some(c),
        None => {
            own = g.chord_at(tick);
            own.as_ref()
        }
    };
    let base = phrase(p, p.seed, p.evolve, tick / 2, None);
    let notes: &[i32] = chord.map_or(&base.chord, |c| &c.notes);
    let bar = tick / 16;
    let growth = p.growth.as_ref();
    // Drum triggers precede modulation. Recorded cells retain their pitch and velocity.
    for id in [3usize, 0, 1, 2, 4] {
        let track = &g.tracks[id];
        let mode = track.mode;
        if mode == Mode::Manual || state.idle && (mode == Mode::Loop || id == 3) {
            continue;
        }
        let unit = track.division as i64;
        let count = tick / unit;
        let cell = cell_at(track, count);
        let grid = tick % unit == 0;
        let span = unit as f64;
        let swing = (count % 2) as f64 * track.swing * span / 100.;
        let clips = if !state.idle && grid { track.cells.get(&(cell as i32)) } else { None };
        for hit in clips.into_iter().flatten() {
            out.push(Voice {
                origin: Origin::Loop,
                at: swing,
                id,
                n: if id == 3 { drum_key(hit.n) } else { hit.n },
                v: hit.v,
                len: span * hit.len * 0.94,
                tune: None,
                decay: None,
            })
        }
        if state.parts.is_some_and(|parts| !parts[id].is_empty())
            || mode == Mode::Loop
            || clips.is_some_and(|c| !c.is_empty())
        {
            continue;
        }
        let restart = state.resume.contains(&id);
        if let (3, Some(kit)) = (id, &p.kit) {
            drum_hits(p, kit, tick, &mut out);
            continue;
        }
        if active.is_none() && g.take.is_some() && g.use_take && mode == Mode::Follow && id != 0 && id != 3 {
            take_voices(g, tick, id, restart, &mut out);
            continue;
        }
        if !grid || notes.is_empty() && id != 3 {
            continue;
        }
        let locked = p.locked(id);
        let sid = id as i64;
        let memory = growth.is_some_and(|g| {
            g.memory > 0. && bar > 0 && bar % 4 == 3 && roll(p.seed, sid, bar / 4, 1) < g.memory / 100.
        });
        let age = if !p.evolve || locked || memory { 0 } else { count / track.size as i64 };
        let (seed, evolve) = if age != 0 && growth.is_some() { (p.seed + sid * 61, true) } else { (p.seed, p.evolve) };
        // The motif may be 15 steps and the bass 16. Their harmony still turns on
        // a shared bar, independently of each track's phase.
        let generated = phrase(p, seed, evolve, age * 8 + cell % 8, Some(if locked { 0 } else { bar }));
        let shared: &[i32] = if locked && chord.is_none() { &generated.chord } else { notes };
        let follow = mode == Mode::Follow;
        let grow = mode == Mode::Grow && !locked;
        let kick = out.iter().any(|e| e.id == 3 && e.n == 0);
        let density = if grow { growth.map_or(100., |g| g.density) } else { 100. };
        let chance = density / 100. + cv(p, Target::Probabilidad, tick, kick, chord);
        let step = if age != 0 { tick } else { cell };
        if !locked && roll(p.seed, sid, step, 2) >= chance {
            continue;
        }
        let human = growth.filter(|_| grow).map_or(0., |g| g.human / 100.);
        let dynamic = 1.
            + cv(p, Target::Velocidad, tick, kick, chord) * 0.7
            + human * (roll(p.seed, sid, step, 4) - 0.5) * 0.38;
        let at = swing + human * roll(p.seed, sid, step, 3) * 0.13;
        let mut emit = |n: i32, v: f64, len: f64, delay: f64| {
            out.push(Voice {
                origin: Origin::Auto,
                id,
                n: n.clamp(0, 127),
                v: (v * dynamic).clamp(0., 1.),
                at: at + delay,
                len,
                tune: None,
                decay: None,
            })
        };
        let left = (16 - tick % 16) as f64;
        match id {
            3 => {
                for (i, on) in generated.drums.iter().enumerate() {
                    if *on {
                        emit(i as i32, 1., span * 0.68, 0.)
                    }
                }
            }
            0 => {
                let n = if mode == Mode::Grow && chord.is_none() {
                    generated.lead
                } else {
                    let tones = chord.map_or(shared, |c| &c.notes);
                    lead_note(track, tones, cell as usize, p.steps[(cell % 8) as usize], generated.lead, g.arp)
                };
                if let Some(n) = n {
                    let accent = growth.is_some_and(|g| {
                        grow && roll(p.seed, sid, step, 44) < g.tension / 100. && cell % 4 == 3
                    });
                    let n = if accent && chord.is_some() {
                        fit(n + 5, notes)
                    } else if accent {
                        n + 12
                    } else {
                        n
                    };
                    let v = if active.is_some() { state.velocity.unwrap_or(0.85) } else { 0.85 };
                    emit(n, v, span * 0.74, 0.)
                }
            }
            1 if restart || count % track.size as i64 == 0 || tick % 16 == 0 => {
                let rest = (track.size as i64 - count % track.size as i64) as f64 * span;
                let len = left.min(rest);
                let tones: Vec<i32> = if follow {
                    shared.to_vec()
                } else if chord.is_none() {
                    generated.chord.to_vec()
                } else {
                    let mut tones = vec![];
                    for n in generated.chord {
                        let n = fit(n, notes);
                        if !tones.contains(&n) {
                            tones.push(n)
                        }
                    }
                    tones
                };
                let gap = (chord.map_or(0.018, |c| c.strum) * p.bpm / 15.).min(len / tones.len() as f64);
                for (j, n) in tones.into_iter().enumerate() {
                    emit(n, 0.76, len * 0.86, j as f64 * gap)
                }
            }
            2 if restart || count % 4 == 0 || tick % 16 == 0 => {
                let n = match (follow, chord) {
                    (true, Some(c)) => c.bass_note(),
                    (true, None) => if locked { generated.bass } else { base.bass },
                    (false, Some(_)) => fit(generated.bass, notes),
                    (false, None) => generated.bass,
                };
                emit(n, 0.84, (2.65 * span).min(left), 0.)
            }
            4 if restart || count % 4 == 0 => {
                let i = if follow {
                    shared.len() - 1
                } else {
                    let seed = if locked { 0 } else { p.seed };
                    (roll(seed, sid, step, 8) * shared.len() as f64) as usize
                };
                emit(shared[i] + 12, 0.64, span * 3.8, 0.)
            }
            _ => (),
        }
    }
    out
}
