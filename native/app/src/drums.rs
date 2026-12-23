// SPDX-License-Identifier: GPL-3.0-only
//! Ritmo: eight voices on a grid, their pads, and every hit by itself.
use crate::{
    app::*,
    controls::{Range, dial},
    frame::{GAP, pick_in},
    kit::*,
    parts::*,
    pieces::*,
};
use garden_core::{
    rhythm::{Clip, Kit as Beat, MAX_SAMPLE, Row, SAMPLE_RATE, Strike, digest, euclid, pack, unpack},
    roots::Mode,
    score::cell_at,
};
use rune::{Color, Drag, El, Key, KeyEvent, LineCap, Phase, Shape, TextStyle, Tx, el, row, text};
use std::{path::Path, sync::Arc, time::Instant};

#[derive(Clone, Copy)]
struct Hand {
    lane: usize,
    step: i32,
    level: f64,
    moved: bool,
    since: Instant,
}
#[derive(Clone)]
struct Cut {
    end: bool,
    at: f64,
}
pub struct Drums {
    pub lane: usize,
    step: i32,
    density: i32,
    rotation: i32,
    rec: bool,
    hand: Option<Hand>,
    cut: Option<Cut>,
    down: Option<usize>,
    /// The sample on the screen, as the few peaks its drawing needs.
    wave: std::cell::RefCell<Option<(String, Arc<Vec<[f32; 2]>>, f64)>>,
}
impl Default for Drums {
    fn default() -> Self {
        Self { lane: 0, step: 0, density: 5, rotation: 0, rec: false, hand: None, cut: None, down: None, wave: Default::default() }
    }
}
const PADS: [&str; 8] = ["Bombo", "Caja", "Hat", "Open", "Rim", "Palma", "Tom", "Shaker"];
const LETTERS: &str = "zxcvasdf";
const BANDS: [usize; 8] = [0, 1, 3, 2, 4, 0, 1, 3];
/// How long a finger rests on a hit to choose it.
const REST: u128 = 320;

