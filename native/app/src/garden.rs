// SPDX-License-Identifier: GPL-3.0-only
//! Jardín: chords by degree, the mixer, the progression and one track at a time.
use crate::{
    app::*,
    controls::{Range, dial, dial_in},
    frame::{GAP, pick_in},
    kit::*,
    live::{scale_of, take},
    parts::*,
    pieces::*,
    roll::{self, Roll},
};
use garden_core::{
    harmony::modes_for,
    music::{NOTES, Scale, note},
    rhythm::{INSTRUMENTS, drum_key},
    roots::{Chord, Direction, Hit, Kind, NAMES, build, guide},
    score::cell_at,
};
use rune::{Color, El, TextStyle, el, row, text};
use std::{collections::HashMap, time::Instant};

pub struct Bloom {
    free: bool,
    kind: Kind,
    color: usize,
    movement: f64,
    spread: f64,
    strum: f64,
    writing: bool,
    replace: Option<usize>,
    last: Option<Chord>,
    flash: Option<Instant>,
    pub focus: usize,
    pub rec: bool,
    pub roll: bool,
    pub sheet: Roll,
    /// Keys going down while a take of the track is on: when and how hard.
    pub pressed: HashMap<i32, (f64, f64)>,
}
impl Default for Bloom {
    fn default() -> Self {
        Self {
            free: false,
            kind: Kind::Min,
            color: 2,
            movement: 90.,
            spread: 0.,
            strum: 21.,
            writing: false,
            replace: None,
            last: None,
            flash: None,
            focus: 1,
            rec: false,
            roll: false,
            sheet: Roll::default(),
            pressed: HashMap::new(),
        }
    }
}
const ROMAN: [&str; 7] = ["I", "II", "III", "IV", "V", "VI", "VII"];
const COLORS: [&str; 7] = ["Triada", "6", "7", "9", "11", "13", "maj7"];
/// Keys of flat harmony spell their black keys as flats.
fn spell(flats: bool, name: &str) -> String {
    if !flats {
        return name.into();
    }
    let mut out = String::new();
    let mut chars = name.chars().peekable();
    while let Some(c) = chars.next() {
        let next = "ACDFG".find(c).filter(|_| chars.peek() == Some(&'♯'));
        match next {
            Some(i) => {
                chars.next();
                out.push_str(&"BDEGA"[i..i + 1]);
                out.push('♭')
            }
            None => out.push(c),
        }
    }
    out
}
impl Studio {
    fn flats(&self) -> bool {
        let p = self.p();
        let own: &[i32] = if p.scale == Scale::Mayor { &[5, 10, 3, 8, 1] } else { &[0, 2, 5, 7, 10] };
        !self.garden.free && own.contains(&p.root)
    }
    fn options(&self) -> Vec<Chord> {
        let b = &self.garden;
        let p = self.p();
        let prev = b.last.as_ref().map_or(&[][..], |c| &c.notes);
        let flats = self.flats();
        let make = |root: i32, kind, maj7| {
            let mut c = build(root % 12, kind, COLORS[b.color], prev, b.movement, b.spread as usize, b.strum / 1000., maj7);
            c.name = spell(flats, &c.name);
            c
        };
        if b.free {
            return (0..12).map(|i| make(i, b.kind, false)).collect();
        }
        let scale = scale_of(p.scale);
        let degree = |(i, n): (usize, &i32)| {
            let (kind, maj7) = guide(scale, i);
            make(n + p.root, kind, maj7)
        };
        scale.iter().enumerate().map(degree).collect()
    }
    fn try_chord(&mut self, c: Chord) {
        self.with(|g| g.touch(|r, now| r.preview(&c, now)));
        self.garden.last = Some(c);
        self.garden.flash = Some(Instant::now())
    }
    fn hit(&mut self, c: Chord) {
        self.try_chord(c.clone());
        let count = self.p().roots().chords.len();
        if let Some(i) = self.garden.replace.filter(|&i| i < count) {
            self.change(|p| {
                let g = p.roots_mut();
                g.use_take = false;
                g.chords[i] = c
            });
            self.garden.replace = None
        } else if self.garden.writing && count < 16 {
            self.change(|p| p.roots_mut().capture(c));
            self.garden.writing = count < 15
        }
    }
    pub fn choose_track(&mut self, i: usize) {
        if i != self.garden.focus && i < 5 {
            self.with(|g| g.calm(|r, now| r.release_all(now)));
            let b = &mut self.garden;
            b.pressed.clear();
            b.rec = false;
            b.sheet = Roll::default();
            b.focus = i
        }
    }
    pub fn note_on(&mut self, n: i32, v: f64) {
        let id = self.garden.focus;
        self.with(|g| g.touch(|r, now| if id == 3 { r.pad((n % 8) as usize, v, now) } else { r.play(n, v, id, now) }));
        if self.garden.rec {
            let at = self.with(|g| g.position());
            self.garden.pressed.insert(n, (at, v));
        }
    }
    pub fn note_off(&mut self, n: i32) {
        self.with(|g| g.calm(|r, now| r.release(n, now)));
        let Some((start, v)) = self.garden.pressed.remove(&n) else { return };
        if !self.garden.rec {
            return;
        }
        let id = self.garden.focus;
        let now = self.with(|g| g.position());
        self.with(|g| {
            g.attempt(|p| {
                let t = &mut p.roots_mut().tracks[id];
                let step = |at: f64| (at / t.division as f64).round();
                let cell = cell_at(t, step(start) as i64) as i32;
                let len = step(now - start).clamp(1., t.size as f64);
                let hit = Hit { n: if id == 3 { n % 8 } else { n }, v, len };
                let list = t.cells.entry(cell).or_default();
                list.retain(|h| h.n != hit.n);
                if list.len() >= 32 {
                    return Err("Ese paso ya tiene 32 notas.".into());
                }
                list.push(hit);
                t.mode = garden_core::roots::Mode::Loop;
                Ok(())
            })
        });
    }
}
const LETTERS: &str = "awsedftgyhujkolp";
pub fn key(s: &mut Studio, name: &str, down: bool) -> bool {
    if let Some(i) = name.parse::<usize>().ok().filter(|i| (1..=9).contains(i)) {
        let c = s.options().get(i - 1).cloned();
        if let (Some(c), true) = (&c, down) {
            s.hit(c.clone())
        }
        return c.is_some();
    }
    if name == "⌫" || name == "⌦" {
        return down && s.garden.roll && s.erase();
    }
    let Some(i) = LETTERS.chars().position(|c| name.starts_with(c)) else { return false };
    let drums = s.garden.focus == 3;
    if drums && i >= 8 {
        return false;
    }
    let n = if s.garden.focus == 2 { 36 } else { 48 } + i as i32;
    if down { s.note_on(n, 0.88) } else { s.note_off(n) }
    true
}
pub fn view(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let b = &s.garden;
    let p = s.p();
    let g = p.roots();
    let run = s.g.tick >= 0;
    let flats = s.flats();
    let options = s.options();
    let live = if run { g.chord_at(s.g.tick) } else { None };
    let flash = b.flash.is_some_and(|t| t.elapsed().as_secs_f32() < 1.25);
    let first = || g.chords.first().or(options.first()).cloned();
    let current = if flash { b.last.clone() } else { live.clone().or(b.last.clone()).or_else(first) };
    let tall = 452.;
    let (one, three) = ((w * 0.27).clamp(330., 380.), 480.);
    let two = w - one - three - 2. * GAP;
    let mut out = area([0., 0., w, 0.]);

    // Bloom
    let inner = one - 28.;
    let mut r = k.rack([0., 0., one, tall], "Bloom").child(strip(k, "free", [14., 44., inner, 36.], &["Guiado", "Libre"], b.free as usize, |s, i| {
        s.garden.free = i == 1;
        if i == 0 && s.garden.color == 6 {
            s.garden.color = 2
        }
    }));
    r = if b.free {
        let names: Vec<_> = Kind::ALL.iter().map(|k| k.name()).collect();
        let on = Kind::ALL.iter().position(|x| *x == b.kind).unwrap_or(0);
        r.child(strip(k, "kind", [14., 88., inner, 34.], &names, on, |s, i| s.garden.kind = Kind::ALL[i]))
    } else {
        let scale = if p.scale == Scale::Pentatonica { "Menor para acordes" } else { p.scale.name() };
        let said = format!("{} · {scale} / Toca un grado con 1–7", NOTES[p.root as usize]);
        r.child(area([14., 88., inner, 34.]).center().child(words(said, 12.5, 440., k.muted)))
    };
    let cols = if b.free { 6 } else { 4 };
    let gap = 8.;
    let size = (inner - gap * (cols - 1) as f32) / cols as f32;
    let high = if b.free { size * 1.25 } else { 74. };
    let y0 = 130. + (156. - 2. * high - gap).max(0.) / 2.;
    let at = |i: usize| [14. + (i % cols) as f32 * (size + gap), y0 + (i / cols) as f32 * (high + gap), size, high];
    let name = current.as_ref().map(|c| c.name.clone()).unwrap_or_default();
    for (i, c) in options.iter().enumerate() {
        let small = if b.free { NOTES[i] } else { ROMAN[i] };
        let on = name == c.name;
        let c2 = c.clone();
        r = r.child(pad(k, format!("chord-{i}"), at(i), &c.name, small, k.band(0), on, on && flash, move |s, _, down| {
            if down {
                s.hit(c2.clone())
            }
        }))
    }
    if !b.free {
        r = r.child(pad(k, "chord-rest".into(), at(7), "—", "Pausa", k.band(0), name == "—", false, |s, _, down| {
            if down {
                s.hit(Chord::rest())
            }
        }))
    }
    r = r.child(strip(k, "color", [14., 296., inner, 34.], &COLORS[..if b.free { 7 } else { 6 }], b.color, |s, i| s.garden.color = i));
    let third = inner / 3.;
    let knobs = [
        ("Movimiento", Range::new(b.movement, [0., 100.], 90., |s, v| s.garden.movement = v).unit("%")),
        ("Apertura", Range::new(b.spread, [0., 3.], 0., |s, v| s.garden.spread = v)),
        ("Rasgueo", Range::new(b.strum, [0., 95.], 21., |s, v| s.garden.strum = v).unit(" ms")),
    ];
    for (i, (name, a)) in knobs.into_iter().enumerate() {
        r = r.child(dial(s, k, &format!("bloom-{i}"), name, [14. + third * i as f32, 342., third, 98.], a, k.tone))
    }
    out = out.child(r);

    // Flora
    let sw = two - 28.;
    let sh = (tall - 112.).min(sw * 0.95);
    let notes = current.as_ref().map_or(String::new(), |c| c.notes.iter().map(|n| spell(flats, &note(*n))).collect::<Vec<_>>().join(" · "));
    out = out.child(
        k.rack([one + GAP, 0., two, tall], "Flora")
            .child(aside(k, two, if run { format!("Compás {}", s.g.tick / 16 + 1) } else { String::new() }))
            .child(monitor(s, k, [14., 44. + (tall - 112. - sh) / 2., sw, sh], 5. + p.wave[0] as f32))
            .child(k.loud(name, [16., tall - 56., two * 0.45, 40.], 27.))
            .child(area([two * 0.4, tall - 44., two * 0.6 - 16., 18.]).child(
                row().size(two * 0.6 - 16., 18.).justify_end().child(text(notes).font(TextStyle::new(11.5, 460.).family(FIGURES)).color(k.muted).truncate()),
            )),
    );
    out = out.child(mixer(s, k, [w - three, 0., three, tall]));

    let mut y = tall + GAP;
    if p.print.is_none() {
        let (e, h) = take(s, k, w, false);
        if g.take.is_some() {
            out = out.child(e.absolute(0., y));
            y += h + GAP
        }
        out = out.child(progression(s, k, w).absolute(0., y));
        y += 124. + GAP
    }
    let (e, h) = track(s, k, w, live.as_ref());
    (out.child(e.absolute(0., y)), y + h)
}
fn mixer(s: &Studio, k: Kit, [x, y, w, h]: Rect) -> El {
    let p = s.p();
    let g = p.roots();
    let mut b = k.rack([x, y, w, h], "Mezcla");
    let one = (w - 20.) / 5.;
    for i in 0..5 {
        let t = &g.tracks[i];
        let c = k.band(i);
        let on = s.garden.focus == i;
        let heard = g.open(i);
        let mut unit = area([10. + one * i as f32, 40., one, h - 52.]);
        if i > 0 {
            unit = unit.child(area([0., 0., 1., h - 52.]).fill(Color::srgb(0).alpha(0.55))).child(area([1., 0., 1., h - 52.]).fill(white(0.05)))
        }
        let tape = k
            .tap(format!("strip-{i}"), NAMES[i], [6., 0., one - 12., 46.], move |s, _| s.choose_track(i))
            .a11y_selected(on)
            .radius(6.)
            .fill(if on { c } else { k.screen })
            .box_shadow(sunk(1., 3., 0.5));
        let tape = if on { tape } else { tape.hover(k.screen.blend(c, 0.12)).child(area([6., 0., one - 24., 2.]).fill(c)) };
        let ink = if on { Color::srgb(0x17131a) } else { c };
        let tape = tape
            .child(area([0., 6., one - 12., 18.]).center().child(words(NAMES[i], 13.5, 580., ink)))
            .child(figure(t.mode.name(), [7., 27., one - 22., 14.], 10., if on { ink } else { k.muted }));
        let pan = Range::patch(t.pan, [-100., 100.], 0., move |p, v| p.roots_mut().tracks[i].pan = v).both().said(|v| {
            if v == 0. { "Centro".into() } else { format!("{} {:.0}", if v < 0. { "L" } else { "R" }, v.abs()) }
        });
        let level = Range::patch(p.level(i), [0., 100.], 46., move |p, v| {
            while p.levels.len() <= i {
                p.levels.push(46.)
            }
            p.levels[i] = v
        });
        let said = format!("{:.0}%", p.level(i));
        let (top, tall) = (176., h - 52. - 176. - 34.);
        let mid = one / 2.;
        unit = unit
            .child(tape)
            .child(dial_in(s, k, &format!("pan-{i}"), "", [6., 44., one - 12., 88.], pan, "cap-satin", c))
            .child(k.hard(format!("mute-{i}"), "M", format!("Silenciar {}", NAMES[i]), [mid - 33., 138., 30., 30.], t.mute, k.alert, move |s, _| s.change(|p| p.roots_mut().tracks[i].mute ^= true)))
            .child(k.hard(format!("solo-{i}"), "S", format!("Solo {}", NAMES[i]), [mid + 3., 138., 30., 30.], t.solo, k.band(4), move |s, _| s.change(|p| p.roots_mut().tracks[i].solo ^= true)))
            .child(k.fader(s, &format!("level-{i}"), &format!("Nivel {}", NAMES[i]), [8., top, 46., tall], level.clone(), "fader-metal", c))
            .child(k.meter([one - 13., top + 8., 4., tall - 16.], if heard { place(s.meters[i]) } else { 0. }, true, format!("meter-{i}")));
        for m in 0..=5 {
            let at = top + 23. + (tall - 46.) * m as f32 / 5.;
            unit = unit.child(figure(format!("{}", 100 - 20 * m), [57., at - 7., 24., 14.], 9., k.muted))
        }
        let r = [9., h - 52. - 28., one - 18., 24.];
        unit = unit.child(k.figure_box(format!("level-{i}-value"), "", said, r, move |s, tx| crate::controls::typed(s, NAMES[i], level.clone(), tx)));
        b = b.child(if heard { unit } else { unit.opacity(0.62) })
    }
    b
}
fn progression(s: &Studio, k: Kit, w: f32) -> El {
    let g = s.p().roots();
    let b = &s.garden;
    let n = g.chords.len();
    let run = s.g.tick >= 0;
    let said = match b.replace {
        Some(i) => format!("Elige otro acorde para el compás {}", i + 1),
        None if b.writing => "Cada acorde añade un compás".into(),
        None => "Selecciona un compás para cambiarlo".into(),
    };
    let mut r = k.rack([0., 0., w, 124.], &format!("Progresión · {n}/16")).child(aside(k, w, said));
    r = r
        .child(dim(k.button("capture-chords", if b.writing { "■ Terminar" } else { "+ Capturar" }, [14., 62., 108., 36.], b.writing, |s, _| {
            s.garden.replace = None;
            s.garden.writing ^= true
        }), n >= 16))
        .child(dim(k.button("drop-chord", "Quitar", [w - 90., 62., 76., 36.], false, |s, _| {
            let at = s.garden.replace.take();
            s.change(|p| {
                let c = &mut p.roots_mut().chords;
                if !c.is_empty() {
                    c.remove(at.unwrap_or(c.len() - 1).min(c.len() - 1));
                }
            })
        }), n == 0));
    let count = n.max(4);
    let (x, room) = (134., w - 134. - 102.);
    let one = room / count as f32;
    for i in 0..count {
        let at = [x + one * i as f32, 48., one - 6., 62.];
        let Some(c) = g.chords.get(i) else {
            r = r.child(area(at).radius(8.).border(1., white(0.09)).child(figure(format!("{:02}", i + 1), [9., 8., 40., 14.], 10., k.muted.alpha(0.6))));
            continue;
        };
        let now = run && !g.use_take && (s.g.tick / 16) as usize % n == i;
        let c2 = c.clone();
        let mut e = tape(k, format!("bar-{i}"), at, "", b.replace == Some(i), now, move |s, _| {
            s.try_chord(c2.clone());
            s.garden.replace = if s.garden.replace == Some(i) { None } else { Some(i) };
            s.garden.writing = false
        })
        .label(format!("Compás {} · {}", i + 1, c.name))
        .child(figure(format!("{:02}", i + 1), [9., 8., 40., 14.], 10., k.muted))
        .child(label(c.name.clone(), [9., 28., one - 20., 24.], 15., 560., k.ink));
        if now {
            let f = (s.g.tick % 16) as f32 / 16.;
            e = e.child(area([(one - 8.) * f, 0., 2., 62.]).fill(k.ink))
        }
        r = r.child(e)
    }
    r
}
fn track(s: &Studio, k: Kit, w: f32, live: Option<&Chord>) -> (El, f32) {
    let b = &s.garden;
    let p = s.p();
    let i = b.focus;
    let t = &p.roots().tracks[i];
    let inner = w - 28.;
    let print = p.print.is_some();
    let mut line = row().size(inner, 38.).gap(10.).items_center();
    line = line.child(k.push("open-roll", "", "Piano roll", if b.roll { Look::Lit } else { Look::Plain }, false, |s, _| s.garden.roll ^= true));
    if !print {
        let modes = modes_for(i);
        let edit = move |f: fn(&mut garden_core::roots::Track, usize)| move |s: &mut Studio, n: usize| s.change(|p| f(&mut p.roots_mut().tracks[i], n));
        const SWING: [i32; 9] = [0, 5, 10, 15, 20, 25, 33, 40, 50];
        const TURN: [(&str, Direction); 3] = [("→", Direction::Forward), ("←", Direction::Back), ("↔", Direction::Both)];
        let turn = TURN.iter().find(|x| x.1 == t.direction).unwrap().0;
        let ints = |a: i32, b: i32| (a..=b).map(|n| n.to_string()).collect::<Vec<_>>();
        line = line
            .child(pick_in(k, "track-mode", "", "Modo de pista", t.mode.name(), 96., modes.iter().map(|m| m.name().into()).collect(), false, move |s, n| {
                s.change(|p| p.roots_mut().tracks[i].mode = modes[n])
            }))
            .child(pick_in(k, "track-size", "Pasos", "Pasos", &t.size.to_string(), 66., ints(1, 64), false, edit(|t, n| t.size = n as i32 + 1)))
            .child(pick_in(k, "track-division", "", "Resolución", &format!("1/{}", 16 / t.division), 76., [1, 2, 4, 8].map(|d| format!("1/{}", 16 / d)).to_vec(), false, edit(|t, n| t.division = 1 << n)))
            .child(pick_in(k, "track-turn", "Giro", "Dirección del patrón", turn, 62., TURN.map(|x| x.0.to_owned()).to_vec(), false, edit(|t, n| t.direction = TURN[n].1)))
            .child(pick_in(k, "track-offset", "Inicio", "Desplazamiento", &(t.offset % t.size + 1).to_string(), 66., ints(1, t.size), false, edit(|t, n| t.offset = n as i32)))
            .child(pick_in(k, "track-swing", "Swing", "Swing", &format!("{:.0}%", t.swing), 74., SWING.map(|n| format!("{n}%")).to_vec(), false, edit(|t, n| t.swing = SWING[n] as f64)))
            .child(k.push("track-rec", "", if b.rec { "■ Fin de toma" } else { "● Grabar teclas" }, if b.rec { Look::Lit } else { Look::Plain }, false, |s, _| {
                if s.garden.rec {
                    let held: Vec<i32> = s.garden.pressed.keys().copied().collect();
                    for n in held {
                        s.note_off(n)
                    }
                    s.garden.rec = false
                } else {
                    s.with(|g| if !g.running { g.play() });
                    s.garden.rec = true
                }
            }))
            .child(k.push("track-clear", "", "Borrar toma", Look::Plain, t.cells.is_empty(), move |s, _| s.change(|p| p.roots_mut().tracks[i].cells.clear())))
    }
    let letters = if i == 3 { "A W S E D F T G · 8 pads" } else { "A W S E D F T G Y H U J K" };
    let mut y = 90.;
    let mut parts = vec![line.absolute(14., 42.)];
    let step = if s.g.tick < 0 { -1 } else { cell_at(t, s.g.tick / t.division as i64) as i32 };
    if b.roll {
        let (e, h) = roll::view(s, k, inner);
        parts.push(e.absolute(14., y));
        y += h + 8.
    } else if !print {
        // Sixteen a row, so a long pattern still reads.
        let cols = t.size.min(16);
        let one = inner / cols as f32;
        for c in 0..t.size {
            let hits = t.cells.get(&c);
            let said = hits.map_or("·".into(), |h| {
                h.iter().map(|h| if i == 3 { INSTRUMENTS[drum_key(h.n) as usize].into() } else { note(h.n) }).collect::<Vec<_>>().join(" ")
            });
            let at = [14. + one * (c % cols) as f32, y + 40. * (c / cols) as f32, one - 4., 36.];
            let now = step == c;
            let e = k.tap(format!("cell-{c}"), format!("Borrar paso {}", c + 1), at, move |s, _| s.change(|p| {
                p.roots_mut().tracks[i].cells.remove(&c);
            }));
            let e = e.radius(6.).fill(k.face.blend(k.band(i), if hits.is_some() { 0.3 } else if now { 0.12 } else { 0. })).border(1., if now { k.band(i) } else { white(0.07) });
            let e = if hits.is_none() { e.disabled(true) } else { e };
            parts.push(e.center().child(text(said).font(TextStyle::new(11., 470.).family(FIGURES)).color(if hits.is_some() { k.ink } else { k.muted }).truncate()))
        }
        y += 40. * ((t.size + cols - 1) / cols) as f32 + 8.
    }
    let bed = 124.;
    let flash = b.flash.is_some_and(|t| t.elapsed().as_secs_f32() < 1.25);
    let held: Vec<i32> = if !s.g.sounding.is_empty() {
        s.g.sounding.iter().filter(|e| e.id == i).map(|e| if i == 3 { 48 + e.n } else { e.n }).collect()
    } else if flash && i == 1 {
        b.last.as_ref().map(|c| c.notes.clone()).unwrap_or_default()
    } else {
        live.filter(|_| i == 1).map(|c| c.notes.clone()).unwrap_or_default()
    };
    let scale = p.scale.steps();
    let low = if i == 2 { 36 } else { 48 };
    let root = p.root;
    let name = |n: i32| if i == 3 { INSTRUMENTS[(n % 8) as usize].to_owned() } else { note(n) };
    parts.push(dial(s, k, "tempo", "Tempo", [14., y + 6., 110., 112.], Range::patch(p.bpm, [48., 180.], 78., |p, v| p.bpm = v).unit(" BPM"), k.band(2)));
    parts.push(piano(
        k,
        [136., y, w - 272., bed],
        Keys {
            key: "track-keys",
            low,
            count: if i == 3 { 8 } else { 25 },
            flat: i == 3,
            name: &name,
            hint: &|n| LETTERS.chars().nth((n - low) as usize).filter(|_| i != 3 || n - low < 8).map_or(String::new(), |c| c.to_uppercase().to_string()),
            marks: &|n| i != 3 && scale.contains(&(n - root).rem_euclid(12)),
            held: &|n| held.contains(&n),
        },
        |s, n, v| match v {
            Some(v) => s.note_on(n, v),
            None => s.note_off(n),
        },
    ));
    parts.push(dial(s, k, "volume", "Máster", [w - 124., y + 6., 110., 112.], Range::patch(p.volume, [0., 100.], 72., |p, v| p.volume = v).unit("%"), k.band(2)));
    let h = y + bed + 16.;
    (el().size(w, h).child(k.rack([0., 0., w, h], NAMES[i]).child(aside(k, w, letters)).children(parts)), h)
}
