// SPDX-License-Identifier: GPL-3.0-only
//! The crate: the factory loops and the person's own audio, in a folder of
//! this computer. Any audio left there by hand is in the crate as well.
use crate::library::{Library, write};
use garden_core::{
    bank::{self, BANK},
    decks::{DISC_RATE, Decks, Disc, MAX_DISC, Side, Sound, cut, listen},
    music::Patch,
    project::check,
};
use serde::{Deserialize, Serialize};
use std::{
    f64::consts::PI,
    fs,
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::SystemTime,
};

pub const KINDS: [&str; 8] = ["wav", "mp3", "flac", "ogg", "m4a", "aac", "aif", "aiff"];
const HOUSE: &str = "house:";
const OWN: &str = "disc";
const MOST: usize = 500;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Sleeve {
    /// A file of the folder, or a loop of the house.
    #[serde(skip)]
    pub id: String,
    pub name: String,
    /// Nothing is known of an audio that was left in the folder until it is used.
    pub bpm: f64,
    pub seconds: f64,
    pub peaks: Vec<f32>,
    #[serde(skip)]
    pub key: Option<String>,
}
impl Sleeve {
    fn of(d: &Disc) -> Self {
        Self { id: String::new(), name: d.name.clone(), bpm: d.bpm(), seconds: d.to - d.from, peaks: outline(d, 56), key: None }
    }
    pub fn mine(&self) -> bool {
        !self.id.starts_with(HOUSE)
    }
}
/// The loudest of each part of what turns, from 0 to 1.
pub fn outline(d: &Disc, size: usize) -> Vec<f32> {
    let Some(s) = listen(d) else { return vec![0.; size] };
    let (a, long) = ((d.from * d.rate as f64) as usize, (d.to - d.from) * d.rate as f64 / size as f64);
    let part = |i: usize| {
        let at = |i: usize| (a + (i as f64 * long) as usize).min(d.n);
        s.sides[0][at(i)..at(i + 1)].iter().step_by(3).fold(0f32, |m, x| m.max(x.abs()))
    };
    let all: Vec<f32> = (0..size).map(part).collect();
    let most = all.iter().fold(0.01f32, |m, x| m.max(*x));
    all.iter().map(|x| (x / most * 100.).round() / 100.).collect()
}
fn folder(lib: &Library) -> PathBuf {
    lib.file("audios")
}
fn ends(path: &Path) -> String {
    path.extension().and_then(|e| e.to_str()).unwrap_or_default().to_lowercase()
}
fn stem(path: &Path) -> String {
    path.file_stem().unwrap_or_default().to_string_lossy().chars().take(80).collect()
}
/// The person's files, by name.
fn files(lib: &Library) -> Vec<PathBuf> {
    let all = fs::read_dir(folder(lib)).into_iter().flatten().flatten().map(|f| f.path());
    let mut all: Vec<_> = all.filter(|p| ends(p) == OWN || KINDS.contains(&ends(p).as_str())).collect();
    all.sort_by_key(|p| (stem(p).to_lowercase(), ends(p) != OWN));
    all.truncate(MOST);
    all
}
pub fn names(lib: &Library) -> Vec<String> {
    let mut all: Vec<_> = files(lib).iter().map(|p| stem(p)).collect();
    all.dedup();
    all
}
pub fn list(lib: &Library) -> Vec<Sleeve> {
    static HOUSES: OnceLock<Vec<Sleeve>> = OnceLock::new();
    let house = HOUSES.get_or_init(|| {
        let one = |l: &bank::Loop| {
            Some(Sleeve { id: format!("{HOUSE}{}", l.name), key: l.key.clone(), ..Sleeve::of(&bank::disc(&l.name)?) })
        };
        BANK.loops.iter().filter_map(one).collect()
    });
    let own = files(lib).into_iter().filter_map(|p| {
        let known = (ends(&p) == OWN).then(|| label(&p)).flatten();
        let fresh = || Sleeve { id: String::new(), name: String::new(), bpm: 0., seconds: 0., peaks: vec![], key: None };
        Some(Sleeve { id: p.file_name()?.to_str()?.into(), name: stem(&p), ..known.unwrap_or_else(fresh) })
    });
    own.chain(house.iter().cloned()).collect()
}
/// The first line of a disc says what it is; the audio comes after it.
fn label(path: &Path) -> Option<Sleeve> {
    use std::io::BufRead;
    let mut line = String::new();
    std::io::BufReader::new(fs::File::open(path).ok()?).read_line(&mut line).ok()?;
    serde_json::from_str(&line).ok()
}
/// Discs that were read stay at hand: a long audio takes a moment.
pub fn take(lib: &Library, id: &str, near: f64) -> Result<Disc, String> {
    if let Some(name) = id.strip_prefix(HOUSE) {
        return bank::disc(name).ok_or_else(|| "Ese disco ya no está en la caja.".into());
    }
    type Kept = Vec<(PathBuf, Option<SystemTime>, Disc)>;
    static KEPT: Mutex<Kept> = Mutex::new(vec![]);
    let kept = || KEPT.lock().unwrap_or_else(|e| e.into_inner());
    // An id is a name in the folder, never a way out of it.
    let name = Path::new(id).file_name().ok_or("Ese disco ya no está en la caja.")?;
    let path = folder(lib).join(name);
    let date = fs::metadata(&path).map_err(|_| "Ese disco ya no está en la caja.")?.modified().ok();
    if let Some(k) = kept().iter().find(|k| k.0 == path && k.1 == date) {
        return Ok(k.2.clone());
    }
    let d = if ends(&path) == OWN { open(&path)? } else { read(&path, near)? };
    let mut kept = kept();
    kept.retain(|k| k.0 != path);
    if kept.len() >= 8 {
        kept.remove(0);
    }
    kept.push((path, date, d.clone()));
    Ok(d)
}
fn open(path: &Path) -> Result<Disc, String> {
    let bad = || "Ese disco no se puede leer.".to_owned();
    if fs::metadata(path).map_err(|_| bad())?.len() > 12 * 1024 * 1024 {
        return Err(bad());
    }
    let text = fs::read_to_string(path).map_err(|_| bad())?;
    let d: Disc = serde_json::from_str(text.split_once('\n').ok_or_else(bad)?.1).map_err(|_| bad())?;
    ready(&d).then_some(d).ok_or_else(bad)
}
/// By the name a person or an agent gives it.
pub fn named(lib: &Library, name: &str, near: f64) -> Result<Disc, String> {
    let low = name.to_lowercase();
    let file = files(lib).into_iter().find(|p| stem(p).to_lowercase() == low);
    let file = file.ok_or_else(|| {
        let names = names(lib);
        let names = if names.is_empty() { "nothing of the person's yet".into() } else { names[..names.len().min(20)].join(", ") };
        format!("No audio called {name} in the crate. There is: {names}")
    })?;
    take(lib, &file.file_name().unwrap_or_default().to_string_lossy(), near)
}
/// In the crate, under its name or the next one that is free.
pub fn keep(lib: &Library, d: &Disc) -> Result<String, String> {
    fs::create_dir_all(folder(lib)).map_err(|e| format!("No se pudo guardar · {e}"))?;
    let clean: String = d.name.chars().map(|c| if c.is_control() || r#"/\:*?"<>|"#.contains(c) { ' ' } else { c }).collect();
    let clean = clean.trim_matches([' ', '.']).chars().take(72).collect::<String>();
    let clean = if clean.is_empty() { "Audio".into() } else { clean };
    let mut path = folder(lib).join(format!("{clean}.{OWN}"));
    let same = |p: &Path| open(p).is_ok_and(|o| o.same(d) && o.beats == d.beats);
    let mut n = 1;
    while path.exists() && !same(&path) {
        n += 1;
        path = folder(lib).join(format!("{clean} {n}.{OWN}"))
    }
    let line = |e: serde_json::Error| e.to_string();
    let text = format!("{}\n{}", serde_json::to_string(&Sleeve::of(d)).map_err(line)?, serde_json::to_string(d).map_err(line)?);
    write(&path, text.as_bytes())?;
    Ok(path.file_name().unwrap_or_default().to_string_lossy().into())
}
pub fn discard(lib: &Library, id: &str) -> Result<(), String> {
    let name = Path::new(id).file_name().ok_or("No se pudo sacar de la caja.")?;
    fs::remove_file(folder(lib).join(name)).map_err(|_| "No se pudo sacar de la caja.".into())
}
/// Reads it whole and checks it here, so nobody waits for that while the music
/// is being written.
pub fn ready(d: &Disc) -> bool {
    let side = Side { clip: Some(d.clone()), ..Default::default() };
    let decks = Decks { sides: [side, Default::default()], ..Default::default() };
    check(&Patch { decks: Some(decks), ..Default::default() }).is_ok() && garden_engine::platter::pressed(d).is_some()
}
/// Any audio the computer knows how to open, on a disc.
pub fn read(path: &Path, near: f64) -> Result<Disc, String> {
    const BAD: &str = "No pude abrir el audio. Prueba con un WAV, MP3, FLAC u OGG de hasta 60 MB.";
    let (sides, rate) = decode(path, MAX_DISC, 60).ok_or(BAD)?;
    let n = ((sides[0].len() as f64 / rate).min(MAX_DISC) * DISC_RATE as f64) as usize;
    if (n as f64) < DISC_RATE as f64 * 0.05 {
        return Err("El audio es demasiado corto.".into());
    }
    let sound = Sound { rate: DISC_RATE, sides: sides.map(|x| resample(&x, rate, DISC_RATE as f64, n)) };
    let d = cut(&sound, &stem(path), near);
    ready(&d).then_some(d).ok_or_else(|| BAD.into())
}
/// The two sides of a file, up to these seconds and megabytes, and its rate.
pub fn decode(path: &Path, seconds: f64, megabytes: u64) -> Option<([Vec<f32>; 2], f64)> {
    use symphonia::core::{audio::SampleBuffer, io::MediaSourceStream, probe::Hint};
    let size = fs::metadata(path).ok()?.len();
    if size == 0 || size > megabytes * 1024 * 1024 {
        return None;
    }
    let mut hint = Hint::new();
    hint.with_extension(&ends(path));
    let stream = MediaSourceStream::new(Box::new(fs::File::open(path).ok()?), Default::default());
    let probed = symphonia::default::get_probe().format(&hint, stream, &Default::default(), &Default::default()).ok()?;
    let mut format = probed.format;
    let track = format.default_track()?;
    let (id, mut rate) = (track.id, track.codec_params.sample_rate.unwrap_or(44100) as f64);
    let mut decoder = symphonia::default::get_codecs().make(&track.codec_params, &Default::default()).ok()?;
    let mut sides = [vec![], vec![]];
    while let Ok(packet) = format.next_packet() {
        if packet.track_id() != id {
            continue;
        }
        let Ok(audio) = decoder.decode(&packet) else { continue };
        let spec = *audio.spec();
        rate = spec.rate as f64;
        let channels = spec.channels.count().max(1);
        let mut buffer = SampleBuffer::<f32>::new(audio.capacity() as u64, spec);
        buffer.copy_interleaved_ref(audio);
        for f in buffer.samples().chunks_exact(channels) {
            sides[0].push(f[0]);
            sides[1].push(f[1.min(channels - 1)])
        }
        if sides[0].len() as f64 > rate * (seconds + 0.1) {
            break;
        }
    }
    (!sides[0].is_empty()).then_some((sides, rate))
}
/// A windowed sinc, so nothing over the new band folds back.
pub fn resample(from: &[f32], rate: f64, to: f64, count: usize) -> Vec<f32> {
    if rate == to {
        return from.iter().copied().chain(std::iter::repeat(0.)).take(count).collect();
    }
    const FINE: usize = 512;
    let step = rate / to;
    let cut = (1. / step).min(1.) * 0.95;
    let wide = (12. / cut).ceil() as usize;
    let table: Vec<f32> = (0..=(wide + 1) * FINE)
        .map(|i| {
            let d = i as f64 / FINE as f64;
            let t = PI * d * cut;
            let sinc = if t < 1e-9 { 1. } else { t.sin() / t };
            (sinc * (0.5 + 0.5 * (PI * d / (wide + 1) as f64).cos())) as f32
        })
        .collect();
    let weigh = |d: f64| {
        let x = d.abs() * FINE as f64;
        let (i, f) = (x as usize, x.fract() as f32);
        table[i] + (table.get(i + 1).copied().unwrap_or(0.) - table[i]) * f
    };
    (0..count)
        .map(|i| {
            let at = i as f64 * step;
            let near = at as usize;
            let (a, b) = ((near + 1).saturating_sub(wide), (near + wide).min(from.len().saturating_sub(1)));
            let (mut sum, mut all) = (0f32, 0f32);
            for (j, x) in from.iter().enumerate().take(b + 1).skip(a) {
                let w = weigh(at - j as f64);
                sum += w * x;
                all += w
            }
            if all.abs() > 1e-6 { sum / all } else { 0. }
        })
        .collect()
}
