// SPDX-License-Identifier: GPL-3.0-only
//! Cultivo: what the garden will do on its own, and how much it may change.
use crate::{
    app::*,
    controls::{Range, dial, typed},
    flora::lattice,
    frame::{GAP, pick_in},
    kit::*,
    parts::*,
    pieces::*,
    sound::vary,
};
use garden_core::{
    motion::{CENTER, Point, Trace, locate},
    music::{Growth, Link, Source, Target},
    project::Book,
    roots::NAMES,
    score::{Performance, Voice, modulation, plan, signal},
};
use crate::tongue::Told;
use rune::{Drag, El, LineCap, Phase, Shape, Tx, el, row};
use std::{cell::RefCell, rc::Rc, sync::Arc};

struct Drawing {
    path: Trace,
    touched: bool,
    value: Point,
    epoch: u64,
}
type Ahead = (Arc<Book>, i32, i64, Rc<Vec<(i64, Voice)>>);
#[derive(Default)]
pub struct Grow {
    field: usize,
    bars: Option<i32>,
    drawing: Option<Drawing>,
    hand: Option<Point>,
    ahead: RefCell<Option<Ahead>>,
}
type Field = (&'static str, &'static str, fn(&mut Growth) -> &mut f64);
const FIELDS: [Field; 6] = [
    ("Densidad", "Frecuencia de las notas.", |g| &mut g.density),
    ("Cambio", "Probabilidad de variar una nota del motivo.", |g| &mut g.mutation),
    ("Memoria", "Vuelve al motivo inicial al final de una frase.", |g| &mut g.memory),
    ("Deriva", "Abre y cierra el filtro lentamente.", |g| &mut g.drift),
    ("Tensión", "Lleva las últimas notas de un grupo a un registro más alto.", |g| &mut g.tension),
    ("Pulso", "Desplaza el tiempo y la intensidad de las notas.", |g| &mut g.human),
];
const FROM: [(Source, &str, &str); 5] = [
    (Source::Orbit, "Orbit", "Onda lenta y regular"),
    (Source::Kick, "Kick", "Golpe de bombo"),
    (Source::Wind, "Wind", "Azar suave"),
    (Source::Clock, "Clock", "Pulso del reloj"),
    (Source::Pitch, "Pitch", "Fundamental del acorde"),
];
const TO: [(Target, &str); 5] =
    [(Target::Corte, "Corte"), (Target::Eco, "Eco"), (Target::Probabilidad, "Probabilidad"), (Target::Velocidad, "Velocidad"), (Target::Afinacion, "Afinación")];
const PERIODS: [i64; 8] = [1, 2, 4, 8, 16, 32, 64, 128];
fn length(n: i64) -> String {
    if n < 16 { format!("1/{}", 16 / n) } else { format!("{} comp.", n / 16) }
}

