// SPDX-License-Identifier: GPL-3.0-only
//! Music out of the garden: a mix, isolated stems or a MIDI file.
use garden_core::{
    music::Patch,
    polyphony::Budget,
    project::Scene,
    rhythm::INSTRUMENTS,
    roots::NAMES,
    score::{Performance, plan},
};
use garden_engine::{bounce, wav::wave};
use std::sync::Arc;

pub const RATE: u32 = 44100;
/// Which General MIDI drum each row is.
pub const GM: [i32; INSTRUMENTS.len()] = [36, 38, 42, 46, 37, 39, 45, 70];
type Done<T> = Result<T, String>;
#[derive(Copy, Clone, Debug, PartialEq)]
pub enum Output {
    Wav,
    Midi,
    Stems,
}
impl Output {
    pub fn ending(self) -> &'static str {
        match self {
            Output::Wav => "wav",
            Output::Midi => "mid",
            Output::Stems => "zip",
        }
    }
}
pub fn bars(scenes: &[Scene]) -> i32 {
    scenes.iter().map(|s| s.bars * s.repeats).sum()
}
pub fn seconds(scenes: &[Scene]) -> f64 {
    scenes.iter().map(|s| (s.bars * s.repeats) as f64 * 240. / s.patch.bpm).sum()
}
fn walk(scenes: &[Scene], mut f: impl FnMut(&Patch, i64, i64, f64) -> Done<()>) -> Done<()> {
    let (mut offset, mut time) = (0, 0.);
    for s in scenes {
        for _ in 0..s.repeats {
            for t in 0..s.bars as i64 * 16 {
                f(&s.patch, t, offset + t, time + t as f64 * 15. / s.patch.bpm)?
            }
            offset += s.bars as i64 * 16;
            time += 240. * s.bars as f64 / s.patch.bpm
        }
    }
    Ok(())
}
fn quiet() -> Performance<'static> {
    Performance { active: None, parts: None, velocity: None, idle: false, resume: Default::default() }
}
/// The gain that brings the mix under full scale, or up to −1 dB, in dB.
pub fn trim(frames: &[[f32; 2]], loud: bool) -> f32 {
    let peak = frames.iter().flatten().fold(0f32, |m, x| m.max(x.abs()));
    let gain = if loud && peak > 1e-6 { 10f32.powf(-0.05) / peak } else { 1. / peak.max(1.) };
    20. * gain.log10()
}
pub fn render(scenes: &[Scene], only: Option<usize>, loud: bool) -> Done<(Vec<u8>, f32)> {
    if scenes.is_empty() || seconds(scenes) > 480. {
        return Err("Exporta un bloque de hasta 8 minutos.".into());
    }
    let mut parts = scenes.to_vec();
    if let Some(id) = only {
        for s in &mut parts {
            use garden_core::decks::Mix;
            if s.patch.focus().is_some() {
                let d = s.patch.decks.as_mut().unwrap();
                if id != 3 { d.mix = Some(Mix::Decks); }
                if id != NAMES.len() {
                    for side in &mut d.sides { side.on = false; }
                }
            } else if id != NAMES.len() {
                s.patch.decks = None;
            }
            for (i, t) in s.patch.roots_mut().tracks.iter_mut().enumerate() {
                t.mute |= i != id;
                t.solo &= i == id
            }
        }
    }
    // The whole selection is checked before a single sound is made.
    let (mut budget, mut voices) = (Budget::default(), 0);
    walk(&parts, |p, tick, _, time| {
        budget.begin(time);
        for e in plan(p, tick, &quiet()) {
            voices += 1;
            if voices > 48000 {
                return Err("El pasaje es muy denso. Elige menos compases.".into());
            }
            if p.audible(e.id) && e.v > 0. && !budget.reserve(p, &e, time) {
                return Err("Demasiadas voces a la vez. Acorta las notas o baja Release.".into());
            }
        }
        Ok(())
    })?;
    let mut sections = vec![];
    for s in &parts {
        let patch = Arc::new(s.patch.clone());
        sections.extend((0..s.repeats).map(|_| (patch.clone(), s.bars)))
    }
    let frames = bounce(&sections, RATE as f64);
    let loud = loud && only.is_none();
    Ok((wave(&frames, RATE, loud), trim(&frames, loud)))
}

