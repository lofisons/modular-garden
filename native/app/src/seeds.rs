// SPDX-License-Identifier: GPL-3.0-only
//! Sesión: copies to keep, scenes in a row, what was just played, and files.
use crate::{
    app::*,
    export::{self, Output},
    frame::{GAP, pick_in},
    kit::*,
    library::{AGENTS, Entry, Library, PREVIOUS, millis, read},
    parts::*,
    pieces::*,
    session::{file_name, lock, save_file},
};
use garden_agents::{carols, looks::looks, orders::CAROLS};
use garden_core::{
    examples::examples,
    music::note,
    project::{Book, RELEASE, SCENE_LIMIT, Scene, encode, length_of, title_of},
    roots::NAMES,
};
use crate::tongue::{Told, own, tr};
use rune::{El, TextEdit, el, row};

pub struct Seeds {
    pub title: TextEdit,
    /// The title both the field and the book last agreed on.
    agreed: String,
    pub entries: Vec<Entry>,
    shown: bool,
    quantum: usize,
    length: usize,
    aligned: bool,
    event: usize,
    song: bool,
    first: usize,
    last: usize,
    loud: bool,
}
impl Seeds {
    pub fn new(book: &Book, library: &Library) -> Self {
        Self {
            title: TextEdit::new(book.title.clone()),
            agreed: book.title.clone(),
            entries: library.list(),
            shown: false,
            quantum: 1,
            length: 3,
            aligned: false,
            event: 0,
            song: false,
            first: 0,
            last: SCENE_LIMIT - 1,
            loud: false,
        }
    }
}
const QUANTA: [(&str, i64); 3] = [("Pulso", 4), ("Compás", 16), ("4 compases", 64)];
const LENGTHS: [i32; 6] = [1, 2, 4, 8, 16, 32];
fn time(seconds: f64) -> String {
    format!("{}:{:02}", seconds as i64 / 60, seconds as i64 % 60)
}
fn ago(date: u64) -> String {
    let gone = (millis() / 1000).saturating_sub(date);
    match gone {
        0..60 => "hace un momento".into(),
        60..3600 => format!("hace {} min", gone / 60),
        3600..86400 => format!("hace {} h", gone / 3600),
        86400..172800 => "ayer".into(),
        _ => format!("hace {} días", gone / 86400),
    }
}
impl Studio {
    fn library(&self) -> Library {
        lock(&self.shared).library.clone()
    }
    pub fn refresh(&mut self) {
        self.seeds.entries = self.library().list()
    }
    /// The field and the book keep the same title, whoever wrote last.
    pub fn agree(&mut self) {
        let typed: String = self.seeds.title.text.chars().take(64).collect();
        if typed != self.seeds.agreed {
            self.seeds.agreed = typed.clone();
            self.coast();
            self.with(|g| g.edit(|b| b.title = typed))
        } else if self.g.book.title != self.seeds.agreed {
            self.seeds.agreed = self.g.book.title.clone();
            self.seeds.title = TextEdit::new(self.g.book.title.clone())
        }
    }
    pub fn open_book(&mut self, book: Result<Book, String>) {
        match book {
            Ok(b) => {
                self.quiet();
                self.with(|g| g.open(b));
                self.refresh()
            }
            Err(e) => self.say(e),
        }
    }
    fn harvest(&mut self, tx: &mut rune::Tx) {
        let (length, aligned) = (LENGTHS[self.seeds.length], self.seeds.aligned);
        let bpm = self.p().bpm;
        let audio = self.with(|g| {
            let cut = if aligned { g.memory.last_bars(length) } else { None };
            g.memory.audio(length as f64 * 240. / bpm, cut.as_ref()).map(|a| (a, g.audio.tape.rate))
        });
        match audio {
            Ok((frames, rate)) => {
                let name = format!("{}-vivo.wav", title_of(&self.g.book.title));
                self.pick_path(tx, name, "Audio WAV", "wav", move |s, path| {
                    crate::session::aside(&s.shared, "Guardando…", move |_| {
                        save_file(&path, &garden_engine::wav::wave(&frames, rate as u32, false))?;
                        Ok("Audio en vivo guardado".into())
                    })
                })
            }
            Err(e) => self.say(e),
        }
    }
    fn recover(&mut self) {
        let (length, aligned) = (LENGTHS[self.seeds.length], self.seeds.aligned);
        self.with(|g| {
            let cut = if aligned { g.memory.last_bars(length) } else { None };
            let print = g.memory.print(length, g.book.patch.bpm, cut.as_ref());
            match print {
                Ok(print) => {
                    g.change(|p| p.print = Some(print));
                    g.say("Notas recuperadas. Reproduce desde el inicio para escuchar.")
                }
                Err(_) => g.say("Todavía no hay notas para cosechar."),
            }
        })
    }
}
pub fn remove(s: &mut Studio, i: usize) {
    let Some(e) = s.seeds.entries.get(i).cloned() else { return };
    if let Err(e) = s.library().remove(&e.id) {
        s.say(e)
    }
    s.refresh()
}
pub fn view(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let mut out = area([0., 0., w, 0.]);
    let mut y = 0.;
    for (e, h) in [library(s, k, w), arranger(s, k, w), harvest(s, k, w), exports(s, k, w)] {
        out = out.child(e.absolute(0., y));
        y += h + GAP
    }
    let said = format!("Formato .garden · motor {RELEASE} · Tus copias viven en la carpeta de datos de este equipo.");
    (out.child(k.cap(said, [4., y, w, 20.])), y + 24.)
}
fn rack(k: Kit, w: f32, h: f32, title: &str) -> El {
    el().size(w, h).child(k.rack([0., 0., w, h], title))
}
fn line(w: f32) -> El {
    row().size(w - 28., 36.).gap(10.).items_center()
}
fn library(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let d = &s.seeds;
    let off = s.locked();
    let first = line(w)
        .child(words("Nombre", 13., 450., k.muted))
        .child(dim(el().size(250., 34.).child(k.field("title", &d.title, "Sin título", [0., 0., 250., 34.], |s| &mut s.seeds.title)), off))
        .child(k.push("keep", "", "Guardar copia", Look::Plain, false, |s, _| {
            let done = s.library().put(&s.g.book, None);
            s.say(done.map_or_else(|e| e, |()| "Copia guardada en este equipo.".into()));
            s.refresh()
        }))
        .child(k.push("save-garden", "", "↓ .garden", Look::Plain, false, |s, tx| match encode(&s.g.book) {
            Ok(text) => {
                let name = format!("{}.garden", title_of(&s.g.book.title));
                s.pick_path(tx, name, "Semilla de Modular Garden", "garden", move |s, path| {
                    let done = save_file(&path, text.as_bytes());
                    s.say(done.map_or_else(|e| e, |()| "Semilla guardada.".into()))
                })
            }
            Err(e) => s.say(e),
        }))
        .child(k.push("open-garden", "", "Abrir archivo", Look::Plain, false, |_, tx| {
            let options = rune::FileDialogOptions::default().filter("Semilla de Modular Garden", &["garden", "json"]);
            tx.open_file(options, |s: &mut Studio, answer, tx| {
                tx.instant();
                if let Ok(Some(path)) = answer {
                    s.open_book(read(&path).map_err(|_| "Archivo inválido o incompatible. Se conserva la sesión actual.".into()))
                }
            })
        }))
        .child(k.push("open-link", "", "Abrir enlace", Look::Plain, false, |s, tx| {
            s.field = TextEdit::default();
            s.modal = Modal::Link;
            tx.focus("field", false)
        }))
        .child(k.push("share", "", "Copiar enlace", Look::Plain, false, |s, tx| match crate::links::share(&s.g.book) {
            Ok(link) => {
                tx.copy(link);
                s.say("Enlace copiado. Quien lo abra en la web decide si guarda la copia.")
            }
            Err(e) => s.say(e),
        }))
        .child(k.push("new-garden", "", "Nueva", Look::Plain, false, |s, _| s.open_book(Ok(Book::default()))));
    let mut second = line(w).child(words("Prueba", 13., 560., k.ink));
    for (i, b) in examples().iter().enumerate() {
        second = second.child(k.push(&format!("example-{i}"), "", &own(&b.title), Look::Plain, false, move |s, _| s.open_book(Ok(examples()[i].clone()))))
    }
    let titles = CAROLS.iter().map(|c| own(&c.title)).collect();
    second = second.child(pick_in(k, "carol", "Villancicos", "Villancicos", "Elegir", 250., titles, off, |s, i| {
        s.open_book(Ok(carols::book(&CAROLS[i], &looks()[i % looks().len()])))
    }));
    second = second.child(words("Abrir una copia se puede deshacer.", 12.5, 440., k.muted));
    let n = d.entries.len();
    let mut body = vec![first.absolute(14., 44.), second.absolute(14., 86.)];
    let mut h = 134.;
    if n > 0 {
        body.push(
            k.push("library", if d.shown { "down" } else { "right" }, &format!("Biblioteca de este equipo · {n}"), Look::Quiet, false, |s, _| {
                s.seeds.shown ^= true;
                s.refresh()
            })
            .absolute(8., 128.),
        );
        h = 172.;
        if d.shown {
            for (i, e) in d.entries.iter().enumerate() {
                let what = match e.id.as_str() {
                    PREVIOUS => "Sesión anterior · ",
                    AGENTS => "Respaldo · ",
                    _ => "",
                };
                let name = if e.title.is_empty() { "Sin título".to_owned() } else { own(&e.title) };
                let id = e.id.clone();
                body.push(
                    line(w)
                        .child(el().size(330., 20.).child(label(format!("{what}{name}"), [0., 0., 330., 20.], 13., 540., k.ink)))
                        .child(el().size(130., 20.).child(k.cap(ago(e.date), [0., 0., 130., 20.])))
                        .child(k.push(&format!("load-{i}"), "", if e.id == PREVIOUS { "Volver a la anterior" } else { "Abrir copia" }, Look::Plain, false, move |s, _| {
                            let book = s.library().load(&id);
                            s.open_book(book)
                        }))
                        .child(k.push(&format!("drop-{i}"), "", "Borrar copia", Look::Quiet, false, move |s, _| s.modal = Modal::Remove(i)))
                        .absolute(14., 168. + 42. * i as f32),
                )
            }
            h += 42. * n as f32 + 4.
        }
    }
    (rack(k, w, h, "Semillas").children(body), h)
}
fn arranger(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let scenes = &s.g.book.scenes;
    let now = s.g.scene;
    let off = now >= 0;
    let n = scenes.len();
    let (_, quantum) = QUANTA[s.seeds.quantum];
    let first = line(w)
        .child(k.push("scene-add", "add", "Guardar escena", Look::Plain, off || n >= SCENE_LIMIT, |s, _| {
            s.with(|g| {
                g.edit(|b| {
                    let title = tr(format!("Escena {}", b.scenes.len() + 1));
                    b.scenes.push(Scene { title, bars: length_of(&b.patch), patch: b.patch.clone(), repeats: 1 })
                })
            })
        }))
        .child(k.push("song", "", if off { "■ Detener canción" } else { "▶ Tocar canción" }, Look::Primary, n == 0, |s, _| {
            s.quiet();
            s.with(|g| g.arrange(false))
        }))
        .child(k.push("song-loop", "", "Repetir canción", if s.g.book.repeat { Look::Lit } else { Look::Plain }, off, |s, _| s.with(|g| g.edit(|b| b.repeat ^= true))))
        .child(pick_in(k, "quantum", "Cambio", "Cambio de escena", QUANTA[s.seeds.quantum].0, 118., QUANTA.map(|q| q.0.to_owned()).to_vec(), false, |s, i| s.seeds.quantum = i))
        .child(words(if off { "En reproducción · edita la escena al detener." } else { "Cada escena conserva su sonido, tempo, notas y mezcla." }, 12.5, 440., k.muted).truncate());
    let mut body = vec![first.absolute(14., 44.)];
    let mut y = 90.;
    if n > 0 {
        let long: Vec<f32> = scenes.iter().map(|s| 240. * (s.bars * s.repeats) as f32 / s.patch.bpm as f32).collect();
        let all: f32 = long.iter().sum();
        let room = w - 28. - 5. * (n - 1) as f32;
        let mut x = 14.;
        for (i, scene) in scenes.iter().enumerate() {
            let wide = room * long[i] / all;
            let e = tape(k, format!("rail-{i}"), [x, y, wide, 46.], "", now == i as i32 || s.g.queued == i as i32, now == i as i32, move |s, _| s.with(|g| g.cue(i, quantum)))
                .named(own(&scene.title))
                .child(figure((i + 1).to_string(), [8., 5., wide - 10., 14.], 10., k.muted))
                .child(label(own(&scene.title), [8., 21., wide - 14., 18.], 12.5, 540., k.ink));
            body.push(if off { e.disabled(true) } else { e });
            x += wide + 5.
        }
        y += 58.
    }
    for (i, scene) in scenes.iter().enumerate() {
        let edit = move |f: fn(&mut Scene, i32)| move |s: &mut Studio, v: usize| s.with(|g| g.edit(|b| f(&mut b.scenes[i], v as i32 + 1)));
        let ints = |n: i32| (1..=n).map(|n| n.to_string()).collect::<Vec<_>>();
        let shift = move |by: i32| {
            move |s: &mut Studio, _: &mut rune::Tx| {
                s.with(|g| {
                    g.edit(|b| {
                        let scene = b.scenes.remove(i);
                        b.scenes.insert((i as i32 + by) as usize, scene)
                    })
                })
            }
        };
        let cue = if s.g.queued == i as i32 { "Cancelar cambio" } else if s.g.running { "Lanzar" } else { "Recuperar" };
        let id = |n: &str| format!("scene-{n}-{i}");
        let name = scene.title.clone();
        let l = line(w)
            .child(el().size(24., 20.).child(figure(format!("{:02}", i + 1), [0., 0., 24., 20.], 12., if now == i as i32 { k.band(0) } else { k.muted })))
            .child(dim(el().size(190., 34.).child(k.figure_box(id("name"), "", own(&scene.title), [0., 0., 190., 34.], move |s, tx| {
                s.field = TextEdit::new(name.clone());
                s.modal = Modal::Scene(i);
                tx.focus("field", false)
            })), off))
            .child(el().size(66., 20.).child(k.cap(format!("{} BPM", scene.patch.bpm), [0., 0., 66., 20.])))
            .child(pick_in(k, &id("bars"), "Comp.", "Compases de escena", &scene.bars.to_string(), 66., ints(32), off, edit(|s, v| s.bars = v)))
            .child(pick_in(k, &id("times"), "×", "Repeticiones", &scene.repeats.to_string(), 62., ints(8), off, edit(|s, v| s.repeats = v)))
            .child(k.push(&id("cue"), "", cue, Look::Plain, off, move |s, _| s.with(|g| g.cue(i, quantum))))
            .child(k.push(&id("set"), "", "Actualizar", Look::Plain, off, move |s, _| s.with(|g| {
                g.edit(|b| b.scenes[i].patch = b.patch.clone())
            })).hint("Sustituye el sonido guardado por la versión que estás tocando"))
            .child(k.push(&id("up"), "", "↑", Look::Quiet, off || i == 0, shift(-1)).named(format!("Subir {}", own(&scene.title))))
            .child(k.push(&id("down"), "", "↓", Look::Quiet, off || i + 1 == n, shift(1)).named(format!("Bajar {}", own(&scene.title))))
            .child(k.push(&id("drop"), "close", "", Look::Quiet, off, move |s, _| s.with(|g| {
                g.edit(|b| {
                    b.scenes.remove(i);
                })
            })).named(format!("Quitar {}", own(&scene.title))));
        body.push(l.absolute(14., y));
        y += 42.
    }
    let h = y + 6.;
    let said = format!("{} comp. · {}", export::bars(scenes), time(export::seconds(scenes)));
    (rack(k, w, h, "Estaciones").child(aside(k, w, said)).children(body), h)
}
fn harvest(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let d = &s.seeds;
    let length = LENGTHS[d.length];
    let cut = if d.aligned { lock(&s.shared).memory.last_bars(length) } else { None };
    let ready = if d.aligned { cut.is_some() } else { s.g.seconds > 0. };
    let said = match (&cut, d.aligned) {
        (Some(c), _) => {
            let what = if c.bars == 1 { "compás completo" } else { "compases completos" };
            format!("Corte de {} {what} · {:.2} s. El WAV conserva el tempo original.", c.bars, c.to - c.from)
        }
        (None, true) => "Pulsa Tocar y deja que termine al menos un compás.".into(),
        _ => "Últimos segundos de salida al tempo actual.".into(),
    };
    let first = line(w)
        .child(pick_in(k, "harvest-length", "Últimos", "Últimos compases", &format!("{length} comp."), 104., LENGTHS.map(|n| format!("{n} comp.")).to_vec(), false, |s, i| s.seeds.length = i))
        .child(pick_in(k, "harvest-cut", "Corte", "Corte", if d.aligned { "A compás" } else { "Libre" }, 108., vec!["Libre".into(), "A compás".into()], false, |s, i| s.seeds.aligned = i == 1))
        .child(k.push("harvest-audio", "", "Guardar audio en vivo", Look::Plain, !ready, |s, tx| s.harvest(tx)))
        .child(k.push("harvest-notes", "", "Recuperar notas", Look::Plain, d.aligned && cut.is_none() || s.locked(), |s, _| s.recover()))
        .child(words(said, 12.5, 440., k.muted).truncate().shrink());
    let mut e = rack(k, w, 92., "Cosecha");
    let mut h = 92.;
    if let Some(print) = &s.g.book.patch.print {
        h = 134.;
        e = rack(k, w, h, "Cosecha");
        let i = d.event.min(print.events.len() - 1);
        let v = &print.events[i];
        let name = |e: &garden_core::music::Printed| format!("{:.2} · {} · {}", e.at / 4. + 1., NAMES[e.id], if e.id == 3 { (e.n + 1).to_string() } else { note(e.n) });
        // A list of thousands helps nobody: the neighbours of the chosen one.
        let from = i.saturating_sub(60);
        let near: Vec<String> = print.events.iter().skip(from).take(120).map(name).collect();
        let shift = move |by: i32| {
            move |s: &mut Studio, _: &mut rune::Tx| {
                s.change(|p| {
                    if let Some(e) = p.print.as_mut().and_then(|t| t.events.get_mut(i)) {
                        e.n = (e.n + by).clamp(0, if e.id == 3 { 7 } else { 127 })
                    }
                })
            }
        };
        let off = s.locked();
        e = e.child(
            line(w)
                .child(pick_in(k, "print-event", "Nota", "Evento de cosecha", &name(v), 210., near, false, move |s, n| s.seeds.event = from + n))
                .child(k.push("print-down", "", "−", Look::Plain, off, shift(-1)).named("Bajar nota"))
                .child(k.push("print-up", "", "+", Look::Plain, off, shift(1)).named("Subir nota"))
                .child(k.push("print-drop", "", "Borrar nota", Look::Plain, off, move |s, _| {
                    s.change(|p| {
                        if let Some(t) = &mut p.print {
                            t.events.remove(i);
                            if t.events.is_empty() {
                                p.print = None
                            }
                        }
                    })
                }))
                .child(words(format!("{} eventos · {} compases · {:.2} intensidad · {:.2} pasos", print.events.len(), print.bars, v.v, v.len), 12.5, 440., k.muted))
                .absolute(14., 86.),
        )
    }
    (e.child(aside(k, w, format!("{} en memoria", time(s.g.seconds.floor())))).child(first.absolute(14., 44.)), h)
}
fn exports(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let d = &s.seeds;
    let scenes = &s.g.book.scenes;
    let song = d.song && !scenes.is_empty();
    let first = d.first.min(scenes.len().saturating_sub(1));
    let last = d.last.min(scenes.len().saturating_sub(1)).max(first);
    let what = if song {
        scenes[first..=last].to_vec()
    } else {
        vec![Scene { title: s.g.book.title.clone(), patch: s.p().clone(), bars: s.g.bars, repeats: 1 }]
    };
    let long = export::seconds(&what);
    let mut kinds = vec!["Patrón actual".to_owned()];
    if !scenes.is_empty() {
        kinds.push("Canción".into())
    }
    let mut l = line(w).child(pick_in(k, "export-what", "", "Contenido para exportar", if song { "Canción" } else { "Patrón actual" }, 136., kinds, false, |s, i| s.seeds.song = i == 1));
    if song {
        let names: Vec<String> = scenes.iter().enumerate().map(|(i, s)| own(&format!("{} {}", i + 1, s.title))).collect();
        l = l
            .child(pick_in(k, "export-from", "Desde", "Desde", &names[first], 130., names.clone(), false, |s, i| s.seeds.first = i))
            .child(pick_in(k, "export-to", "Hasta", "Hasta", &names[last], 130., names.clone(), false, move |s, i| s.seeds.last = i.max(first)))
    } else {
        l = l.child(pick_in(k, "export-bars", "Compases", "Compases", &s.g.bars.to_string(), 66., (1..=32).map(|n| n.to_string()).collect(), false, |s, i| s.with(|g| g.bars = i as i32 + 1)))
    }
    l = l
        .child(el().size(46., 26.).child(k.switch("loud", "Pico WAV a −1 dB", [0., 0.], d.loud, |s, _| s.seeds.loud ^= true)).hint("Ajusta los dos canales de la mezcla juntos. No cambia las pistas ni la memoria."))
        .child(words("Pico WAV a −1 dB", 13., 450., k.muted));
    let busy = !s.g.busy.is_empty();
    let loud = d.loud;
    for (id, name, as_) in [("export-wav", "Mezcla WAV", Output::Wav), ("export-midi", "Archivo MIDI", Output::Midi), ("export-zip", "Pistas ZIP", Output::Stems)] {
        let what = what.clone();
        l = l.child(k.push(id, "", name, Look::Plain, busy, move |s, tx| {
            let title = title_of(&s.g.book.title) + if song { "-sesion" } else { "" };
            let name = file_name(&title, what[0].patch.bpm, as_.ending());
            s.export(tx, name, what.clone(), as_, loud)
        }))
    }
    let said = if busy { s.g.busy.clone() } else { "Las pistas salen alineadas, cada una con sus efectos.".into() };
    let e = rack(k, w, 112., "Exportar")
        .child(aside(k, w, format!("{} · 44.1 kHz", time(long))))
        .child(l.absolute(14., 44.))
        .child(k.cap(said, [16., 84., w - 32., 18.]));
    (e, 112.)
}
