//! `.garden` files, the same ones the web writes. A malformed file never reaches the sound.
use crate::{
    decks::{Disc, MAX_DISC},
    harmony::modes_for,
    motion::SAMPLES_PER_STEP,
    music::{Patch, presets},
    rhythm::{Clip, MAX_SAMPLE, SAMPLE_RATE, decode64, digest, unpack},
    roots::Chord,
};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::{collections::HashSet, sync::Arc};

pub const RELEASE: &str = env!("CARGO_PKG_VERSION");
pub const PROJECT_LIMIT: usize = 12 * 1024 * 1024;
pub const SCENE_LIMIT: usize = 12;
const MAX_BARS: i32 = 32;
const MAX_EVENTS: usize = 1024;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Scene {
    pub title: String,
    pub bars: i32,
    pub repeats: i32,
    pub patch: Patch,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Book {
    pub title: String,
    pub patch: Patch,
    pub scenes: Vec<Scene>,
    pub repeat: bool,
}
impl Default for Book {
    fn default() -> Self {
        let [(_, patch), ..] = presets();
        Self { title: "Mi jardín".into(), patch, scenes: vec![], repeat: false }
    }
}
pub fn title_of(s: &str) -> String {
    let t: String = s
        .trim()
        .chars()
        .map(|c| if "\\/:*?\"<>|".contains(c) || c.is_control() { '-' } else { c })
        .take(64)
        .collect();
    if t.is_empty() { "Modular Garden".into() } else { t }
}
type Checked = Result<(), String>;
fn need(ok: bool, what: &str) -> Checked {
    if ok { Ok(()) } else { Err(format!("Semilla inválida · {what}")) }
}
fn within(x: f64, a: f64, b: f64) -> bool {
    x.is_finite() && x >= a && x <= b
}
fn chord(c: &Chord) -> Checked {
    need(
        c.name.chars().count() <= 40
            && c.notes.len() <= 12
            && c.notes.iter().chain(&c.bass).all(|n| (0..=127).contains(n))
            && (0..12).contains(&c.root)
            && within(c.strum, 0., 0.12)
            && c.velocity.is_none_or(|v| within(v, 0., 1.)),
        "acorde",
    )
}
/// Audio that was read and found whole. A patch is checked on every order, and
/// a disc is too long to be added up each time.
fn whole(pcm: &Arc<str>, hash: &str, read: impl Fn() -> bool) -> bool {
    type Known = Vec<(std::sync::Weak<str>, String)>;
    static KNOWN: std::sync::Mutex<Known> = std::sync::Mutex::new(vec![]);
    let known = || KNOWN.lock().unwrap_or_else(|e| e.into_inner());
    if known().iter().any(|(w, h)| std::ptr::addr_eq(w.as_ptr(), Arc::as_ptr(pcm)) && h == hash) {
        return true;
    }
    let ok = digest(pcm) == hash && read();
    if ok {
        let mut known = known();
        known.retain(|(w, _)| w.strong_count() > 0);
        known.push((Arc::downgrade(pcm), hash.into()))
    }
    ok
}
fn disc(d: &Disc) -> Checked {
    let (rate, bytes) = (d.rate as f64, 2 * d.n.div_ceil(2));
    let end = d.n as f64 / rate;
    need(
        (8000..=48000).contains(&d.rate)
            && within(d.n as f64, 1., MAX_DISC * rate)
            && d.name.chars().count() <= 80
            && d.pcm.len() == bytes.div_ceil(3) * 4
            && within(d.from, 0., end)
            && within(d.to, d.from + 0.02, end)
            && (1..=512).contains(&d.beats)
            && whole(&d.pcm, &d.hash, || decode64(&d.pcm).is_some_and(|b| b.len() == bytes)),
        "disco dañado",
    )
}
fn sample(c: &Clip) -> Checked {
    let pcm = unpack(&c.pcm).filter(|_| digest(&c.pcm) == c.hash);
    let len = pcm.map_or(0, |p| p.len()) as f64;
    let end = len / SAMPLE_RATE;
    need(
        c.name.chars().count() <= 80
            && within(len, 1., MAX_SAMPLE * SAMPLE_RATE)
            && within(c.from, 0., end)
            && within(c.to, c.from + 0.001, end),
        "muestra dañada",
    )
}
/// Every range the instrument relies on.
pub fn check(p: &Patch) -> Checked {
    let pct = |x: f64| within(x, 0., 100.);
    let unit = |x: f64| within(x, 0., 1.);
    let plugged: Vec<_> = p.routes.iter().filter(|r| **r >= 0).collect();
    need(plugged.iter().collect::<HashSet<_>>().len() == plugged.len(), "cable duplicado")?;
    need(
        within(p.bpm, 48., 180.)
            && (0..12).contains(&p.root)
            && (0..=2147483647).contains(&p.seed)
            && (4..=5).contains(&p.levels.len())
            && p.levels.iter().all(|&l| pct(l))
            && p.wave.len() == 2
            && p.wave.iter().all(|w| *w < 4)
            && within(p.tune, -35., 35.)
            && within(p.cutoff, 100., 10000.)
            && within(p.q, 0.1, 12.)
            && [p.echo, p.room, p.volume].into_iter().all(pct)
            && [p.env.attack, p.env.decay, p.env.sustain, p.env.release].into_iter().all(unit)
            && p.routes.len() == 4
            && p.routes.iter().all(|r| (-1..4).contains(r))
            && p.steps.len() == 8
            && p.steps.iter().all(|s| (-1..=9).contains(s))
            && p.drums.len() == 3
            && p.drums.iter().all(|d| *d < 256)
            && p.timbres.as_ref().is_none_or(|t| t.len() == 5),
        "valor fuera de rango",
    )?;
    if let Some(g) = &p.garden {
        need(g.tracks.len() == 5 && g.chords.len() <= 32, "longitud")?;
        for (i, t) in g.tracks.iter().enumerate() {
            let hits = |h: &Vec<crate::roots::Hit>| {
                h.len() <= 32
                    && h.iter().all(|h| (0..=127).contains(&h.n) && unit(h.v) && within(h.len, 0.001, 64.))
            };
            need(
                modes_for(i).contains(&t.mode)
                    && (1..=64).contains(&t.size)
                    && [1, 2, 4, 8].contains(&t.division)
                    && within(t.pan, -100., 100.)
                    && within(t.swing, 0., 50.)
                    && (-64..=64).contains(&t.offset)
                    && t.cells.iter().all(|(k, h)| (0..64).contains(k) && hits(h)),
                "pista",
            )?
        }
        for c in &g.chords {
            chord(c)?
        }
        if let Some(t) = &g.take {
            need((1..=MAX_BARS).contains(&t.bars) && (1..=MAX_EVENTS).contains(&t.events.len()), "toma")?;
            let (mut end, last) = (0., t.bars as f64 * 16.);
            for e in &t.events {
                need(
                    within(e.at, 0., last) && e.len > 0. && e.at >= end - 1e-6 && e.at + e.len <= last + 1e-6,
                    "tiempo de acorde",
                )?;
                end = e.at + e.len;
                chord(&e.chord)?;
                need(!e.chord.notes.is_empty(), "acorde vacío")?
            }
        }
    }
    if let Some(k) = &p.kit {
        need((1..=32).contains(&k.size) && within(k.swing, 0., 50.) && k.rows.len() == 8, "batería")?;
        for r in &k.rows {
            need(
                r.name.chars().count() <= 32
                    && pct(r.volume)
                    && within(r.pitch, -12., 12.)
                    && r.steps.iter().all(|(k, h)| {
                        (0..32).contains(k)
                            && unit(h.level)
                            && pct(h.chance)
                            && (1..=4).contains(&h.repeat)
                            && within(h.nudge, -25., 25.)
                            && (1..=16).contains(&h.every)
                            && within(h.pitch, -12., 12.)
                            && within(h.tail, 15., 200.)
                    }),
                "golpe",
            )?;
            if let Some(c) = &r.clip {
                sample(c)?
            }
        }
    }
    if let Some(d) = &p.decks {
        need(within(d.cross, -100., 100.), "crossfader")?;
        for s in &d.sides {
            need(pct(s.level) && pct(s.echo) && within(s.speed, 25., 200.) && within(s.tone, -100., 100.), "plato")?;
            if let Some(c) = &s.clip {
                disc(c)?
            }
        }
    }
    if let Some(g) = &p.growth {
        need(
            [g.density, g.mutation, g.memory, g.drift, g.tension, g.human].into_iter().all(pct)
                && (1..=16).contains(&g.pace)
                && g.locks.len() == 5,
            "cultivo",
        )?
    }
    if let Some(l) = &p.links {
        need(
            l.len() <= 8 && l.iter().all(|l| within(l.amount, -100., 100.) && (1..=128).contains(&l.period)),
            "modulación",
        )?
    }
    if let Some(m) = &p.motion {
        need(
            [1, 2, 4, 8].contains(&m.bars)
                && m.path.len() == m.bars as usize * 16 * SAMPLES_PER_STEP
                && m.path.iter().all(|p| unit(p.x) && unit(p.y)),
            "gesto",
        )?
    }
    if let Some(t) = &p.print {
        let last = t.bars as f64 * 16.;
        need((1..=32).contains(&t.bars) && (1..=16000).contains(&t.events.len()), "impresión")?;
        let mut packed = (-1i64, 0);
        for e in &t.events {
            need(
                e.at >= 0. && e.at < last
                    && within(e.len, 0.000001, last)
                    && e.id < 5
                    && (0..=if e.id == 3 { 7 } else { 127 }).contains(&e.n)
                    && unit(e.v)
                    && e.tune.is_none_or(|t| within(t, -24., 24.))
                    && e.decay.is_none_or(|t| within(t, 0.15, 2.)),
                "nota",
            )?;
            let step = e.at.floor() as i64;
            packed = if step == packed.0 { (step, packed.1 + 1) } else { (step, 1) };
            need(packed.1 <= 128, "demasiadas notas en un paso")?
        }
    }
    Ok(())
}
/// Every recording a patch carries: its mark and its audio.
fn clips(p: &mut Patch) -> impl Iterator<Item = (&String, &mut Arc<str>)> {
    let kit = p.kit.iter_mut().flat_map(|k| k.rows.iter_mut().filter_map(|r| r.clip.as_mut()));
    let discs = p.decks.iter_mut().flat_map(|d| d.sides.iter_mut().filter_map(|s| s.clip.as_mut()));
    kit.map(|c| (&c.hash, &mut c.pcm)).chain(discs.map(|d| (&d.hash, &mut d.pcm)))
}
pub fn encode(book: &Book) -> Result<String, String> {
    // The same snare used in ten scenes still occupies a single sample slot.
    let mut bank = Map::new();
    let mut book = book.clone();
    for p in std::iter::once(&mut book.patch).chain(book.scenes.iter_mut().map(|s| &mut s.patch)) {
        for (hash, pcm) in clips(p) {
            let pcm = std::mem::replace(pcm, "".into());
            if !bank.contains_key(hash) {
                bank.insert(hash.clone(), json!(&*pcm));
            }
        }
    }
    let mut doc = json!({"format": "modular-garden", "version": 1, "engine": RELEASE});
    let body = serde_json::to_value(&book).map_err(|e| e.to_string())?;
    if let (Value::Object(doc), Value::Object(body)) = (&mut doc, body) {
        doc.extend(body);
        doc.insert("samples".into(), Value::Object(bank));
    }
    let text = doc.to_string();
    if text.len() > PROJECT_LIMIT {
        return Err("Proyecto mayor de 12 MB. Retira una muestra o divide la sesión.".into());
    }
    Ok(text)
}
pub fn decode(text: &str) -> Result<Book, String> {
    need(text.len() <= PROJECT_LIMIT, "archivo mayor de 12 MB")?;
    let mut doc: Value = serde_json::from_str(text).map_err(|_| "Semilla inválida · no es un jardín")?;
    need(doc["format"] == "modular-garden" && doc["version"] == 1, "formato o versión")?;
    // One copy of each recording, whoever uses it.
    let mut bank: std::collections::HashMap<String, Arc<str>> = Default::default();
    if let Value::Object(all) = doc["samples"].take() {
        bank.extend(all.into_iter().filter_map(|(k, v)| Some((k, Arc::from(v.as_str()?)))))
    }
    let mut book: Book =
        serde_json::from_value(doc).map_err(|e| format!("Semilla inválida · {e}"))?;
    need(book.title.chars().count() <= 64 && book.scenes.len() <= SCENE_LIMIT, "longitud")?;
    for s in &book.scenes {
        need(
            s.title.chars().count() <= 48 && (1..=32).contains(&s.bars) && (1..=8).contains(&s.repeats),
            "escena",
        )?
    }
    for p in std::iter::once(&mut book.patch).chain(book.scenes.iter_mut().map(|s| &mut s.patch)) {
        for (hash, pcm) in clips(p) {
            if let Some(kept) = bank.get(hash) {
                *pcm = kept.clone()
            }
        }
        if let Some(t) = &mut p.print {
            t.events.sort_by(|a, b| a.at.total_cmp(&b.at))
        }
        check(p)?
    }
    Ok(book)
}
/// Bars of one turn of the harmony, the gesture or the printed take.
pub fn length_of(p: &Patch) -> i32 {
    let g = p.roots();
    let harmony = match (&p.print, &g.take) {
        (Some(t), _) => t.bars,
        (_, Some(t)) if g.use_take => t.bars,
        _ if g.chords.is_empty() => 4,
        _ => g.chords.len() as i32,
    };
    harmony.max(p.motion.as_ref().filter(|m| m.enabled).map_or(0, |m| m.bars))
}