fn vlq(mut n: u32) -> Vec<u8> {
    let mut out = vec![(n & 127) as u8];
    n >>= 7;
    while n > 0 {
        out.insert(0, (n & 127) as u8 | 128);
        n >>= 7
    }
    out
}
fn meta(kind: u8, body: &[u8]) -> Vec<u8> {
    [&[255, kind][..], &vlq(body.len() as u32), body].concat()
}
struct Message {
    tick: i64,
    order: i32,
    bytes: Vec<u8>,
}
/// Type 1: a conductor and five tracks, the drums on channel 10.
pub fn midi(scenes: &[Scene]) -> Done<Vec<u8>> {
    const PPQ: i64 = 480;
    const CHANNELS: [u8; 5] = [0, 1, 2, 9, 3];
    let names = std::iter::once("Modular Garden").chain(NAMES);
    let mut tracks: Vec<Vec<Message>> =
        names.map(|n| vec![Message { tick: 0, order: -1, bytes: meta(3, n.as_bytes()) }]).collect();
    tracks[0].push(Message { tick: 0, order: 0, bytes: meta(0x58, &[4, 2, 24, 8]) });
    let mut total = 0;
    for s in scenes {
        let us = (60e6 / s.patch.bpm).round() as u32;
        tracks[0].push(Message { tick: total, order: 0, bytes: meta(6, s.title.as_bytes()) });
        tracks[0].push(Message { tick: total, order: 0, bytes: meta(0x51, &us.to_be_bytes()[1..]) });
        total += (s.bars * s.repeats) as i64 * 4 * PPQ
    }
    struct Note {
        id: usize,
        n: i32,
        at: i64,
        end: i64,
        v: i32,
    }
    let mut notes: Vec<Note> = vec![];
    let step = PPQ as f64 / 4.;
    walk(scenes, |p, tick, offset, _| {
        for e in plan(p, tick, &quiet()) {
            if e.v == 0. || p.volume == 0. || !p.audible(e.id) {
                continue;
            }
            if notes.len() >= 200_000 {
                return Err("Selecciona menos escenas para MIDI.".into());
            }
            let place = |t: f64| ((offset as f64 + t) * step + 0.5).floor() as i64;
            let at = place(e.at).max(0);
            if at < total {
                let end = place(e.at + e.len).max(at + 1).min(total);
                let n = if e.id == 3 { GM[e.n as usize % 8] } else { e.n };
                notes.push(Note { id: e.id, n, at, end, v: ((e.v * 127. + 0.5).floor() as i32).clamp(1, 127) })
            }
        }
        Ok(())
    })?;
    // By track and pitch in the order they sound: join unisons, release before striking again.
    notes.sort_by_key(|e| (e.id, e.n, e.at));
    let mut i = 0;
    while i < notes.len() {
        let (id, n, at) = (notes[i].id, notes[i].n, notes[i].at);
        let (mut end, mut v) = (notes[i].end, notes[i].v);
        i += 1;
        while notes.get(i).is_some_and(|x| (x.id, x.n, x.at) == (id, n, at)) {
            end = end.max(notes[i].end);
            v = v.max(notes[i].v);
            i += 1
        }
        if let Some(x) = notes.get(i).filter(|x| (x.id, x.n) == (id, n)) {
            end = end.min(x.at)
        }
        let ch = CHANNELS[id];
        let t = &mut tracks[id + 1];
        t.push(Message { tick: at, order: 1, bytes: vec![144 | ch, n as u8, v as u8] });
        t.push(Message { tick: end, order: 0, bytes: vec![128 | ch, n as u8, 0] })
    }
    let mut out = [&b"MThd"[..], &6u32.to_be_bytes(), &[0, 1, 0, tracks.len() as u8], &(PPQ as u16).to_be_bytes()].concat();
    for mut t in tracks {
        t.push(Message { tick: total, order: 2, bytes: vec![255, 47, 0] });
        t.sort_by_key(|m| (m.tick, m.order));
        let (mut data, mut last) = (vec![], 0);
        for m in t {
            data.extend(vlq((m.tick - last) as u32));
            data.extend(m.bytes);
            last = m.tick
        }
        out.extend(b"MTrk");
        out.extend((data.len() as u32).to_be_bytes());
        out.extend(data)
    }
    Ok(out)
}
fn crc(data: &[u8]) -> u32 {
    let table: [u32; 256] = std::array::from_fn(|i| {
        (0..8).fold(i as u32, |x, _| if x & 1 == 1 { 0xedb88320 ^ (x >> 1) } else { x >> 1 })
    });
    !data.iter().fold(!0u32, |c, b| (c >> 8) ^ table[((c ^ *b as u32) & 255) as usize])
}
/// A ZIP that only puts files side by side.
pub fn archive(files: &[(String, Vec<u8>)]) -> Vec<u8> {
    let (mut out, mut index) = (vec![], vec![]);
    for (name, data) in files {
        let offset = out.len() as u32;
        let size = (data.len() as u32).to_le_bytes();
        let common = [
            &[20, 0, 0, 8, 0, 0, 0, 0, 33, 0][..],
            &crc(data).to_le_bytes(),
            &size,
            &size,
            &(name.len() as u16).to_le_bytes(),
            &[0, 0],
        ]
        .concat();
        out.extend([&[80, 75, 3, 4][..], &common, name.as_bytes(), data].concat());
        index.extend(
            [&[80, 75, 1, 2, 20, 0][..], &common, &[0; 10], &offset.to_le_bytes(), name.as_bytes()].concat(),
        )
    }
    let count = (files.len() as u16).to_le_bytes();
    let (size, offset) = ((index.len() as u32).to_le_bytes(), (out.len() as u32).to_le_bytes());
    out.extend(index);
    out.extend([&[80, 75, 5, 6, 0, 0, 0, 0][..], &count, &count, &size, &offset, &[0, 0]].concat());
    out
}
pub fn stems(scenes: &[Scene], progress: &dyn Fn(String)) -> Done<Vec<u8>> {
    if seconds(scenes) > 240. {
        return Err("Elige un bloque de hasta cuatro minutos para separar pistas.".into());
    }
    let mut files = vec![];
    let mut notes = "Pistas aisladas desde el mismo origen con sus efectos y limitador. Ajuste de pico por archivo\n".to_owned();
    let mut names = NAMES.to_vec();
    if scenes.iter().any(|s| s.patch.decks.as_ref().is_some_and(|d| d.sides.iter().any(|side| side.clip.is_some()))) {
        names.push("Platos");
    }
    for (i, name) in names.iter().enumerate() {
        progress(format!("{name} · {}/{}", i + 1, names.len()));
        let (data, gain) = render(scenes, Some(i), false)?;
        files.push((format!("{}-{name}.wav", i + 1), data));
        notes += &format!("{name} · {gain:.2} dB\n")
    }
    files.push(("Notas.txt".into(), notes.into_bytes()));
    files.push(("Garden.mid".into(), midi(scenes)?));
    Ok(archive(&files))
}
/// The file and what to say of it.
pub fn make(scenes: &[Scene], as_: Output, loud: bool, progress: &dyn Fn(String)) -> Done<(Vec<u8>, String)> {
    let mut said = format!("{} · {} compases", as_.ending().to_uppercase(), bars(scenes));
    let data = match as_ {
        Output::Midi => midi(scenes)?,
        Output::Stems => stems(scenes, progress)?,
        Output::Wav => {
            progress("Render…".into());
            let (data, gain) = render(scenes, None, loud)?;
            if gain.abs() >= 0.05 {
                said += &format!(" · ajuste de pico {gain:+.1} dB")
            }
            data
        }
    };
    Ok((data, said))
}