impl Studio {
    fn grown(&mut self, f: impl FnOnce(&mut Growth)) {
        self.change(|p| f(p.growth.get_or_insert_with(Growth::default)))
    }
    fn link(&mut self, i: usize, f: impl FnOnce(&mut Link)) {
        self.change(|p| {
            if let Some(l) = p.links.as_mut().and_then(|l| l.get_mut(i)) {
                f(l)
            }
        })
    }
    fn reach(&mut self, to: Option<Point>) {
        self.grow.hand = to;
        if to.is_some() {
            self.with(|g| g.touch(|r, now| r.touch(to, now)))
        } else {
            self.with(|g| g.calm(|r, now| r.touch(None, now)))
        }
        let at = self.g.position;
        if let (Some(d), Some(v)) = (&mut self.grow.drawing, to) {
            d.path.update(at, Some(v));
            d.touched = true;
            d.value = v
        }
    }
    /// The trace being drawn follows the bar, and closes at the end of it.
    pub fn trace(&mut self) {
        let at = self.g.position;
        let Some(d) = &mut self.grow.drawing else { return };
        d.path.update(at, None);
        if d.path.progress() >= 1. || !self.g.running || d.epoch != self.g.epoch || self.page != Page::Grow {
            self.keep_trace()
        }
    }
    fn keep_trace(&mut self) {
        let Some(d) = self.grow.drawing.take() else { return };
        self.reach(None);
        if d.touched && d.epoch == self.g.epoch && !self.locked() {
            self.change(|p| p.motion = Some(d.path.finish()))
        }
    }
    fn draw_trace(&mut self) {
        if self.grow.drawing.is_some() {
            return self.keep_trace();
        }
        self.with(|g| g.play());
        let at = self.g.position;
        let value = locate(self.p().motion.as_ref(), at);
        let bars = self.grow.bars.unwrap_or(self.p().motion.as_ref().map_or(2, |m| m.bars));
        self.grow.drawing = Some(Drawing { path: Trace::new(bars, at, value), touched: false, value, epoch: self.g.epoch })
    }
    fn ahead(&self) -> (i64, Rc<Vec<(i64, Voice)>>) {
        let start = self.g.tick.max(0) / 64 * 64;
        let mut kept = self.grow.ahead.borrow_mut();
        if !kept.as_ref().is_some_and(|k| Arc::ptr_eq(&k.0, &self.g.book) && k.1 == self.g.scene && k.2 == start) {
            let still = Performance::default();
            let all = (0..64).flat_map(|i| plan(self.p(), start + i, &still).into_iter().map(move |v| (i, v))).collect();
            *kept = Some((self.g.book.clone(), self.g.scene, start, Rc::new(all)))
        }
        (start, kept.as_ref().unwrap().3.clone())
    }
}
pub fn view(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let p = s.p();
    let inner = w - 28.;
    let mut out = area([0., 0., w, 0.]);
    let state = p.growth.clone().unwrap_or_default();

    // Semilla
    let seed = Range::patch(p.seed as f64, [0., 2147483647.], 36., |p, v| p.seed = v as i64);
    let line = row()
        .size(inner, 36.)
        .gap(12.)
        .items_center()
        .child(words("Número", 13., 450., k.muted))
        .child(el().size(112., 34.).child(k.figure_box("seed", "", p.seed.to_string(), [0., 0., 112., 34.], move |s, tx| typed(s, "Semilla", seed.clone(), tx))))
        .child(k.push("grow-evolve", "", if p.evolve { "● Evolución" } else { "○ Bucle" }, if p.evolve { Look::Lit } else { Look::Plain }, false, |s, _| s.change(|p| p.evolve ^= true)))
        .child(k.push("grow-vary", "", "Variar motivo", Look::Plain, state.locks[0], |s, _| {
            let group = s.p().seed % 4;
            vary(s, group)
        }))
        .child(words("Fija una pista para conservar su patrón al crecer.", 12.5, 440., k.muted).truncate());
    let fh = 200.;
    let fw = inner - 210.;
    let (_, events) = s.ahead();
    let (one, lane) = (fw / 64., fh / 5.);
    let mut pen = Shape::new();
    for i in 0..=64 {
        pen = pen.rect([one * i as f32, 0., 1., fh], veil(if i % 16 == 0 { 0.26 } else if i % 4 == 0 { 0.11 } else { 0.035 }))
    }
    for i in 1..5 {
        pen = pen.rect([0., lane * i as f32, fw, 1.], veil(0.1))
    }
    for (i, e) in events.iter() {
        let high = if e.id == 3 { e.n as f32 / 7. } else { e.n.rem_euclid(24) as f32 / 23. };
        let r = [one * (*i as f32 + e.at as f32), lane * e.id as f32 + 5. + (lane - 16.) * (1. - high), (one * e.len as f32 - 1.).max(2.5), 5.];
        pen = pen.rect(r, k.band(e.id).alpha(0.5 + 0.5 * e.v as f32))
    }
    if s.g.tick >= 0 {
        pen = pen.rect([one * (s.g.position as f32 % 64.), 0., 2., fh], k.ink)
    }
    let mut r = k.rack([0., 0., w, 300.], "Semilla").child(aside(k, w, "4 compases")).child(line.absolute(14., 44.)).child(
        k.glass([14., 88., fw, fh]).role("img").named("Notas programadas para cuatro compases").child(page(pen, [0., 0., fw, fh])),
    );
    for i in 0..5 {
        let y = 88. + lane * i as f32;
        let on = state.locks[i];
        r = r
            .child(label(NAMES[i], [w - 196., y + 4., 60., 17.], 13., 560., k.band(i)))
            .child(k.cap(p.roots().tracks[i].mode.name(), [w - 196., y + 20., 90., 15.]))
            .child(k.button(format!("lock-{i}"), if on { "Fijo" } else { "Libre" }, [w - 86., y + 6., 72., 28.], on, move |s, _| s.grown(|g| g.locks[i] ^= true)))
    }
    out = out.child(r);

    // Crecimiento
    let y = 300. + GAP;
    let field = s.grow.field;
    let hint = if field == 6 { "Compases entre avances de la armonía generada." } else { FIELDS[field].1 };
    let mut r = k.rack([0., y, w, 188.], "Crecimiento").child(aside(k, w, "Pistas en Grow")).child(k.cap(format!("{hint} Los clips que grabaste conservan sus notas."), [16., 158., inner, 18.]));
    let one = inner / 7.;
    let first = Growth::default();
    for i in 0..7 {
        let at = [14. + one * i as f32, 44., one, 108.];
        let a = if i == 6 {
            Range::new(state.pace as f64, [1., 16.], 2., |s, v| {
                s.grow.field = 6;
                s.grown(|g| g.pace = v as i64)
            })
            .unit(" comp.")
        } else {
            let of = FIELDS[i].2;
            let mut now = state.clone();
            Range::new(*of(&mut now), [0., 100.], *of(&mut first.clone()) as f32, move |s, v| {
                s.grow.field = i;
                s.grown(|g| *of(g) = v)
            })
            .unit("%")
        };
        r = r.child(dial(s, k, &format!("grow-{i}"), if i == 6 { "Ciclo" } else { FIELDS[i].0 }, at, a, k.tone))
    }
    out = out.child(r);

    let y = y + 188. + GAP;
    let (e, h) = links(s, k, w);
    out = out.child(e.absolute(0., y));
    let y = y + h + GAP;
    let (e, h) = stroke(s, k, w);
    (out.child(e.absolute(0., y)), y + h)
}
fn links(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let p = s.p();
    let list = p.links.as_deref().unwrap_or(&[]);
    let at = s.g.tick.max(0);
    let still = Performance::default();
    let kick = |t: i64| plan(p, t, &still).iter().any(|e| e.id == 3 && e.n == 0);
    let m = modulation(p, at, kick(at), None, s.grow.hand);
    let mut body = vec![];
    let tall = 92.;
    let inner = w - 28.;
    for (i, l) in list.iter().enumerate() {
        let y = 44. + tall * i as f32;
        let tone = k.band(i % 5);
        let from = FROM.iter().find(|x| x.0 == l.source).unwrap();
        let to = TO.iter().find(|x| x.0 == l.target).unwrap();
        let (cw, ch) = ((inner - 730.).max(170.), 56.);
        let mut pen = Shape::new().rect([0., ch / 2., cw, 1.], veil(0.2));
        let from_tick = (at - 32).max(0);
        let line: Vec<[f32; 2]> = (0..=64)
            .map(|j| {
                let t = from_tick + j;
                let v = signal(p, t, l, l.source == Source::Kick && kick(t), None) * l.amount / 100.;
                [cw * j as f32 / 64., ch / 2. - (ch * 0.42) * v as f32]
            })
            .collect();
        pen = pen.stroke(line, 1.8, tone).rect([cw * (at - from_tick) as f32 / 64., 0., 1.5, ch], k.ink.alpha(0.8));
        let fixed = matches!(l.source, Source::Pitch | Source::Kick);
        let line = row()
            .size(inner, tall)
            .gap(14.)
            .items_center()
            .child(pick_in(k, &format!("link-from-{i}"), "Fuente", "Fuente", from.1, 96., FROM.map(|x| x.1.to_owned()).to_vec(), false, move |s, n| s.link(i, |l| l.source = FROM[n].0)))
            .child(el().size(cw, ch).child(k.glass([0., 0., cw, ch]).role("img").named(from.2).child(page(pen, [0., 0., cw, ch]))))
            .child(pick_in(k, &format!("link-period-{i}"), "Periodo", "Periodo", &length(l.period), 100., PERIODS.map(length).to_vec(), fixed, move |s, n| s.link(i, |l| l.period = PERIODS[n])))
            .child(el().size(86., tall).child(dial(s, k, &format!("link-amount-{i}"), "Cantidad", [0., 0., 86., tall - 2.], Range::new(l.amount, [-100., 100.], 40., move |s, v| s.link(i, |l| l.amount = v)).both().unit("%"), tone)))
            .child(pick_in(k, &format!("link-to-{i}"), "Destino", "Destino", to.1, 124., TO.map(|x| x.1.to_owned()).to_vec(), false, move |s, n| s.link(i, |l| l.target = TO[n].0)))
            .child(k.push(&format!("link-drop-{i}"), "close", "", Look::Plain, false, move |s, _| {
                s.change(|p| {
                    if let Some(l) = &mut p.links {
                        l.remove(i);
                    }
                })
            }).named(format!("Quitar conexión {}", i + 1)));
        body.push(line.absolute(14., y))
    }
    let y = 46. + tall * list.len() as f32;
    let full = list.len() >= 8;
    let add = |source: Source, amount: f64| move |s: &mut Studio, _: &mut Tx| s.change(|p| p.links.get_or_insert_default().push(Link { source, target: Target::Corte, amount, period: 32 }));
    body.push(
        row()
            .size(inner, 36.)
            .gap(12.)
            .items_center()
            .child(k.push("link-add", "add", "Conectar", Look::Plain, full, add(Source::Orbit, 40.)))
            .child(k.push("link-kick", "", "Bombo → corte", Look::Plain, full, add(Source::Kick, -55.)))
            .child(words("Prueba Orbit → Eco. Conecta una voz al filtro en Sonido para oír el corte.", 12.5, 440., k.muted).truncate())
            .absolute(14., y),
    );
    let h = y + 50.;
    let said = format!("{:.0} Hz · {:.0}% eco · {:.1} ct", m.cutoff, m.echo, m.tune);
    (el().size(w, h).child(k.rack([0., 0., w, h], "Modulación").child(aside(k, w, said)).children(body)), h)
}
/// Cutoff and echo under one finger, and the way it went.
fn stroke(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let m = s.p().motion.as_ref();
    let g = &s.grow;
    let run = s.g.tick >= 0;
    let h = 286.;
    let (pw, ph) = (300., h - 58.);
    let v = g.drawing.as_ref().map(|d| d.value).or(g.hand).unwrap_or(if run { locate(m, s.g.position) } else { CENTER });
    let (px, py) = (v.x as f32 * pw, (1. - v.y as f32) * ph);
    let mut pen = lattice(Shape::new(), [0., 0., pw, ph], k.ink, 28.);
    pen = pen.rect([px - 0.5, 0., 1., ph], k.band(1).alpha(0.45)).rect([0., py - 0.5, pw, 1.], k.band(0).alpha(0.45));
    let held = g.hand.is_some();
    pen = pen.fill(arc(px, py, if held { 15. } else { 12. }, 0., 360., 36), k.band(0).alpha(0.25)).fill(arc(px, py, 7., 0., 360., 28), k.band(0));
    let pad = k
        .glass([14., 44., pw, ph])
        .key("trace")
        .role("application")
        .named(format!("Corte {:+.1} oct. · Eco {:+.0}%", v.octaves(), v.echo()))
        .cursor(rune::Cursor::Crosshair)
        .child(page(pen, [0., 0., pw, ph]))
        .child(figure("ECO ↑", [8., 6., 60., 14.], 10., k.muted))
        .child(figure("CORTE →", [pw - 62., ph - 20., 60., 14.], 10., k.muted))
        .on_drag(|s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
            tx.instant();
            if matches!(d.phase, Phase::Up) || d.cancelled {
                return s.reach(None);
            }
            let at = |v: f32| v.clamp(0., 1.) as f64;
            s.reach(Some(Point { x: at(d.x / d.w), y: at(1. - d.y / d.h) }))
        });
    let left = 14. + pw + 20.;
    let room = w - left - 16.;
    let bars = g.bars.unwrap_or(m.map_or(2, |m| m.bars));
    let recording = g.drawing.as_ref().map(|d| d.path.progress() as f32);
    let mut line = row()
        .size(room, 36.)
        .gap(12.)
        .items_center()
        .child(pick_in(k, "trace-bars", "Compases", "Duración del trazo", &bars.to_string(), 62., [1, 2, 4, 8].map(|n: i32| n.to_string()).to_vec(), recording.is_some(), |s, i| s.grow.bars = Some(1 << i)))
        .child(k.push("trace-rec", "", if recording.is_some() { "■ Terminar trazo" } else { "● Grabar trazo" }, if recording.is_some() { Look::Lit } else { Look::Plain }, false, |s, _| s.draw_trace()));
    if let (Some(m), None) = (m, recording) {
        line = line
            .child(k.push("trace-on", "", if m.enabled { "Trazo activo" } else { "Usar trazo" }, if m.enabled { Look::Lit } else { Look::Plain }, false, |s, _| {
                s.change(|p| {
                    if let Some(m) = &mut p.motion {
                        m.enabled ^= true
                    }
                })
            }))
            .child(k.push("trace-drop", "", "Borrar trazo", Look::Plain, false, |s, _| s.change(|p| p.motion = None)))
    }
    let story = if recording.is_some() {
        "Mueve el punto hasta que se llene la barra. Mantén esta vista abierta."
    } else {
        "Arrastra el punto hacia la derecha para abrir el filtro y hacia arriba para sumar eco. Graba el recorrido para repetirlo al tempo de tu sesión."
    };
    let gh = 84.;
    let mut pen = Shape::new().rect([0., gh / 2., room, 1.], veil(0.2));
    if let Some(done) = recording {
        pen = pen.rect([0., 0., room * done, gh], k.band(0).alpha(0.7))
    } else if let Some(m) = m {
        let n = m.path.len() as f32;
        // A point every few pixels is all the eye can tell.
        let each = (m.path.len() / 400).max(1);
        let line = |of: fn(&Point) -> f64| m.path.iter().enumerate().step_by(each).map(|(i, p)| [room * i as f32 / n, gh - 5. - (gh - 10.) * of(p) as f32]).collect::<Vec<_>>();
        let a = if m.enabled { 1. } else { 0.5 };
        pen = pen.stroke(line(|p| p.x), 1.8, k.band(1).alpha(a)).stroke(line(|p| p.y), 1.8, k.band(0).alpha(a));
        if run && m.enabled {
            let size = m.bars as f64 * 16.;
            pen = pen.line([room * (s.g.position % size / size) as f32, 0.], [room * (s.g.position % size / size) as f32, gh], 2., LineCap::Butt, k.ink)
        }
    }
    let status = match (recording, m) {
        (Some(f), _) => format!("Grabando · {:.0}%", f * 100.),
        (_, Some(m)) => format!("Trazo de {} comp. · {}", m.bars, if m.enabled { "activo" } else { "en pausa" }),
        _ => "El centro conserva los valores de tu panel.".into(),
    };
    let e = k
        .rack([0., 0., w, h], "Trazo X · Y")
        .child(pad)
        .child(line.absolute(left, 44.))
        .child(k.story(story, [left, 92., room, 44.], 13.))
        .child(k.glass([left, 144., room, gh]).role("img").named("Movimiento de corte y eco por compás").child(page(pen, [0., 0., room, gh])))
        .child(k.cap(status, [left, 238., room, 20.]));
    (el().size(w, h).child(e), h)
}
