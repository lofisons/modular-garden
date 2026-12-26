// SPDX-License-Identifier: GPL-3.0-only
//! Controllers: keys and pads play, knobs learn what they turn.
use crate::{app::*, frame::pick_in, kit::*, library::Library, live::MODS, parts::*};
use garden_core::music::Patch;
use midir::{Ignore, MidiInput, MidiInputConnection};
use crate::tongue::Told;
use rune::{El, el, row};
use serde_json::{Value, json};
use std::{
    collections::{HashMap, HashSet},
    path::PathBuf,
    sync::{Arc, mpsc},
    time::{Duration, Instant},
};

const KNOBS: [&str; 13] = ["Corte", "Eco", "Sala", "Máster", "Tempo", "Voicing", "Oct. bajo", "Pista", "Lead", "Pad", "Bajo", "Drums", "Aire"];
const BUTTONS: [&str; 11] = ["Transporte", "Hold", "Soltar", "Dim", "Min", "Maj", "Sus4", "6", "M7", "7", "9"];
const GM: [i32; 8] = [36, 38, 42, 46, 37, 39, 45, 70];
fn is_knob(name: &str) -> bool {
    KNOBS.contains(&name)
}
#[derive(Clone, Debug, PartialEq)]
struct Binding {
    device: String,
    channel: u8,
    cc: u8,
    note: bool,
    target: String,
}
impl Binding {
    fn said(&self) -> String {
        format!("{} · {} · {} {}", self.device, self.channel + 1, if self.note { "Nota" } else { "CC" }, self.cc)
    }
}
/// Soft takeover: a knob waits until it passes by the value on the screen.
#[derive(Default)]
struct Pickup {
    previous: Option<f64>,
    caught: bool,
    applied: Option<f64>,
}
impl Pickup {
    fn read(&mut self, value: f64, current: Option<f64>) -> bool {
        let Some(current) = current else { return true };
        let expected = current * 127.;
        if self.caught && self.applied.is_some_and(|a| (expected - a).abs() > 2.) {
            self.caught = false
        }
        self.caught |= (value - expected).abs() < 2. || self.previous.is_some_and(|p| (p - expected) * (value - expected) <= 0.);
        self.previous = Some(value);
        if self.caught {
            self.applied = Some(value)
        }
        self.caught
    }
}
pub struct Message {
    pub device: String,
    pub bytes: [u8; 3],
}
pub struct Hands {
    pub wake: Option<Arc<dyn Fn() + Send + Sync>>,
    file: PathBuf,
    input: mpsc::Receiver<Message>,
    send: mpsc::Sender<Message>,
    lines: Vec<(String, String, MidiInputConnection<()>)>,
    looked: Option<Instant>,
    shown: bool,
    target: String,
    waiting: bool,
    said: String,
    bindings: Vec<Binding>,
    pickups: HashMap<String, Pickup>,
    held: HashSet<String>,
    pedal: bool,
    /// Keys let go while the pedal holds them.
    deferred: HashMap<String, i32>,
}
/// Linux adds the port's numbers to a name, and they change every time.
fn plain(name: &str) -> String {
    let mut words: Vec<&str> = name.split(' ').collect();
    if words.last().is_some_and(|w| w.contains(':') && w.chars().all(|c| c.is_ascii_digit() || c == ':')) {
        words.pop();
    }
    words.join(" ")
}
impl Hands {
    pub fn new(library: &Library) -> Self {
        let (send, input) = mpsc::channel();
        let file = library.file("manos.json");
        let kept: Value = std::fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
        let read = |v: &Value| {
            let target = v["target"].as_str()?.to_owned();
            let known = is_knob(&target) || BUTTONS.contains(&&*target);
            let byte = |n: &str| v[n].as_u64().filter(|x| *x < 128).map(|x| x as u8);
            known.then_some(Binding { device: v["device"].as_str()?.into(), channel: byte("channel")?, cc: byte("cc")?, note: v["note"].as_bool()?, target })
        };
        let bindings = kept.as_array().into_iter().flatten().filter_map(read).take(80).collect();
        Self {
            wake: None,
            file,
            input,
            send,
            lines: vec![],
            looked: None,
            shown: false,
            target: "Corte".into(),
            waiting: false,
            said: String::new(),
            bindings,
            pickups: HashMap::new(),
            held: HashSet::new(),
            pedal: false,
            deferred: HashMap::new(),
        }
    }
    fn keep(&self) {
        let all: Vec<Value> = self
            .bindings
            .iter()
            .map(|b| json!({"device": b.device, "channel": b.channel, "cc": b.cc, "note": b.note, "target": b.target}))
            .collect();
        let _ = std::fs::write(&self.file, Value::from(all).to_string());
    }
    /// Open what was plugged in, drop what is gone. True when one went away.
    pub fn look(&mut self) -> bool {
        if self.wake.is_none() || self.looked.is_some_and(|t| t.elapsed() < Duration::from_millis(2500)) {
            return false;
        }
        self.looked = Some(Instant::now());
        let Ok(finder) = MidiInput::new("Modular Garden") else { return false };
        let ports = finder.ports();
        let names: Vec<(String, _)> = ports.iter().filter_map(|p| Some((finder.port_name(p).ok()?, p))).filter(|n| !n.0.contains("Midi Through") && !n.0.starts_with("Modular Garden")).collect();
        let before = self.lines.len();
        self.lines.retain(|l| names.iter().any(|n| n.0 == l.0));
        let gone = self.lines.len() < before;
        for (name, port) in names {
            if self.lines.iter().any(|l| l.0 == name) {
                continue;
            }
            let Ok(mut input) = MidiInput::new("Modular Garden") else { continue };
            input.ignore(Ignore::All);
            let device = plain(&name);
            let (send, wake, from) = (self.send.clone(), self.wake.clone(), device.clone());
            let line = input.connect(
                port,
                "teclas",
                move |_, bytes, _| {
                    if let [a, b, c] = *bytes
                        && send.send(Message { device: from.clone(), bytes: [a, b, c] }).is_ok()
                        && let Some(wake) = &wake
                    {
                        wake()
                    }
                },
                (),
            );
            if let Ok(line) = line {
                self.lines.push((name, device, line))
            }
        }
        gone
    }
    pub fn next(&mut self) -> Option<Message> {
        self.input.try_recv().ok()
    }
}
impl Studio {
    /// Every finger and pedal of the controllers goes up.
    pub fn let_go(&mut self) {
        self.hands.held.clear();
        self.hands.pickups.clear();
        self.hands.deferred.clear();
        self.hands.pedal = false;
        self.quiet()
    }
    fn turned(&mut self, name: &str) -> Option<f64> {
        let p = self.p();
        Some(match name {
            "Corte" => (p.cutoff / 100.).log10() / 2.,
            "Eco" => p.echo / 100.,
            "Sala" => p.room / 100.,
            "Máster" => p.volume / 100.,
            "Tempo" => (p.bpm - 48.) / 132.,
            "Pista" => return None,
            "Voicing" => self.live.knob(true, None),
            "Oct. bajo" => self.live.knob(false, None),
            _ => p.level(KNOBS.iter().position(|k| *k == name)? - 8) / 100.,
        })
    }
    fn turn(&mut self, name: &str, v: f64) {
        let set = |s: &mut Studio, f: &dyn Fn(&mut Patch)| {
            s.coast();
            s.change(|p| f(p))
        };
        let whole = (v * 100.).round();
        match name {
            "Corte" => set(self, &|p| p.cutoff = 10. * (10. * 100f64.powf(v)).round()),
            "Eco" => set(self, &|p| p.echo = whole),
            "Sala" => set(self, &|p| p.room = whole),
            "Máster" => set(self, &|p| p.volume = whole),
            "Tempo" => set(self, &|p| p.bpm = 48. + (v * 132.).round()),
            "Pista" => {
                if self.page == Page::Garden {
                    self.choose_track((v * 4.).round() as usize)
                }
            }
            "Voicing" | "Oct. bajo" => {
                self.live.knob(name == "Voicing", Some(v));
                self.sing()
            }
            _ => {
                let Some(i) = KNOBS.iter().position(|k| *k == name).map(|i| i - 8) else { return };
                set(self, &|p| {
                    while p.levels.len() <= i {
                        p.levels.push(46.)
                    }
                    p.levels[i] = whole
                })
            }
        }
    }
    fn finger(&mut self, id: &str, n: i32, v: Option<f64>) {
        match (self.page, v) {
            (Page::Bloom, Some(v)) => self.live.down(id, n, v),
            (Page::Bloom, None) => self.live.up(id),
            (Page::Garden, Some(v)) => self.note_on(n, v),
            (Page::Garden, None) => self.note_off(n),
            (Page::Drums, Some(v)) => {
                let i = GM.iter().position(|g| *g == n).unwrap_or(n as usize % 8);
                self.strike(i, v)
            }
            (Page::Drums, None) => (),
            (_, Some(v)) => self.with(|g| g.touch(|r, now| r.play(n, v, 0, now))),
            (_, None) => self.with(|g| g.calm(|r, now| r.release(n, now))),
        }
        self.sing()
    }
}
pub fn heard(s: &mut Studio, m: Message) {
    let [cmd, cc, v] = m.bytes;
    let (op, channel) = (cmd & 240, cmd & 15);
    let note = op == 128 || op == 144;
    if op == 224 {
        if !s.locked() {
            s.wheel(0, ((v as f64 * 128. + cc as f64) / 8192. - 1.).clamp(-1., 1.))
        }
        return;
    }
    if op != 176 && !note {
        return;
    }
    let down = if note { op == 144 && v > 0 } else { v >= 64 };
    if !note && (cc == 120 || cc == 123) {
        return s.let_go();
    }
    if s.locked() {
        return;
    }
    let device = m.device;
    let finger = format!("{device}/{channel}/{}/{cc}", if note { "key" } else { "cc" });
    if !note && cc == 64 {
        s.hands.pedal = down;
        s.live.pedal(down);
        if !down {
            let up: Vec<_> = s.hands.deferred.drain().collect();
            for (id, n) in up {
                s.finger(&id, n, None)
            }
        }
        return s.sing();
    }
    let same = |b: &Binding| b.channel == channel && b.device == device && b.note == note && b.cc == cc;
    if s.hands.waiting {
        if note && !down {
            return;
        }
        let h = &mut s.hands;
        if is_knob(&h.target) && note {
            h.said = "Mueve una perilla que envíe CC.".into();
            return;
        }
        let b = Binding { device: device.clone(), channel, cc, note, target: h.target.clone() };
        h.bindings.retain(|x| !same(x) && (x.device != device || x.target != b.target));
        h.said = format!("{} → {}", b.said(), b.target);
        h.bindings.push(b);
        let extra = h.bindings.len().saturating_sub(80);
        h.bindings.drain(..extra);
        h.waiting = false;
        h.pickups.clear();
        return h.keep();
    }
    if let Some(name) = s.hands.bindings.iter().find(|b| same(b)).map(|b| b.target.clone()) {
        if is_knob(&name) {
            let current = s.turned(&name);
            if !s.hands.pickups.entry(finger.clone()).or_default().read(v as f64, current) {
                s.hands.said = format!("{name} · acerca el control a {:.0}", current.unwrap_or(0.) * 127.);
                return;
            }
            s.turn(&name, v as f64 / 127.);
            let after = s.turned(&name).map(|x| x * 127.);
            if let Some(p) = s.hands.pickups.get_mut(&finger) {
                p.applied = after
            }
            s.hands.said = format!("{name} · {v}");
            return;
        }
        if down == s.hands.held.contains(&finger) {
            return;
        }
        if down {
            s.hands.held.insert(finger.clone());
        } else {
            s.hands.held.remove(&finger);
        }
        match (name.as_str(), down) {
            ("Transporte", true) => s.with(|g| g.toggle()),
            ("Hold", true) => s.live.latch(),
            ("Soltar", true) => s.live.reset(),
            (m, _) if MODS.contains(&m) => s.live.modifier(&finger, m, down),
            _ => (),
        }
        return s.sing();
    }
    if !note {
        // The wheel every keyboard sends, unless it was taught something else.
        if cc == 1 {
            s.wheel(1, v as f64 / 127.)
        }
        return;
    }
    if down {
        s.hands.deferred.remove(&finger);
        s.finger(&finger, cc as i32, Some(v as f64 / 127.))
    } else if s.hands.pedal && s.page != Page::Bloom {
        s.hands.deferred.insert(finger, cc as i32);
    } else {
        s.finger(&finger, cc as i32, None)
    }
}
pub fn button(s: &Studio, k: Kit) -> El {
    let n = s.hands.lines.len();
    let said = if n == 0 { "MIDI".into() } else { format!("MIDI · {n}") };
    k.push("midi", "", &said, if s.hands.shown { Look::Lit } else { Look::Plain }, false, |s, _| {
        s.hands.shown ^= true;
        s.hands.waiting = false
    })
    .hint("Conecta un teclado o una perilla y dile qué mover")
}
pub fn panel(s: &Studio, k: Kit, w: f32) -> Option<(El, f32)> {
    let h = &s.hands;
    if !h.shown {
        return None;
    }
    let all: Vec<String> = KNOBS.iter().chain(&BUTTONS).map(|n| n.to_string()).collect();
    let said = if h.waiting {
        if is_knob(&h.target) { "Mueve una perilla." } else { "Pulsa una tecla o botón." }.to_owned()
    } else if h.said.is_empty() {
        if h.lines.is_empty() { "Conecta un controlador MIDI. Aparece solo.".into() } else { h.lines.iter().map(|l| l.1.clone()).collect::<Vec<_>>().join(" · ") }
    } else {
        h.said.clone()
    };
    let list = all.clone();
    let line = row()
        .size(w - 28., 36.)
        .gap(12.)
        .items_center()
        .child(pick_in(k, "midi-target", "Destino", "Destino", &h.target, 130., all, false, move |s, i| {
            s.hands.target = list[i].clone();
            s.hands.waiting = false
        }))
        .child(k.push("midi-learn", "", if h.waiting { "Cancelar" } else { "Aprender" }, if h.waiting { Look::Lit } else { Look::Plain }, false, |s, _| {
            s.let_go();
            s.hands.waiting ^= true
        }))
        .child(words(said, 12.5, 440., k.muted).truncate().shrink().key("midi-said"));
    let mut maps = row().w(w - 28.).gap(8.).wrap();
    for (i, b) in h.bindings.iter().enumerate() {
        let name = format!("{} · {}{} ×", b.target, if b.note { "N" } else { "CC" }, b.cc);
        maps = maps.child(k.push(&format!("map-{i}"), "", &name, Look::Plain, false, move |s, _| {
            s.let_go();
            s.hands.bindings.remove(i);
            s.hands.keep()
        }).hint(b.said()))
    }
    let rows = (h.bindings.len() as f32 / (w / 130.).floor()).ceil();
    let tall = 116. + 42. * rows;
    let hint = "Los modificadores funcionan en Bloom en vivo. Pista elige la voz de Jardín. CC64 sostiene. Pitch y Mod se conectan solos. Mueve cada perilla hasta cruzar el valor en pantalla.";
    let e = el().size(w, tall).child(k.rack([0., 0., w, tall], "MIDI Learn")).child(line.absolute(14., 42.)).child(maps.absolute(14., 84.)).child(k.cap(hint, [16., tall - 30., w - 32., 20.]));
    Some((e, tall))
}