impl Studio {
    fn beat(&self) -> std::borrow::Cow<'_, Beat> {
        let p = self.p();
        match &p.kit {
            Some(k) => std::borrow::Cow::Borrowed(k),
            None => std::borrow::Cow::Owned(Beat::from_masks(&p.drums)),
        }
    }
    fn set_row(&mut self, i: usize, f: impl FnOnce(&mut Row)) {
        self.change(|p| f(&mut p.kit_mut().rows[i]))
    }
    fn set_hit(&mut self, i: usize, n: i32, hit: Option<Strike>) {
        self.drums.lane = i;
        self.drums.step = n;
        self.set_row(i, |r| {
            match hit {
                Some(h) => r.steps.insert(n, h),
                None => r.steps.remove(&n),
            };
        })
    }
    fn hit_at(&self, i: usize, n: i32) -> Option<Strike> {
        self.beat().rows[i].steps.get(&n).copied()
    }
    fn flip(&mut self, i: usize, n: i32) {
        let next = if self.hit_at(i, n).is_some() { None } else { Some(Strike::new(0.8)) };
        self.set_hit(i, n, next)
    }
    fn accent(&mut self, i: usize, n: i32, level: f64) {
        let level = (level.clamp(0.01, 1.) * 100.).round() / 100.;
        if let Some(h) = self.hit_at(i, n) {
            self.set_hit(i, n, Some(Strike { level, ..h }))
        }
    }
    fn adjust(&mut self, f: impl FnOnce(&mut Strike)) {
        let (i, n) = (self.drums.lane, self.drums.step.min(self.beat().size - 1));
        let mut h = self.hit_at(i, n).unwrap_or(Strike::new(0.8));
        f(&mut h);
        self.set_hit(i, n, Some(h))
    }
    pub fn strike(&mut self, i: usize, v: f64) {
        self.with(|g| g.touch(|r, now| r.pad(i, v, now)));
        self.drums.lane = i;
        if self.drums.rec && self.g.running {
            let at = self.with(|g| g.position()).round() as i64;
            let mut track = self.p().roots().tracks[3].clone();
            track.size = self.beat().size;
            let n = cell_at(&track, at) as i32;
            let hit = self.hit_at(i, n).unwrap_or(Strike::new(v));
            self.set_hit(i, n, Some(Strike { level: v, ..hit }))
        }
    }
    fn attach(&mut self, path: &Path) {
        let lane = self.drums.lane;
        match read_clip(path) {
            Ok(clip) => {
                self.set_row(lane, |r| r.clip = Some(clip));
                self.say("Muestra guardada en la semilla · hasta cuatro segundos.")
            }
            Err(e) => self.say(e),
        }
    }
}
/// Any sound the computer knows how to open, in one voice and four seconds.
pub fn read_clip(path: &Path) -> Result<Clip, String> {
    use symphonia::core::{audio::SampleBuffer, io::MediaSourceStream, probe::Hint};
    let bad = || "No pude abrir el audio. Prueba con un WAV corto de hasta 12 MB.".to_owned();
    let size = std::fs::metadata(path).map_err(|_| bad())?.len();
    if size == 0 || size > 12 * 1024 * 1024 {
        return Err("Elige un sonido de hasta 12 MB.".into());
    }
    let file = std::fs::File::open(path).map_err(|_| bad())?;
    let mut hint = Hint::new();
    if let Some(e) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(e);
    }
    let stream = MediaSourceStream::new(Box::new(file), Default::default());
    let mut format = symphonia::default::get_probe()
        .format(&hint, stream, &Default::default(), &Default::default())
        .map_err(|_| bad())?
        .format;
    let track = format.default_track().ok_or_else(bad)?;
    let (id, mut rate) = (track.id, track.codec_params.sample_rate.unwrap_or(44100) as f64);
    let mut decoder = symphonia::default::get_codecs().make(&track.codec_params, &Default::default()).map_err(|_| bad())?;
    let mut mono: Vec<f32> = vec![];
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
        mono.extend(buffer.samples().chunks(channels).map(|f| f.iter().sum::<f32>() / channels as f32));
        if mono.len() as f64 > rate * (MAX_SAMPLE + 0.1) {
            break;
        }
    }
    let count = ((mono.len() as f64 / rate).min(MAX_SAMPLE) * SAMPLE_RATE) as usize;
    if (count as f64) < SAMPLE_RATE * 0.025 {
        return Err(if mono.is_empty() { bad() } else { "El sonido debe durar al menos 25 ms.".into() });
    }
    let samples = resample(&mono, rate, count);
    let pcm = pack(&samples);
    let name: String = path.file_name().unwrap_or_default().to_string_lossy().chars().take(80).collect();
    Ok(Clip { name, hash: digest(&pcm), pcm: pcm.into(), from: 0., to: count as f64 / SAMPLE_RATE })
}
/// A windowed sinc, so nothing over the new band folds back.
fn resample(from: &[f32], rate: f64, count: usize) -> Vec<f32> {
    let step = rate / SAMPLE_RATE;
    let cut = (1. / step).min(1.) * 0.95;
    let wide = (12. / cut).ceil();
    (0..count)
        .map(|i| {
            let at = i as f64 * step;
            let (a, b) = ((at - wide).ceil().max(0.) as usize, ((at + wide) as usize).min(from.len().saturating_sub(1)));
            let (mut sum, mut all) = (0., 0.);
            for (j, x) in from.iter().enumerate().take(b + 1).skip(a) {
                let d = at - j as f64;
                let t = std::f64::consts::PI * d * cut;
                let sinc = if t.abs() < 1e-9 { 1. } else { t.sin() / t };
                let w = sinc * (0.5 + 0.5 * (std::f64::consts::PI * d / (wide + 1.)).cos());
                sum += w * *x as f64;
                all += w
            }
            if all.abs() > 1e-9 { (sum / all) as f32 } else { 0. }
        })
        .collect()
}
pub fn key(s: &mut Studio, name: &str, down: bool) -> bool {
    let Some(i) = LETTERS.chars().position(|c| name.starts_with(c)) else { return false };
    if down {
        s.drums.down = Some(i);
        s.strike(i, 0.85)
    } else if s.drums.down == Some(i) {
        s.drums.down = None
    }
    true
}
/// Where each step is: groups of four stand a little apart.
fn ruler(room: f32, size: i32) -> (f32, impl Fn(i32) -> f32 + Copy + 'static) {
    let one = (room - 7. * ((size - 1) / 4) as f32) / size as f32;
    (one, move |i: i32| one * i as f32 + 7. * (i / 4) as f32)
}
pub fn view(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let p = s.p();
    let kit = s.beat();
    let track = &p.roots().tracks[3];
    let d = &s.drums;
    let (lane, size) = (d.lane, kit.size);
    let step = d.step.min(size - 1);
    let hit = kit.rows[lane].steps.get(&step).copied();
    let playing = if s.g.tick < 0 {
        -1
    } else {
        let mut t = track.clone();
        t.size = size;
        cell_at(&t, s.g.tick) as i32
    };
    let mut out = area([0., 0., w, 0.]);

    let mut line = row().size(w - 28., 36.).gap(12.).items_center();
    const SWING: [i32; 9] = [0, 5, 10, 15, 20, 25, 33, 40, 50];
    line = line
        .child(pick_in(k, "beat-size", "Pasos", "Pasos de batería", &size.to_string(), 66., (1..=32).map(|n| n.to_string()).collect(), false, |s, i| {
            s.change(|p| p.kit_mut().size = i as i32 + 1)
        }))
        .child(pick_in(k, "beat-swing", "Swing", "Swing", &format!("{:.0}%", kit.swing), 74., SWING.map(|n| format!("{n}%")).to_vec(), false, |s, i| {
            s.change(|p| p.kit_mut().swing = SWING[i] as f64)
        }))
        .child(k.push("beat-rec", "", if d.rec { "■ Fin de pads" } else { "● Grabar pads" }, if d.rec { Look::Lit } else { Look::Plain }, false, |s, _| {
            if !s.drums.rec && !s.g.running {
                s.with(|g| g.play())
            }
            s.drums.rec ^= true
        }))
        .child(k.push("beat-clear", "", "Vaciar patrón", Look::Plain, false, |s, _| s.change(|p| p.kit_mut().rows.iter_mut().for_each(|r| r.steps.clear()))));
    if p.kit.is_some() {
        line = line.child(k.push("beat-eight", "", "Volver al ritmo de 8", Look::Plain, false, |s, _| s.change(|p| p.kit = None)))
    }
    let quiet = matches!(track.mode, Mode::Loop | Mode::Manual) || !p.roots().open(3);
    let said = if quiet {
        format!("Drums está en {} o silenciado. Revisa la pista en Jardín.", track.mode.name())
    } else if p.kit.is_none() {
        "Edita un paso para ampliar el ritmo de 8 a 16.".into()
    } else {
        "Mantén un golpe para editarlo. Arrastra arriba para acentuar.".into()
    };
    line = line.child(words(said, 12.5, 440., if quiet { k.caution } else { k.muted }).truncate().shrink());

    const HEAD: f32 = 172.;
    const TALL: f32 = 48.;
    let room = w - 28. - HEAD;
    let (one, x) = ruler(room, size);
    let face = (one - 5.).clamp(16., 38.);
    let top = 92.;
    let h = top + 8. * TALL + 74.;
    let mut r = k.rack([0., 0., w, h], "Ritmo").child(aside(k, w, "1/16")).child(line.absolute(14., 44.));
    for (i, line) in kit.rows.iter().enumerate() {
        let y = top + i as f32 * TALL;
        let tone = k.band(BANDS[i]);
        r = r
            .child(k.button(format!("lane-{i}"), &line.name, [14., y + 6., 88., 32.], lane == i, move |s, _| s.strike(i, 0.85)))
            .child(k.hard(format!("lane-mute-{i}"), "M", format!("Silenciar {}", line.name), [109., y + 8., 27., 27.], line.mute, k.alert, move |s, _| s.set_row(i, |r| r.mute ^= true)))
            .child(k.hard(format!("lane-solo-{i}"), "S", format!("Solo {}", line.name), [140., y + 8., 27., 27.], line.solo, k.band(4), move |s, _| s.set_row(i, |r| r.solo ^= true)));
        for j in 0..size {
            let hit = line.steps.get(&j).copied();
            let level = hit.map_or(0., |h| h.level) as f32;
            let light = Color::srgb(0x1b1a1e).blend(tone, 0.35 + 0.65 * level);
            let maybe = hit.is_some_and(|h| h.chance < 100. || h.every > 1);
            let mut said = format!("{} {}", line.name, j + 1);
            if let Some(h) = hit {
                said += &format!(", acento {:.0} %", h.level * 100.);
                if maybe {
                    said += ", con condición"
                }
                if h.repeat > 1 {
                    said += &format!(", {} golpes", h.repeat)
                }
            }
            let left = (one - face) / 2.;
            let mut e = area([14. + HEAD + x(j), y, one, TALL])
                .key(format!("step-{i}-{j}"))
                .role("button")
                .label(said)
                .a11y_selected(hit.is_some())
                .focusable(true)
                .focus_ring(2., -2., k.tone)
                .radius(8.);
            if lane == i && step == j {
                e = e.fill(tone.alpha(0.14))
            }
            if playing == j {
                e = e.fill(white(0.13))
            }
            e = e.child(k.step_face(face, hit.is_some(), light, maybe).absolute(left, (TALL - 9. - face) / 2.));
            let lamps = hit.map_or(1, |h| h.repeat);
            for n in 0..lamps {
                let w = 5.;
                let from = one / 2. - (w + 2.) * lamps as f32 / 2. + 1.;
                let lit = playing == j && hit.is_some();
                e = e.child(area([from + (w + 2.) * n as f32, TALL - 7., w, 2.5]).radius(1.2).fill(if hit.is_none() { white(0.09) } else if lit { white(0.95) } else { tone.alpha(0.75) }))
            }
            e = e
                .on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
                    tx.instant();
                    if matches!(d.phase, Phase::Down) {
                        let level = s.hit_at(i, j).map_or(0., |h| h.level);
                        s.drums.hand = Some(Hand { lane: i, step: j, level, moved: false, since: Instant::now() });
                        return;
                    }
                    let Some(mut hand) = s.drums.hand.filter(|h| (h.lane, h.step) == (i, j)) else { return };
                    let is = s.hit_at(i, j).is_some();
                    if is && (hand.moved || d.dy.abs() >= 4.) && !d.cancelled {
                        if !hand.moved {
                            hand.moved = true;
                            s.with(|g| g.begin())
                        }
                        s.accent(i, j, hand.level - d.dy as f64 / 96.)
                    }
                    s.drums.hand = Some(hand);
                    if matches!(d.phase, Phase::Up) || d.cancelled {
                        s.drums.hand = None;
                        if hand.moved {
                            s.with(|g| g.end())
                        } else if d.cancelled {
                        } else if is && hand.since.elapsed().as_millis() >= REST {
                            s.drums.lane = i;
                            s.drums.step = j
                        } else {
                            s.flip(i, j)
                        }
                    }
                })
                .on_secondary_press(move |s: &mut Studio, _, tx| {
                    s.drums.lane = i;
                    s.drums.step = j;
                    tx.instant()
                })
                .on_key(move |s: &mut Studio, ev: &KeyEvent, tx: &mut Tx| {
                    let level = s.hit_at(i, j).map(|h| h.level);
                    match (&ev.key, level) {
                        (Key::Enter, _) => s.flip(i, j),
                        (Key::Up, Some(v)) => s.accent(i, j, v + 0.05),
                        (Key::Down, Some(v)) => s.accent(i, j, v - 0.05),
                        (Key::Left, _) if j > 0 => tx.focus(&format!("step-{i}-{}", j - 1), true),
                        (Key::Right, _) if j + 1 < size => tx.focus(&format!("step-{i}-{}", j + 1), true),
                        _ => return false,
                    }
                    tx.instant();
                    true
                });
            r = r.child(e)
        }
    }
    let y = top + 8. * TALL + 6.;
    let tone = k.band(BANDS[lane]);
    r = r.child(k.cap(format!("Acentos · {}", kit.rows[lane].name), [16., y + 16., HEAD - 10., 20.]));
    let mut bars = area([14. + HEAD, y, room, 54.]).key("accents").role("group").label(format!("Acentos de {}", kit.rows[lane].name));
    for j in 0..size {
        let v = kit.rows[lane].steps.get(&j).map_or(0., |h| h.level) as f32;
        let wide = one - 4.;
        bars = bars.child(
            area([x(j) + 2., 0., wide, 54.])
                .radius(4.)
                .clip_rounded(4.)
                .fill(if playing == j { white(0.12) } else { k.screen })
                .child(area([0., 54. * (1. - v), wide, 54. * v]).fill(tone.alpha(if step == j { 1. } else { 0.72 }))),
        )
    }
    r = r.child(bars.on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
        tx.instant();
        if matches!(d.phase, Phase::Down) {
            s.with(|g| {
                g.end();
                g.begin()
            })
        }
        if let Some(j) = (0..size).find(|&j| d.x >= x(j) && d.x < x(j) + one).filter(|_| !d.cancelled) {
            let lane = s.drums.lane;
            s.accent(lane, j, 1. - (d.y / d.h) as f64)
        }
        if matches!(d.phase, Phase::Up) || d.cancelled {
            s.with(|g| g.end())
        }
    }));
    out = out.child(r);

    let y = h + GAP;
    let foot = 372.;
    let half = ((w - GAP) * 0.44).round();
    out = out.child(bench(s, k, half, foot, &kit).absolute(0., y));
    out = out.child(one_hit(s, k, w - GAP - half, foot, &kit, step, hit).absolute(half + GAP, y));
    (out, y + foot)
}
/// The pads, and the sample of the row in hand.
fn bench(s: &Studio, k: Kit, w: f32, h: f32, kit: &Beat) -> El {
    let lane = s.drums.lane;
    let row_ = &kit.rows[lane];
    let mut r = k.rack([0., 0., w, h], "Pads").child(aside(k, w, "Z X C V · A S D F"));
    let gap = 9.;
    let bottom = if row_.clip.is_some() { 132. } else { 52. };
    let one = (w - 28. - 3. * gap) / 4.;
    let tall = (h - 46. - bottom - gap - 6.) / 2.;
    for (i, name) in PADS.iter().enumerate() {
        let at = [14. + (i % 4) as f32 * (one + gap), 46. + if i < 4 { tall + gap } else { 0. }, one, tall];
        let sounds = s.g.sounding.iter().any(|e| e.id == 3 && e.n == i as i32);
        let letter = LETTERS[i..i + 1].to_uppercase();
        let hit = sounds || s.drums.down == Some(i);
        r = r.child(drum(k, format!("drum-{i}"), at, name, &letter, k.band(BANDS[i]), lane == i, hit, move |s, _, v| {
            if let Some(v) = v {
                s.drums.down = Some(i);
                s.strike(i, v)
            } else {
                s.drums.down = None
            }
        }))
    }
    let y = h - bottom + 6.;
    let mut line = row().size(w - 28., 34.).gap(10.).items_center().child(k.push("sample", "", "Cargar audio", Look::Plain, false, |_, tx| {
        let kinds = ["wav", "mp3", "flac", "ogg", "m4a", "aac", "aif", "aiff"];
        let options = rune::FileDialogOptions::default().filter("Audio", &kinds);
        tx.open_file(options, |s: &mut Studio, answer, tx| {
            tx.instant();
            match answer {
                Ok(Some(path)) => s.attach(&path),
                Ok(None) => (),
                Err(e) => s.say(format!("No se pudo elegir el archivo · {e}")),
            }
        })
    }));
    if row_.clip.is_some() {
        line = line.child(k.push("synth", "", "Usar síntesis", Look::Plain, false, |s, _| {
            let lane = s.drums.lane;
            s.set_row(lane, |r| r.clip = None)
        }))
    }
    r = r.child(line.child(words(format!("{} · máx. 4 s", row_.name), 12.5, 440., k.muted)).absolute(14., y));
    if let Some(clip) = &row_.clip {
        r = r.child(trimmer(s, k, [14., y + 44., w - 28., 72.], clip, lane))
    }
    r
}
fn trimmer(s: &Studio, k: Kit, [x, y, w, h]: Rect, clip: &Clip, lane: usize) -> El {
    let mut kept = s.drums.wave.borrow_mut();
    if kept.as_ref().is_none_or(|x| x.0 != clip.hash) {
        let all = unpack(&clip.pcm).unwrap_or_default();
        let n = 300;
        let peak = |i: usize| {
            let (a, b) = (i * all.len() / n, ((i + 1) * all.len() / n).max(i * all.len() / n + 1).min(all.len()));
            all.get(a..b).unwrap_or(&[]).iter().fold([0f32, 0.], |m, v| [m[0].min(*v), m[1].max(*v)])
        };
        *kept = Some((clip.hash.clone(), Arc::new((0..n).map(peak).collect()), all.len() as f64 / SAMPLE_RATE))
    }
    let (_, peaks, seconds) = kept.clone().unwrap();
    let cut = s.drums.cut.clone();
    let from = cut.as_ref().filter(|c| !c.end).map_or(clip.from, |c| c.at);
    let to = cut.as_ref().filter(|c| c.end).map_or(clip.to, |c| c.at);
    let at = |t: f64| (t / seconds.max(0.001)) as f32 * w;
    let tone = k.band(BANDS[lane]);
    let mut pen = Shape::new();
    let one = w / peaks.len() as f32;
    for (i, [lo, hi]) in peaks.iter().enumerate() {
        let px = (i as f32 + 0.5) * one;
        let inside = px >= at(from) && px <= at(to);
        let (a, b) = (h / 2. - hi * h * 0.44 - 0.5, h / 2. - lo * h * 0.44 + 0.5);
        pen = pen.line([px, a], [px, b], one * 0.8, LineCap::Butt, if inside { tone } else { k.muted.alpha(0.35) })
    }
    for t in [from, to] {
        pen = pen.rect([(at(t) - 1.).clamp(0., w - 2.), 0., 2., h], k.ink)
    }
    let small = |v: String| text(v).font(TextStyle::new(10.5, 450.).family(FIGURES)).color(k.ink);
    let name: String = clip.name.chars().take(26).collect();
    let (a, b) = (clip.from, clip.to);
    k.glass([x, y, w, h])
        .key("trimmer")
        .role("group")
        .label("Recortar muestra")
        .child(page(pen, [0., 0., w, h]))
        .child(small(name).absolute(8., 5.))
        .child(row().size(w - 16., 14.).justify_end().child(small(format!("{from:.2} – {to:.2} s"))).absolute(8., 5.))
        .on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
            tx.instant();
            let t = (d.x / d.w) as f64 * seconds;
            let end = match &s.drums.cut {
                Some(c) => c.end,
                None => (t - a).abs() >= (t - b).abs() && t >= a,
            };
            let thin = 0.02f64.min(b - a);
            let t = if end { t.clamp((a + thin).min(seconds), seconds) } else { t.clamp(0., (b - thin).max(0.)) };
            s.drums.cut = Some(Cut { end, at: t });
            if matches!(d.phase, Phase::Up) || d.cancelled {
                s.drums.cut = None;
                if !d.cancelled {
                    s.set_row(lane, |r| {
                        if let Some(c) = &mut r.clip {
                            *(if end { &mut c.to } else { &mut c.from }) = t
                        }
                    })
                }
            }
        })
}
fn one_hit(s: &Studio, k: Kit, w: f32, h: f32, kit: &Beat, step: i32, hit: Option<Strike>) -> El {
    let lane = s.drums.lane;
    let r = &kit.rows[lane];
    let tone = k.band(BANDS[lane]);
    let v = hit.unwrap_or(Strike::new(0.8));
    let adjust = |value: f64, ends: [f32; 2], rest: f32, f: fn(&mut Strike, f64)| Range::new(value, ends, rest, move |s, v| s.adjust(|h| f(h, v)));
    let line = |value: f64, ends: [f32; 2], rest: f32, f: fn(&mut Row, f64)| {
        Range::new(value, ends, rest, move |s, v| {
            let lane = s.drums.lane;
            s.set_row(lane, |r| f(r, v))
        })
    };
    let knobs = [
        ("Nivel fila", line(r.volume, [0., 100.], 90., |r, v| r.volume = v).unit("%")),
        ("Tono fila", line(r.pitch, [-12., 12.], 0., |r, v| r.pitch = v).both().unit(" st")),
        ("Acento", adjust((v.level * 100.).round(), [0., 100.], 80., |h, v| h.level = v / 100.).unit("%")),
        ("Prob.", adjust(v.chance, [0., 100.], 100., |h, v| h.chance = v).unit("%")),
        ("Redoble", adjust(v.repeat as f64, [1., 4.], 1., |h, v| h.repeat = v as i32).unit("×")),
        ("Desfase", adjust(v.nudge, [-25., 25.], 0., |h, v| h.nudge = v).both().unit("%")),
        ("Tono", adjust(v.pitch, [-12., 12.], 0., |h, v| h.pitch = v).both().unit(" st")),
        ("Cola", adjust(v.tail, [15., 200.], 100., |h, v| h.tail = v).unit("%")),
    ];
    let mut e = k
        .rack([0., 0., w, h], &format!("{} · paso {}", r.name, step + 1))
        .child(k.button("hit-flip", if hit.is_some() { "Quitar golpe" } else { "Añadir golpe" }, [w - 142., 7., 104., 27.], false, move |s, _| {
            let lane = s.drums.lane;
            s.flip(lane, step)
        }));
    let one = (w - 28.) / 4.;
    for (i, (name, a)) in knobs.into_iter().enumerate() {
        let at = [14. + one * (i % 4) as f32, 46. + 112. * (i / 4) as f32, one, 106.];
        e = e.child(dial(s, k, &format!("hit-{i}"), name, at, a, tone))
    }
    const EVERY: [i64; 6] = [1, 2, 3, 4, 8, 16];
    let first = row()
        .size(w - 28., 36.)
        .gap(12.)
        .items_center()
        .child(pick_in(k, "hit-every", "Cada", "Condición del golpe", &format!("{} comp.", v.every), 100., EVERY.map(|n| format!("{n} comp.")).to_vec(), false, |s, i| s.adjust(|h| h.every = EVERY[i])))
        .child(words(if hit.is_some() { "El ajuste solo afecta a este golpe." } else { "Mueve un control de golpe para crearlo." }, 12.5, 440., k.muted).truncate());
    let size = kit.size;
    let (n, turn) = (s.drums.density.min(size), s.drums.rotation % size);
    let second = row()
        .size(w - 28., 36.)
        .gap(12.)
        .items_center()
        .child(pick_in(k, "euclid-hits", "Golpes", "Golpes", &n.to_string(), 66., (1..=size).map(|n| n.to_string()).collect(), false, |s, i| s.drums.density = i as i32 + 1))
        .child(pick_in(k, "euclid-turn", "Giro", "Giro", &turn.to_string(), 66., (0..size).map(|n| n.to_string()).collect(), false, |s, i| s.drums.rotation = i as i32))
        .child(k.push("euclid", "", "Repartir fila", Look::Plain, false, move |s, _| {
            let lane = s.drums.lane;
            s.set_row(lane, |r| r.steps = euclid(size, n, turn))
        }));
    e.child(first.absolute(14., 280.)).child(area([14., 321., w - 28., 1.]).fill(k.line)).child(second.absolute(14., 326.)).child(el())
}
