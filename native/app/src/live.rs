// SPDX-License-Identifier: GPL-3.0-only
//! Bloom en vivo: one key and a few modifiers make a chord, and the garden
//! can follow it.
use crate::{app::*, controls::{Range, dial}, frame::{GAP, pick_in}, kit::*, parts::*, pieces::*};
use garden_core::{
    harmony::modes_for,
    music::{NOTES, Scale, Timbre, note},
    roots::{Arp, Chord, Kind, Mode, NAMES, guide},
};
use crate::tongue::Told;
use rune::{El, el, row};

const SHAPES: [(&str, Kind); 4] = [("Dim", Kind::Dim), ("Min", Kind::Min), ("Maj", Kind::Maj), ("Sus4", Kind::Sus4)];
/// The four shapes and the four colours, as their pads and keys go.
pub const MODS: [&str; 8] = ["Dim", "Min", "Maj", "Sus4", "6", "M7", "7", "9"];
const LETTERS: &str = "qwerasdf";
const DIGITS: &str = "1234567890-=⌫";

#[derive(Clone, Copy, Debug, PartialEq, Default)]
pub enum Form {
    #[default]
    Guide,
    Note,
    Of(Kind),
}
#[derive(Clone, Debug, PartialEq)]
struct Press {
    id: String,
    key: i32,
    v: f64,
}
/// What was last asked of the sound, to ask again only when it changes.
type Asked = (Chord, Option<i32>, String);
#[derive(Default)]
pub struct Live {
    form: Form,
    colors: Vec<usize>,
    /// Modifiers that last as long as they are held, by who holds them.
    moment: Vec<(String, usize)>,
    rotation: i32,
    register: i32,
    bass: bool,
    presses: Vec<Press>,
    last: Option<Press>,
    hold: bool,
    pedal: bool,
    /// Modifiers last while pressed, instead of staying.
    fleeting: bool,
    octave: i32,
    top: Option<i32>,
    low: Option<i32>,
    grid: f64,
    picked: Option<usize>,
    asked: Option<Asked>,
    pub epoch: u64,
    pub ran: bool,
}
fn invert(mut notes: Vec<i32>, steps: i32) -> Vec<i32> {
    for _ in 0..steps.abs() {
        let moved = if steps > 0 { notes.remove(0) + 12 } else { notes.pop().unwrap_or(60) - 12 };
        notes.push(moved);
        notes.sort()
    }
    notes
}
/// The chord a key means. `colors` are indices of 6, M7, 7 and 9.
pub fn interpret(key: i32, tonic: i32, scale: &[i32], form: Form, colors: &[usize], rotation: i32) -> Chord {
    let (mut pitch, mut form, mut seventh) = (key, form, false);
    if form == Form::Guide {
        let distance = (key - tonic + 120) % 12;
        let degree = scale.iter().rposition(|&n| n <= distance).unwrap_or(0);
        pitch -= distance - scale[degree];
        let (kind, maj7) = guide(scale, degree);
        form = Form::Of(kind);
        seventh = maj7
    }
    let root = pitch.rem_euclid(12);
    let named = |name: String, notes: Vec<i32>| Chord { name, root, notes, ..Default::default() };
    let Form::Of(kind) = form else { return named(NOTES[root as usize].into(), vec![pitch]) };
    let has = |c: usize| colors.contains(&c);
    let major = has(1) || has(2) && seventh;
    let minor = has(2) && !seventh;
    let mut tones = kind.intervals().to_vec();
    tones.extend([(has(0), 9), (minor, 10), (major, 11), (has(3), 14)].iter().filter(|t| t.0).map(|t| t.1));
    let suffix = match kind {
        Kind::Maj => String::new(),
        Kind::Min => "m".into(),
        k => k.name().to_lowercase(),
    };
    let number = if has(3) { "9" } else { "7" };
    let mut label = match (major, minor) {
        (true, true) => "(7,M7)".into(),
        (true, false) => format!("maj{number}"),
        (false, true) => number.to_owned(),
        _ => String::new(),
    };
    if has(0) {
        label += if label.is_empty() { "6" } else { "(add6)" }
    }
    if has(3) && major == minor {
        label += if has(0) { "/9" } else { "add9" }
    }
    let notes = invert(tones.iter().map(|n| pitch + n).collect(), rotation);
    named(format!("{}{suffix}{label}", NOTES[root as usize]), notes)
}
/// Pentatonic music still takes its chords from the minor scale.
pub fn scale_of(s: Scale) -> &'static [i32] {
    if s == Scale::Pentatonica { Scale::Menor.steps() } else { s.steps() }
}
impl Live {
    pub fn reset(&mut self) {
        self.presses.clear();
        self.moment.clear();
        self.last = None;
        self.pedal = false;
        self.hold = false
    }
    fn current(&self) -> Option<&Press> {
        self.presses.last().or(if self.hold || self.pedal { self.last.as_ref() } else { None })
    }
    fn form(&self) -> Form {
        let held = self.moment.iter().rev().find_map(|m| SHAPES.get(m.1));
        held.map_or(self.form, |s| Form::Of(s.1))
    }
    fn extra(&self) -> Vec<usize> {
        (0..4).filter(|c| self.colors.contains(c) || self.moment.iter().any(|m| m.1 == c + 4)).collect()
    }
    pub fn down(&mut self, id: &str, key: i32, v: f64) {
        self.presses.retain(|p| p.id != id);
        let p = Press { id: id.into(), key, v };
        self.presses.push(p.clone());
        self.last = Some(p)
    }
    pub fn up(&mut self, id: &str) {
        self.presses.retain(|p| p.id != id);
        self.moment.retain(|m| m.0 != id)
    }
    pub fn modifier(&mut self, id: &str, name: &str, on: bool) {
        self.moment.retain(|m| m.0 != id);
        if let (true, Some(i)) = (on, MODS.iter().position(|m| *m == name)) {
            self.moment.push((id.into(), i))
        }
    }
    pub fn pedal(&mut self, on: bool) {
        self.pedal = on
    }
    pub fn latch(&mut self) {
        if !self.hold && self.presses.is_empty() {
            self.last = None
        }
        self.hold ^= true
    }
    fn pin(&mut self, i: usize) {
        match SHAPES.get(i) {
            Some(s) => self.form = if self.form == Form::Of(s.1) { Form::Guide } else { Form::Of(s.1) },
            None if self.colors.contains(&(i - 4)) => self.colors.retain(|c| *c != i - 4),
            None => self.colors.push(i - 4),
        }
    }
    /// Two knobs a controller can turn: the inversion and the bass octave.
    pub fn knob(&mut self, voicing: bool, to: Option<f64>) -> f64 {
        if voicing {
            if let Some(v) = to {
                self.rotation = (v * 8.).round() as i32 - 4
            }
            return (self.rotation + 4) as f64 / 8.;
        }
        if let Some(v) = to {
            self.register = (v * 2.).round() as i32 - 1
        }
        (self.register + 1) as f64 / 2.
    }
}
impl Studio {
    fn bass_on(&self) -> bool {
        let g = self.p().roots();
        if g.ensemble { g.tracks[2].mode == Mode::Follow } else { self.live.bass }
    }
    fn chord(&self) -> Option<(Chord, Option<i32>, f64)> {
        let l = &self.live;
        let now = l.current()?;
        let p = self.p();
        let mut c = interpret(now.key, p.root, scale_of(p.scale), l.form(), &l.extra(), l.rotation);
        if let Some(top) = l.top {
            for n in &mut c.notes {
                if *n > top {
                    *n -= 12 * ((*n - top + 11) / 12)
                }
            }
            c.notes.push(top);
            c.notes.sort();
            c.notes.dedup()
        }
        let low = self.bass_on().then(|| l.low.unwrap_or(36 + c.root + l.register * 12));
        Some((c, low, now.v))
    }
    /// Make the sound agree with the hands, if they or the garden moved.
    pub fn sing(&mut self) {
        let now = if self.page == Page::Bloom && !self.locked() { self.chord() } else { None };
        let v = now.as_ref().map_or(0.9, |c| c.2);
        let next: Option<Asked> = now.map(|(c, low, _)| {
            let p = self.p();
            let modes: Vec<_> = p.roots().tracks.iter().map(|t| t.mode.name()).collect();
            (c, low, format!("{v} {:?} {} {modes:?} {:?}", p.scale, p.root, p.timbres))
        });
        if next == self.live.asked {
            return;
        }
        let ensemble = self.p().roots().ensemble;
        let garden = self.p().roots().clone();
        self.live.asked = next.clone();
        self.with(|g| {
            g.idle(next.is_some() && ensemble && !g.running);
            match next {
                Some((c, low, _)) => g.perform(Some(c), low, v, Some(&garden)),
                None => g.perform(None, None, 0.9, None),
            }
        })
    }
}
pub fn key(s: &mut Studio, name: &str, down: bool) -> bool {
    let id = format!("key-{name}");
    if let Some(way) = ["z", "x"].iter().position(|n| *n == name) {
        s.wheel(0, if down { way as f64 * 2. - 1. } else { 0. });
        return true;
    }
    let l = &mut s.live;
    if !down {
        l.up(&id)
    } else if let Some(i) = DIGITS.chars().position(|c| name.starts_with(c)) {
        l.down(&id, 48 + 12 * l.octave + i as i32, 0.88)
    } else if let Some(i) = LETTERS.chars().position(|c| name.starts_with(c)) {
        l.moment.push((id, i))
    } else if name == "[" || name == "]" {
        l.rotation = (l.rotation + if name == "[" { -1 } else { 1 }).clamp(-4, 4)
    } else {
        return false;
    }
    s.sing();
    true
}
pub fn view(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let l = &s.live;
    let p = s.p();
    let g = p.roots();
    let chord = s.chord();
    let mut b = area([0., 0., w, 0.]);
    let tall = 344.;
    let (one, three) = ((w * 0.295).min(400.), (w * 0.295).min(400.));
    let two = w - one - three - 2. * GAP;

    // Bloom
    let r = k.rack([0., 0., one, tall], "Bloom");
    let form = l.form();
    let inner = one - 28.;
    let mut tabs = row().size(inner - 86., 36.).px(3.).py(3.).gap(2.);
    for (name, f) in [("Guía", Form::Guide), ("Nota", Form::Note)] {
        let half = (inner - 86. - 8.) / 2.;
        tabs = tabs.child(el().size(half, 30.).child(k.segment(format!("form-{name}"), name, [0., 0., half, 30.], form == f, move |s, _| {
            s.live.form = f;
            s.sing()
        })))
    }
    let extra = l.extra();
    let mut r = r.child(k.plane(tabs, Plane::Inset, 0.).absolute(14., 46.)).child(
        k.button("fix", if l.fleeting { "Pulsar" } else { "Fijar" }, [14. + inner - 76., 46., 76., 36.], !l.fleeting, |s, _| s.live.fleeting ^= true)
            .hint(if l.fleeting { "Los modificadores duran lo que los mantienes" } else { "Los modificadores quedan puestos" }),
    );
    let (gap, size) = (9., (inner - 27.) / 4.);
    let high = ((tall - 96. - 50. - gap) / 2.).min(size * 1.06);
    for (i, name) in MODS.iter().enumerate() {
        let on = if i < 4 { form == Form::Of(SHAPES[i].1) } else { extra.contains(&(i - 4)) };
        let at = [14. + (i % 4) as f32 * (size + gap), 96. + (i / 4) as f32 * (high + gap), size, high];
        let letter = LETTERS[i..i + 1].to_uppercase();
        let hit = l.moment.iter().any(|m| m.1 == i);
        r = r.child(pad(k, format!("mod-{i}"), at, name, &letter, k.band(if i < 4 { 0 } else { 1 }), on, hit, move |s, _, down| {
            if s.live.fleeting {
                s.live.modifier(&format!("pad-{i}"), MODS[i], down)
            } else if down {
                s.live.pin(i)
            }
            s.sing()
        }))
    }
    let scale = if p.scale == Scale::Pentatonica { "Menor" } else { p.scale.name() };
    let said = if form == Form::Guide { format!("{} · {scale} · 7 según grado", NOTES[p.root as usize]) } else { "Q W E R · Tipo de acorde".into() };
    for (i, v) in [said, "A S D F · Extensiones".into()].into_iter().enumerate() {
        r = r.child(area([14., tall - 42. + 16. * i as f32, inner, 16.]).center().child(words(v, 12., 440., k.muted)))
    }
    b = b.child(r);

    // Flora
    let live = chord.is_some();
    let lamp = area([two - 98., 14., 84., 12.]).child(
        row().size(84., 12.).gap(6.).items_center().child(el().size(6., 6.).radius(3.).fill(if live { k.band(3) } else { k.muted.alpha(0.4) })).child(words(if live { "En vivo" } else { "En silencio" }, 11.5, 440., k.muted)),
    );
    let screen_w = (two - 28.).min((tall - 110.) * 1.68);
    let (name, spelled) = match &chord {
        Some((c, low, _)) => {
            let notes: Vec<_> = c.notes.iter().map(|n| note(*n)).collect();
            (c.name.clone(), notes.join(" · ") + &low.map_or(String::new(), |n| format!(" / {}", note(n))))
        }
        None => ("—".into(), String::new()),
    };
    b = b.child(
        k.rack([one + GAP, 0., two, tall], "Flora")
            .child(lamp)
            .child(monitor(s, k, [(two - screen_w) / 2., 46., screen_w, tall - 110.], 5. + p.wave[0] as f32))
            .child(k.loud(name, [16., tall - 52., 200., 40.], 28.).key("chord-name"))
            .child(area([200., tall - 40., two - 216., 18.]).child(row().size(two - 216., 18.).justify_end().child(rune::text(spelled).font(rune::TextStyle::new(12., 460.).family(FIGURES)).color(k.muted).truncate()))),
    );

    // Voces
    let inner = three - 28.;
    let timbre = p.timbre(1).name();
    let mut r = k
        .rack([w - three, 0., three, tall], "Voces")
        .child(
            pick_in(k, "timbre-1", "Pad", "Timbre Pad", timbre, 112., Timbre::ALL.iter().map(|t| t.name().to_owned()).collect(), false, |s, i| set_timbre(s, 1, Timbre::ALL[i]))
                .absolute(three - 190., 6.),
        )
        .child(dial(s, k, "voicing", "Voicing", [14., 52., inner / 2., 126.], Range::new(l.rotation as f64, [-4., 4.], 0., |s, v| {
            s.live.rotation = v as i32;
            s.sing()
        }).both(), k.tone))
        .child(dial(s, k, "octave-low", "Oct. bajo", [14. + inner / 2., 60., inner / 2., 112.], Range::new(l.register as f64, [-1., 1.], 0., |s, v| {
            s.live.register = v as i32;
            s.sing()
        }).both(), k.tone));
    let third = (inner - 16.) / 3.;
    let half = (inner - 8.) / 2.;
    let bass_on = s.bass_on();
    let y = 198.;
    r = r
        .child(k.button("bass", "Bajo", [14., y, third, 36.], bass_on, move |s, _| {
            if s.p().roots().ensemble {
                s.change(|p| p.roots_mut().tracks[2].mode = if bass_on { Mode::Manual } else { Mode::Follow })
            } else {
                s.live.bass ^= true
            }
            s.sing()
        }))
        .child(k.button("hold", "Hold", [22. + third, y, third, 36.], l.hold, |s, _| {
            s.live.latch();
            s.sing()
        }))
        .child(k.button("let-go", "Soltar", [30. + 2. * third, y, third, 36.], false, |s, _| {
            s.live.reset();
            s.sing()
        }));
    let dim = |e: El, off: bool| if off { e.disabled(true).opacity(0.45) } else { e };
    let highest = chord.as_ref().and_then(|c| c.0.notes.last().copied());
    let lowest = chord.as_ref().and_then(|c| c.1);
    let top_said = l.top.map_or("Fijar agudo".into(), |n| format!("Agudo {}", note(n)));
    let low_said = l.low.map_or("Fijar bajo".into(), |n| format!("Bajo {}", note(n)));
    let can = chord.is_some() && g.chords.len() < 16;
    r = r
        .child(dim(k.button("fix-top", top_said, [14., y + 44., half, 36.], l.top.is_some(), move |s, _| {
            s.live.top = if s.live.top.is_none() { highest } else { None };
            s.sing()
        }), highest.is_none() && l.top.is_none()))
        .child(dim(k.button("fix-low", low_said, [22. + half, y + 44., half, 36.], l.low.is_some(), move |s, _| {
            s.live.low = if s.live.low.is_none() { lowest } else { None };
            s.sing()
        }), lowest.is_none() && l.low.is_none()))
        .child(k.button("click", "Click", [14., y + 88., half, 36.], s.g.metronome, |s, _| s.with(|g| g.metronome ^= true)).hint("Pulso de referencia durante la reproducción"))
        .child(dim(k.button("capture", format!("Capturar {}/16", g.chords.len()), [22. + half, y + 88., half, 36.], false, |s, _| {
            if let Some((c, low, _)) = s.chord() {
                s.change(|p| p.roots_mut().capture(Chord { bass: low, ..c }))
            }
        }), !can));
    b = b.child(r);

    // Teclas
    let mut y = tall + GAP;
    let base = 48 + 12 * l.octave;
    let current = l.current().map(|c| c.key);
    let bed = 236.;
    // The wheels, and then as many octaves as fit with keys a finger wide.
    let wheels = 118.;
    let bench = w - 28. - wheels;
    let octaves = (((bench - 6.) / 44. - 1.) / 7.).floor().clamp(1., 4.) as i32;
    // The computer's keys play the second octave when there are several.
    let low = if octaves > 2 { base - 12 } else { base };
    let mine = base..base + 13;
    let heard: Vec<i32> = chord.iter().flat_map(|c| c.0.notes.iter().copied().chain(c.1)).collect();
    b = b.child(
        k.rack([0., y, w, bed], "Teclas")
            .child(k.cap(format!("Octava {}", l.octave + 3), [w - 148., 10., 66., 20.]))
            .child(dim(k.button("octave-down", "−", [w - 78., 7., 30., 26.], false, |s, _| s.live.octave -= 1), l.octave <= -1))
            .child(dim(k.button("octave-up", "+", [w - 44., 7., 30., 26.], false, |s, _| s.live.octave += 1), l.octave >= 2))
            .child(wheel(k, "wheel-pitch", "Pitch", [14., 40., 48., bed - 70.], 0, s.g.wheels[0]).hint("Dobla dos semitonos y vuelve solo · Z y X"))
            .child(wheel(k, "wheel-mod", "Mod", [70., 40., 48., bed - 70.], 1, s.g.wheels[1]).hint("Vibrato. Doble clic lo quita"))
            .child(area([14., bed - 25., 48., 18.]).center().child(words("Pitch", 12., 470., k.muted)))
            .child(area([70., bed - 25., 48., 18.]).center().child(words("Mod", 12., 470., k.muted)))
            .child(piano(
                k,
                [14. + wheels, 40., bench, bed - 40. - 30.],
                Keys {
                    key: "live-keys",
                    low,
                    count: 12 * octaves + 1,
                    flat: false,
                    name: &note,
                    hint: &|n| if mine.contains(&n) { DIGITS.chars().nth((n - base) as usize).unwrap_or(' ').to_string() } else { String::new() },
                    marks: &|n| heard.contains(&n),
                    held: &|n| current == Some(n),
                },
                |s, n, v| {
                    let id = format!("mouse-{n}");
                    match v {
                        Some(v) => s.live.down(&id, n, v),
                        None => s.live.up(&id),
                    }
                    s.sing()
                },
            ))
            .child(area([14. + wheels, bed - 25., bench, 18.]).center().child(words("Desliza entre teclas · [ ] invierten el acorde · Z X doblan el tono · Esc suelta todo · Hold sostiene la última nota", 12., 440., k.muted))),
    );
    y += bed + GAP;
    let (e, h) = take(s, k, w, true);
    b = b.child(e.absolute(0., y));
    y += h + GAP;
    let (e, h) = shared(s, k, w, chord.as_ref().map(|c| c.0.name.clone()));
    b = b.child(e.absolute(0., y));
    (b, y + h)
}
pub fn set_timbre(s: &mut Studio, id: usize, t: Timbre) {
    s.change(|p| {
        let mut all: Vec<Timbre> = (0..5).map(|i| p.timbre(i)).collect();
        all[id] = t;
        p.timbres = Some(all)
    })
}
/// The strip of the recorded take. Bloom records it, Jardín shows it.
pub fn take(s: &Studio, k: Kit, w: f32, records: bool) -> (El, f32) {
    let g = s.p().roots();
    let t = g.take.as_ref();
    let busy = s.g.take;
    let tape_h = if t.is_some() { 74. } else { 0. };
    let picked = s.live.picked.and_then(|i| Some((i, t?.events.get(i)?.clone()))).filter(|_| busy.is_none());
    let h = 60. + tape_h + if picked.is_some() { 44. } else { 0. };
    let grid = s.live.grid;
    const GRIDS: [f64; 5] = [0., 0.5, 1., 2., 4.];
    let grids: Vec<String> = GRIDS.iter().map(|d| if *d == 0. { "Libre".into() } else { format!("1/{}", 16. / d) }).collect();
    let title = t.map_or("Toma".into(), |t| format!("Toma · {} comp. · {} acordes", t.bars, t.events.len()));
    let mut line = row().size(w - 32., 60.).gap(10.).items_center().child(words(title, 13., 560., k.ink));
    if records {
        let said = if busy.is_some() { "■ Guardar toma" } else { "● Grabar acordes" };
        line = line.child(k.push("take", "", said, if busy.is_some() { Look::Lit } else { Look::Plain }, false, move |s, _| {
            if s.g.take.is_some() {
                return s.with(|g| g.finish_take());
            }
            s.live.reset();
            s.sing();
            s.with(|g| g.record(grid, None))
        }));
        if t.is_some() && busy.is_none() {
            let off = !s.g.running || !g.use_take;
            line = line.child(k.push("overdub", "", "Sobregrabar", Look::Plain, off, move |s, _| {
                let layer = s.p().roots().take.clone();
                s.live.reset();
                s.sing();
                s.with(|g| g.record(grid, layer))
            }).hint("Activa la toma y pulsa Tocar para sustituir solo las notas que interpretes"))
        }
    }
    if t.is_some() {
        let on = g.use_take;
        line = line.child(k.push("take-on", "", if on { "Toma activa" } else { "Usar toma" }, if on { Look::Lit } else { Look::Plain }, busy.is_some(), |s, _| {
            s.change(|p| p.roots_mut().use_take ^= true)
        }))
    }
    let which = GRIDS.iter().position(|d| *d == grid).unwrap_or(0);
    line = line.child(pick_in(k, "take-grid", "Ajuste", "Cuantizar acordes", &grids[which], 90., grids.clone(), busy.is_some(), |s, i| s.live.grid = GRIDS[i]));
    if t.is_some() && grid != 0. && busy.is_none() {
        line = line.child(k.push("take-snap", "", "Ajustar toma", Look::Plain, false, move |s, _| {
            s.change(|p| {
                let g = p.roots_mut();
                g.take = g.take.take().map(|t| crate::take::snap(t, grid));
                g.use_take = true
            })
        }))
    }
    let said = match (busy, t) {
        (Some((true, ..)), _) => "Esperando el primer acorde".into(),
        (Some((_, bar, last)), _) => format!("● {bar} / {last} comp."),
        (_, None) => "El reloj comienza con tu primera nota.".into(),
        _ if g.use_take => "Pulsa Tocar para escuchar.".into(),
        _ => "Suena la progresión por compases.".to_owned(),
    };
    line = line.child(el().grow(1.)).child(words(said, 12., 440., k.muted).key("take-status"));
    let mut b = k.rack([0., 0., w, h], "").child(line.absolute(16., 0.));
    if let Some(t) = t {
        let (run, size) = (w - 32., t.bars as f32 * 16.);
        let mut bed = k.glass([16., 58., run, 60.]);
        for i in 0..t.bars {
            let x = run * i as f32 / t.bars as f32;
            bed = bed.child(area([x, 0., 1., 60.]).fill(k.line)).child(figure((i + 1).to_string(), [x + 4., 1., 24., 12.], 9., k.muted))
        }
        let at = if g.use_take && s.g.running { s.g.position as f32 % size } else { -1. };
        for (i, e) in t.events.iter().enumerate() {
            let r = [run * e.at as f32 / size, 16., (run * e.len as f32 / size - 2.).max(5.), 38.];
            let now = at >= e.at as f32 && at < (e.at + e.len) as f32;
            bed = bed.child(tape(k, format!("take-{i}"), r, &e.chord.name, s.live.picked == Some(i), now, move |s, _| {
                s.live.picked = if s.live.picked == Some(i) { None } else { Some(i) };
                if let Some(c) = s.p().roots().take.as_ref().and_then(|t| t.events.get(i)).map(|e| e.chord.clone()) {
                    s.with(|g| g.touch(|r, now| r.preview(&c, now)))
                }
            }))
        }
        if at >= 0. {
            bed = bed.child(area([run * at / size, 0., 1.5, 60.]).fill(k.band(0)))
        }
        b = b.child(bed)
    }
    if let Some((i, e)) = picked {
        let said = format!("{} · pulso {:.2} · {:.2} pulsos", e.chord.name, e.at / 4. + 1., e.len / 4.);
        b = b.child(
            row().size(w - 32., 40.).gap(12.).items_center().child(words(said, 12.5, 450., k.ink)).child(k.push("take-mute", "", "Silenciar acorde", Look::Plain, false, move |s, _| {
                s.live.picked = None;
                s.change(|p| {
                    let g = p.roots_mut();
                    if let Some(t) = &mut g.take {
                        t.events.remove(i);
                        if t.events.is_empty() {
                            g.take = None;
                            g.use_take = false
                        }
                    }
                })
            })).absolute(16., h - 46.),
        )
    }
    (b, h)
}
/// Who follows the chord, and what each one is playing.
fn shared(s: &Studio, k: Kit, w: f32, chord: Option<String>) -> (El, f32) {
    let g = s.p().roots();
    let on = g.ensemble;
    let h = if on { 208. } else { 50. };
    let button = k.button("ensemble", if on { "● Ensamble" } else { "Conectar ensamble" }, [w - 154., 9., 140., 32.], on, |s, _| {
        s.change(|p| p.roots_mut().ensemble ^= true);
        s.live.asked = None;
        s.sing()
    });
    let mut b = k.rack([0., 0., w, h], "Armonía compartida").child(button);
    if !on {
        return (b, h);
    }
    let run = s.g.tick >= 0;
    let source = chord.clone().or_else(|| if run { g.chord_at(s.g.tick).map(|c| c.name) } else { None });
    let who = if chord.is_none() && run { "Jardín" } else { "Bloom" };
    let said = format!("{who} · {}", source.unwrap_or(if run { "Semilla" } else { "toca una tecla" }.into()));
    b = b.child(k.label(said, [16., 46., w - 32., 20.]));
    let quarter = (w - 32. - 3. * 9.) / 4.;
    for (j, id) in [1usize, 2, 0, 4].into_iter().enumerate() {
        let t = &g.tracks[id];
        let linked = !matches!(t.mode, Mode::Manual | Mode::Loop);
        let notes = s.g.parts[id].iter().map(|n| note(*n)).collect::<Vec<_>>().join(" ");
        let said = if !g.open(id) {
            "Silenciado".into()
        } else if t.mode == Mode::Loop {
            "Patrón propio".into()
        } else if !linked {
            "Desconectado".into()
        } else if notes.is_empty() {
            "—".into()
        } else {
            notes.clone()
        };
        let modes = modes_for(id);
        let glow = linked && !notes.is_empty() && g.open(id);
        let list = modes.iter().map(|m| m.name().to_owned()).collect();
        b = b.child(
            k.glass([16. + j as f32 * (quarter + 9.), 72., quarter, 80.])
                .child(area([0., 0., quarter, 3.]).fill(k.band(id).alpha(if glow { 1. } else { 0.35 })))
                .child(k.label(NAMES[id], [12., 12., 80., 34.]))
                .child(pick_in(k, &format!("mode-{id}"), "", &format!("Modo {}", NAMES[id]), t.mode.name(), 104., list, false, move |s, i| {
                    s.change(|p| p.roots_mut().tracks[id].mode = modes[i])
                }).absolute(quarter - 114., 11.))
                .child(figure(said, [12., 51., quarter - 20., 20.], 12., if glow { k.band(id) } else { k.muted })),
        )
    }
    if g.tracks[0].mode == Mode::Arp {
        let mut line = row().h(36.).px(3.).py(3.).gap(2.).items_center().child(words("ARP", 12., 560., k.muted).px(10.));
        for (a, name) in [(Arp::Up, "↑"), (Arp::Down, "↓"), (Arp::Both, "↕")] {
            line = line.child(k.pick(&format!("arp-{name}"), name, g.arp == a, move |s, _| s.change(|p| p.roots_mut().arp = a)))
        }
        for d in [4, 2, 1] {
            line = line.child(k.pick(&format!("arp-div-{d}"), &format!("1/{}", 16 / d), g.tracks[0].division == d, move |s, _| {
                s.change(|p| p.roots_mut().tracks[0].division = d)
            }))
        }
        b = b.child(k.plane(line, Plane::Inset, 0.).absolute(16., 162.))
    } else {
        b = b.child(k.cap("Follow sigue el acorde · Grow varía sus notas · Elige Arp en Lead para arpegiar", [16., 168., w - 32., 20.]))
    }
    (b, h)
}
