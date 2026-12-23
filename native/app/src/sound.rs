// SPDX-License-Identifier: GPL-3.0-only
//! Panel de sonido: two oscillators, their shape in time, the motif in a
//! circle, and the leads between what sounds and where it goes.
use crate::{
    app::*,
    controls::{Range, dial, typed},
    frame::{GAP, pick_in},
    kit::*,
    live::set_timbre,
    parts::*,
    pieces::*,
};
use garden_core::{
    music::{Env, INPUTS, SOURCES, Timbre, WAVES, note, phrase, route},
    roots::{Mode, NAMES},
    score::{cell_at, variation},
};
use rune::{Color, Drag, El, Key, KeyEvent, LineCap, Phase, Shape, TextStyle, Tx, row, text};
use std::rc::Rc;

#[derive(Default)]
pub struct Sound {
    /// A jack chosen: four sources, then four inputs.
    jack: Option<usize>,
    /// Where the lead in hand is, on the bay.
    loose: Option<(usize, [f32; 2])>,
    corner: Option<usize>,
}
/// Peach, ice, lilac and mint: one for each source.
const TONES: [usize; 4] = [0, 1, 2, 3];
const LETTERS: &str = "awsedftgyhujkolp";
const SHAPES: [&str; 4] = [
    "M0 13 Q9 -7 18 13 T36 13 T54 13 T72 13",
    "M0 13 L9 3 27 23 45 3 63 23 72 13",
    "M0 23 L24 3 24 23 48 3 48 23 72 3",
    "M0 23 V3 H18 V23 H36 V3 H54 V23 H72",
];
fn play(s: &mut Studio, n: i32, v: Option<f64>) {
    match v {
        Some(v) => s.with(|g| g.touch(|r, now| r.play(n, v, 0, now))),
        None => s.with(|g| g.calm(|r, now| r.release(n, now))),
    }
}
pub fn key(s: &mut Studio, name: &str, down: bool) -> bool {
    let Some(i) = LETTERS.chars().position(|c| name.starts_with(c)) else { return false };
    play(s, 48 + i as i32, down.then_some(0.85));
    true
}
pub fn view(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let p = s.p();
    let g = p.roots();
    let position = |id: usize| {
        let t = &g.tracks[id];
        if s.g.tick < 0 || p.print.is_some() || matches!(t.mode, Mode::Manual | Mode::Loop) {
            return -1;
        }
        (cell_at(t, s.g.tick / t.division as i64) % 8) as i32
    };
    let mut out = area([0., 0., w, 0.]);
    let mut line = row().size(w - 28., 50.).gap(14.).items_center();
    for id in [0, 1, 2, 4] {
        let names = Timbre::ALL.iter().map(|t| t.name().to_owned()).collect();
        let e = pick_in(k, &format!("voice-{id}"), NAMES[id], &format!("Timbre {}", NAMES[id]), p.timbre(id).name(), 104., names, false, move |s, i| set_timbre(s, id, Timbre::ALL[i]));
        line = line.child(e.help(p.timbre(id).about()))
    }
    line = line.child(rune::el().grow(1.)).child(words("La forma de onda elige VCO.", 12.5, 440., k.muted));
    out = out.child(k.rack([0., 0., w, 50.], "").child(line.absolute(14., 0.)));

    let y = 50. + GAP;
    let tall = 582.;
    let one = (w * 0.285).max(330.);
    let three = (w * 0.275).max(320.);
    let two = w - one - three - 2. * GAP;
    out = out.child(voices(s, k, one, tall).absolute(0., y));

    let sw = two - 28. - 20.;
    let sh = (tall - 46. - 128.).min(sw * 0.8);
    let sy = 46. + (tall - 46. - 128. - sh) / 2.;
    let mut r = k
        .rack([one + GAP, y, two, tall], "Flora")
        .child(aside(k, two, if s.g.tick >= 0 { "Sonando" } else { "Listo" }))
        .child(monitor(s, k, [14., sy, sw, sh], 5. + p.wave[0] as f32))
        .child(sides(s, k, [14. + sw + 8., sy, 12., sh]));
    let quarter = (two - 28.) / 4.;
    let mix = [
        ("Res", Range::patch(p.q, [0.1, 12.], 2.2, |p, v| p.q = (v * 10.).round() / 10.).step(0.1).said(|v| format!("{v:.1}"))),
        ("Eco", Range::patch(p.echo, [0., 100.], 46., |p, v| p.echo = v).unit("%")),
        ("Sala", Range::patch(p.room, [0., 100.], 52., |p, v| p.room = v).unit("%")),
        ("Máster", Range::patch(p.volume, [0., 100.], 72., |p, v| p.volume = v).unit("%")),
    ];
    for (i, (name, a)) in mix.into_iter().enumerate() {
        r = r.child(dial(s, k, &format!("mix-{i}"), name, [14. + quarter * i as f32, tall - 116., quarter, 106.], a, k.band(3)))
    }
    out = out.child(r);
    out = out.child(orbit(s, k, three, tall, position(0)).absolute(w - three, y));

    let y = y + tall + GAP;
    let bay = 204.;
    out = out.child(leads(s, k, w, bay).absolute(0., y));
    let y = y + bay + GAP;
    let low = 200.;
    let left = (w * 0.29).max(350.);
    out = out.child(masks(s, k, left, low, position(3)).absolute(0., y));

    let wide = w - left - GAP;
    let mut r = k.rack([left + GAP, y, wide, low], "Teclado").child(aside(k, wide, "A W S E D F T G Y H U J K"));
    for (i, id) in [2, 3].into_iter().enumerate() {
        r = r.child(dial(s, k, &format!("low-{id}"), SOURCES[id], [12. + 82. * i as f32, 56., 80., 116.], level(s, id), k.band(TONES[id])))
    }
    let held: Vec<i32> = s.g.sounding.iter().filter(|e| e.id == 0).map(|e| e.n).collect();
    r = r.child(piano(
        k,
        [186., 46., wide - 200., low - 60.],
        Keys {
            key: "sound-keys",
            low: 48,
            count: 25,
            flat: false,
            name: &note,
            hint: &|n| LETTERS.chars().nth((n - 48) as usize).map_or(String::new(), |c| c.to_uppercase().to_string()),
            marks: &|_| false,
            held: &|n| held.contains(&n),
        },
        play,
    ));
    out = out.child(r);
    (out, y + low)
}
fn level(s: &Studio, i: usize) -> Range {
    Range::patch(s.p().level(i), [0., 100.], 50., move |p, v| p.levels[i] = v).unit("%")
}
fn voices(s: &Studio, k: Kit, w: f32, h: f32) -> El {
    let p = s.p();
    let mut r = k.rack([0., 0., w, h], "Voces");
    let wide = w - 28. - 196.;
    for i in 0..2 {
        let y = 46. + 116. * i as f32;
        let tone = k.band(TONES[i]);
        let mut pen = Shape::new();
        {
            pen = pen.stroke_svg(SHAPES[p.wave[i]], 2., LineCap::Round, tone)
        }
        let on = p.wave[i];
        r = r.child(
            k.tap(format!("wave-{i}"), format!("{} {} › cambiar onda", SOURCES[i], WAVES[on]), [14., y + 8., wide, 90.], move |s, _| {
                s.change(|p| p.wave[i] = (on + 1) % 4);
                if s.p().timbres.is_some() {
                    set_timbre(s, i, Timbre::Vco)
                }
            })
            .radius(10.)
            .fill(k.screen)
            .box_shadow(sunk(1., 3., 0.6))
            .hover(k.screen.blend(white(1.), 0.04))
            .child(label(SOURCES[i], [11., 8., wide - 20., 16.], 13., 580., tone))
            .child(rune::canvas(pen.view_box(72., 26.)).size(84., 30.).absolute((wide - 84.) / 2., 31.))
            .child(label(format!("{} ›", WAVES[on]), [11., 67., wide - 20., 16.], 11.5, 460., tone)),
        );
        r = r.child(dial(s, k, &format!("osc-{i}"), if i == 0 { "Nivel A" } else { "Nivel B" }, [w - 206., y, 94., 110.], level(s, i), tone));
        let a = if i == 0 {
            Range::patch(p.cutoff, [100., 10000.], 1600., |p, v| p.cutoff = v)
                .step(10.)
                .log()
                .said(|v| if v > 999. { format!("{:.1} kHz", v / 1000.) } else { format!("{v:.0} Hz") })
        } else {
            Range::patch(p.tune, [-35., 35.], 6., |p, v| p.tune = v).both().unit(" ct")
        };
        r = r.child(dial(s, k, &format!("osc-more-{i}"), if i == 0 { "Corte" } else { "Afinación" }, [w - 110., y, 96., 110.], a, tone))
    }
    let y = 46. + 232. + 6.;
    r.child(envelope(s, k, [14., y, w - 28., h - y - 14.]))
}
type Stage = (&'static str, fn(&mut Env) -> &mut f64, fn(f32) -> String);
const STAGES: [Stage; 4] = [
    ("Ataque", |e| &mut e.attack, |v| format!("{:.0} ms", 6. + 950. * (v / 100.).powi(2))),
    ("Caída", |e| &mut e.decay, |v| format!("{:.0} ms", 10. + 550. * (v / 100.).powi(2))),
    ("Sostén", |e| &mut e.sustain, |v| format!("{v:.0}%")),
    ("Salida", |e| &mut e.release, |v| format!("{:.0} ms", 50. + 2300. * (v / 100.).powi(2))),
];
fn stage(env: &Env, i: usize) -> Range {
    let mut e = *env;
    let (_, of, said) = STAGES[i];
    Range::patch((*of(&mut e) * 100.).round(), [0., 100.], [9., 38., 45., 42.][i], move |p, v| *of(&mut p.env) = v / 100.).said(said)
}
/// Attack, decay, sustain and release, as four corners a hand can move.
fn envelope(s: &Studio, k: Kit, [x, y, w, h]: Rect) -> El {
    let env = s.p().env;
    let tone = k.band(0);
    let gh = h - 50.;
    let (l, t, pw, ph) = (32., 14., w - 44., gh - 32.);
    const ALL: f32 = 320.;
    const GATE: f32 = 215.;
    let v = [env.attack, env.decay, env.sustain, env.release].map(|v| v as f32 * 100.);
    let at = move |time: f32, level: f32| [l + pw * time / ALL, t + ph * (1. - level / 100.)];
    let corners = [at(v[0], 100.), at(v[0] + v[1], v[2]), at(GATE, v[2]), at(GATE + v[3], 0.)];
    let mut pen = Shape::new();
    for i in 0..=8 {
        let a = at(ALL * i as f32 / 8., 0.);
        pen = pen.line(a, [a[0], t], 1., LineCap::Butt, white(0.05))
    }
    for i in 0..=4 {
        let a = at(0., 25. * i as f32);
        pen = pen.line(a, [l + pw, a[1]], 1., LineCap::Butt, white(0.05))
    }
    let end = at(ALL, 0.);
    let line: Vec<_> = [at(0., 0.)].into_iter().chain(corners).chain([end]).collect();
    pen = pen.fill(line.clone(), tone.alpha(0.15)).line(at(GATE, 0.), at(GATE, 100.), 1., LineCap::Butt, tone.alpha(0.5)).stroke(line, 1.8, tone);
    let held = s.sound.corner;
    for (i, [cx, cy]) in corners.into_iter().enumerate() {
        let r = if held == Some(i) { 6. } else { 4.2 };
        pen = pen.fill(arc(cx, cy, r + 1.6, 0., 360., 24), tone).fill(arc(cx, cy, r, 0., 360., 24), if held == Some(i) { tone } else { k.screen })
    }
    let mut glass = k.glass([0., 0., w, gh]).key("envelope").role("group").label("Envolvente").child(page(pen, [0., 0., w, gh]));
    for i in 0..=4 {
        let v = 25 * i;
        glass = glass.child(area([0., at(0., v as f32)[1] - 7., 26., 14.]).child(row().size(26., 14.).justify_end().child(text(v.to_string()).font(TextStyle::new(9.5, 460.).family(FIGURES)).color(k.muted))))
    }
    for (i, [cx, cy]) in corners.into_iter().enumerate() {
        let up = i != 1 && cy > 20.;
        glass = glass.child(figure(["A", "D", "S", "R"][i], [cx - 3., if up { cy - 21. } else { cy + 7. }, 12., 13.], 10., k.ink))
    }
    glass = glass.on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
        tx.instant();
        if matches!(d.phase, Phase::Down) {
            let far = |c: &[f32; 2]| (c[0] - d.x).hypot(c[1] - d.y);
            s.sound.corner = (0..4).min_by(|a, b| far(&corners[*a]).total_cmp(&far(&corners[*b]))).filter(|i| far(&corners[*i]) < 60.);
            s.with(|g| {
                g.end();
                g.begin()
            });
            return;
        }
        if let Some(i) = s.sound.corner.filter(|_| d.dx.abs() + d.dy.abs() > 1.) {
            let near = |v: f32| (v.clamp(0., 100.).round() / 100.) as f64;
            let time = (d.x - l) / pw * ALL;
            let high = near(100. * (1. - (d.y - t) / ph));
            s.change(|p| {
                let e = &mut p.env;
                match i {
                    0 => e.attack = near(time),
                    1 => {
                        e.decay = near(time - e.attack as f32 * 100.);
                        e.sustain = high
                    }
                    2 => e.sustain = high,
                    _ => e.release = near(time - GATE),
                }
            })
        }
        if matches!(d.phase, Phase::Up) || d.cancelled {
            s.sound.corner = None;
            s.with(|g| g.end())
        }
    });
    let mut b = area([x, y, w, h]).child(glass);
    let one = w / 4.;
    for (i, (name, ..)) in STAGES.iter().enumerate() {
        let a = stage(&env, i);
        let at = [one * i as f32, gh + 6., one - 4., 42.];
        let shown = a.text();
        let e = crate::controls::gestures(s, k, area(at), &format!("stage-{i}"), name, a.clone(), crate::controls::Travel::Turn)
            .cursor(rune::Cursor::ResizeNs)
            .child(area([0., 2., one - 4., 15.]).center().child(words(*name, 11.5, 450., k.muted)))
            .child(
                k.tap(format!("stage-value-{i}"), format!("Escribir {name}"), [4., 18., one - 12., 22.], move |s, tx| typed(s, name, a.clone(), tx))
                    .center()
                    .hover(k.screen)
                    .child(text(shown).font(TextStyle::new(12., 500.).family(FIGURES)).color(k.ink)),
            );
        b = b.child(e)
    }
    b
}
fn orbit(s: &Studio, k: Kit, w: f32, h: f32, lead: i32) -> El {
    let p = s.p();
    let mut r = k.rack([0., 0., w, h], "Secuencia").child(aside(k, w, format!("1/{}", 16 / p.roots().tracks[0].division)));
    let d = (w - 28.).min(h - 46. - 70.);
    let (cx, cy) = (w / 2., 46. + (h - 46. - 62.) / 2.);
    let disc = |r: f32, c: Color| area([cx - r, cy - r, r * 2., r * 2.]).radius(r).fill(c);
    r = r
        .child(disc(d / 2., Color::srgb(0x0b0b0e)).box_shadow(sunk(2., 8., 0.8)).box_shadow(shine(1., 0.1, false)))
        .child(disc(d * 0.38, Color::srgb(0).alpha(0.)).border(1., white(0.09)));
    let bar = s.g.tick.max(0) / 16 * 8;
    for (i, degree) in p.steps.iter().copied().enumerate() {
        let a = i as f32 * std::f32::consts::FRAC_PI_4;
        let size = 54.;
        let (x, y) = (cx + d * 0.38 * a.sin(), cy - d * 0.38 * a.cos());
        let pitch = phrase(p, p.seed, p.evolve, bar + i as i64, None).lead;
        let now = lead == i as i32;
        let shift = move |s: &mut Studio, by: i32| s.change(|p| p.steps[i] = (degree + 1 + by + 11) % 11 - 1);
        let e = k
            .pressable(area([x - size / 2., y - size / 2., size, size]), format!("orbit-{i}"), format!("Paso {} · {}", i + 1, pitch.map_or("silencio".into(), note)))
            .on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
                tx.instant();
                if matches!(d.phase, Phase::Up) && !d.cancelled && d.x > -8. && d.x < d.w + 8. && d.y > -8. && d.y < d.h + 8. {
                    shift(s, if d.press_mods.shift { -1 } else { 1 })
                }
            })
            .on_secondary_press(move |s: &mut Studio, _, tx| {
                shift(s, -1);
                tx.instant()
            })
            .on_key(move |s: &mut Studio, ev: &KeyEvent, tx: &mut Tx| {
                match ev.key {
                    Key::Up | Key::Right | Key::Enter => shift(s, 1),
                    Key::Down | Key::Left => shift(s, -1),
                    _ => return false,
                }
                tx.instant();
                true
            });
        let e = k.plane(e, Plane::Raised, size / 2.).fill(if now { k.band(0) } else { k.raised }).hover(if now { k.band(0) } else { k.raised.blend(white(1.), 0.08) });
        let ink = if now { Color::srgb(0x17131a) } else { k.ink };
        let e = e
            .child(area([0., 9., size, 20.]).center().child(words(pitch.map_or("—".into(), note), 14., 580., ink)))
            .child(area([0., 29., size, 14.]).center().child(text((i + 1).to_string()).font(TextStyle::new(10., 450.).family(FIGURES)).color(ink.alpha(0.7))));
        r = r.child(if pitch.is_none() && !now { e.opacity(0.7) } else { e })
    }
    r = r.child(dial(s, k, "sound-tempo", "Tempo", [cx - 52., cy - 60., 104., 112.], Range::patch(p.bpm, [48., 180.], 78., |p, v| p.bpm = v).unit(" BPM"), k.band(3)));
    let half = (w - 36.) / 2.;
    r.child(k.button("evolve", if p.evolve { "● Evolución" } else { "○ Bucle" }, [14., h - 50., half, 36.], p.evolve, |s, _| s.change(|p| p.evolve ^= true)))
        .child(dim(k.button("vary", "Variar", [22. + half, h - 50., half, 36.], false, |s, _| vary(s, 0)), p.locked(0)))
}
pub fn vary(s: &mut Studio, group: i64) {
    s.change(|p| {
        let next = (p.seed + 1) % 2147483648;
        p.steps = variation(p, group, next);
        p.seed = next
    })
}
fn plug(s: &mut Studio, i: usize) {
    s.sound.jack = match s.sound.jack {
        None => Some(i),
        Some(c) if c == i => None,
        Some(c) if (c < 4) != (i < 4) => {
            let (from, to) = (c.min(i), c.max(i) - 4);
            s.change(|p| p.routes = route(&p.routes, from, to as i32));
            None
        }
        Some(_) => Some(i),
    }
}
/// The bay: a lead hangs from each source to where its sound goes.
fn leads(s: &Studio, k: Kit, w: f32, h: f32) -> El {
    let routes = &s.p().routes;
    let said = match s.sound.jack {
        None => "Elige una fuente y un destino. Repite para soltar.".into(),
        Some(i) if i < 4 => format!("{} → elige destino", SOURCES[i]),
        Some(i) => format!("Elige fuente → {}", INPUTS[i - 4]),
    };
    let (bw, bh) = (w - 28., h - 58.);
    let place = Rc::new(move |i: usize| [(i as f32 + 0.5) * bw / 8., 48.]);
    let mut bay = area([14., 44., bw, bh]).radius(10.).fill(Color::srgb(0x0e0e11)).box_shadow(sunk(1., 5., 0.7)).box_shadow(shine(1., 0.08, false));
    const SIZE: f32 = 38.;
    for i in 0..8 {
        let source = if i < 4 { Some(i) } else { routes.iter().position(|r| *r == i as i32 - 4) };
        let name = if i < 4 { SOURCES[i] } else { INPUTS[i - 4] }.to_uppercase();
        let to = if i < 4 { usize::try_from(routes[i]).ok().map(|r| INPUTS[r]) } else { source.map(|c| SOURCES[c]) };
        let state = to.map_or("libre".into(), |t| format!("conectado a {t}"));
        let [cx, cy] = place(i);
        let on = s.sound.jack == Some(i);
        let half = bw / 16.;
        let mine = place.clone();
        let e = k
            .pressable(area([cx - half, 6., half * 2., cy + 24.]), format!("jack-{i}"), format!("{name} {state}"))
            .a11y_selected(on)
            .child(area([0., 0., half * 2., 16.]).center().child(text(name).font(TextStyle::new(11.5, 520.).family(FIGURES)).color(if on { k.ink } else { k.muted.blend(k.ink, 0.5) })))
            .child(part("jack", [half - SIZE / 2., cy - 6. - SIZE / 2., SIZE, SIZE]))
            .children(on.then(|| area([half - 23., cy - 29., 46., 46.]).radius(23.).border(2., k.tone)))
            .on_key(move |s: &mut Studio, ev: &KeyEvent, tx: &mut Tx| {
                if ev.key != Key::Enter {
                    return false;
                }
                plug(s, i);
                tx.instant();
                true
            })
            .on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
                tx.instant();
                let up = matches!(d.phase, Phase::Up);
                let at = [cx - half + d.x, 6. + d.y];
                if d.cancelled || d.escaped {
                    s.sound.loose = None
                } else if i < 4 && (s.sound.loose.is_some() || d.dx.hypot(d.dy) > 5.) {
                    s.sound.jack = None;
                    s.sound.loose = Some((i, at));
                    if up {
                        s.sound.loose = None;
                        let near = (4..8).find(|j| {
                            let c = mine(*j);
                            (c[0] - at[0]).abs() < half * 0.8 && (c[1] - at[1]).abs() < 46.
                        });
                        if let Some(j) = near {
                            s.change(|p| {
                                if p.routes[i] != j as i32 - 4 {
                                    p.routes = route(&p.routes, i, j as i32 - 4)
                                }
                            })
                        }
                    }
                } else if up {
                    plug(s, i)
                }
            });
        bay = bay.child(e)
    }
    let mut pen = Shape::new();
    for i in 0..4 {
        let loose = s.sound.loose.filter(|l| l.0 == i).map(|l| l.1);
        let Some(b) = loose.or_else(|| usize::try_from(routes[i]).ok().map(|r| place(4 + r))) else { continue };
        let a = place(i);
        let far = (b[0] - a[0]).hypot(b[1] - a[1]);
        // Longer leads hang lower.
        let sag = (bh - a[1] - 16.) / 0.75 * (0.62 + 0.38 * far / bw) - 5. * i as f32;
        let line: Vec<[f32; 2]> = (0..=48)
            .map(|n| {
                let t = n as f32 / 48.;
                let u = 1. - t;
                let (c, d) = ([a[0] + (b[0] - a[0]) * 0.12, a[1] + sag], [b[0] - (b[0] - a[0]) * 0.12, b[1] + sag]);
                [0, 1].map(|x| u * u * u * a[x] + 3. * u * u * t * c[x] + 3. * u * t * t * d[x] + t * t * t * b[x])
            })
            .collect();
        let tone = k.band(TONES[i]);
        let moved = |by: f32| line.iter().map(|p| [p[0], p[1] + by]).collect::<Vec<_>>();
        pen = pen
            .stroke(moved(3.), 7., Color::srgb(0).alpha(0.35))
            .stroke(line.clone(), 6.4, tone.blend(Color::srgb(0), 0.45))
            .stroke(line.clone(), 4.6, tone)
            .stroke(moved(-1.2), 1.2, white(0.4));
        for c in [a, b] {
            pen = pen
                .fill(arc(c[0], c[1], 10., 0., 360., 32), tone.blend(Color::srgb(0), 0.35))
                .fill(arc(c[0], c[1], 8.4, 0., 360., 32), tone)
                .fill(arc(c[0], c[1], 3.6, 0., 360., 20), Color::srgb(0x15141a).alpha(0.75))
        }
    }
    bay = bay.child(page(pen, [0., 0., bw, bh]).inert());
    k.rack([0., 0., w, h], "Patch bay").child(aside(k, w, said)).child(bay)
}
fn masks(s: &Studio, k: Kit, w: f32, h: f32, playing: i32) -> El {
    let p = s.p();
    let mut r = k.rack([0., 0., w, h], "Ritmo");
    if p.kit.is_some() {
        let said = "Ritmo controla las ocho voces de batería. Las máscaras de ocho pasos se conservan por separado.";
        return r.child(k.story(said, [16., 50., w - 32., 70.], 13.)).child(k.button("open-drums", "Editar batería", [14., 130., 130., 36.], false, |s, _| s.go(Page::Drums)));
    }
    let one = (w - 28. - 34.) / 8.;
    let face = (one - 8.).min(34.);
    for (j, mask) in p.drums.iter().copied().enumerate() {
        let y = 48. + 49. * j as f32;
        let tone = k.band(TONES[j]);
        r = r.child(figure(["BD", "SD", "HH"][j], [15., y + face / 2. - 8., 30., 16.], 12., tone));
        for i in 0..8 {
            let on = mask & (1 << i) != 0;
            let x = 48. + one * i as f32;
            let lit = playing == i;
            let e = k
                .tap(format!("mask-{j}-{i}"), format!("{} {}", ["Bombo", "Caja", "Hi-hat"][j], i + 1), [x, y, face, face + 9.], move |s, _| s.change(|p| p.drums[j] ^= 1 << i))
                .a11y_selected(on)
                .child(k.step_face(face, on, tone, false))
                .child(area([face / 2. - 4., face + 4., 8., 2.5]).radius(1.2).fill(if lit { white(0.95) } else if on { tone } else { white(0.1) }));
            r = r.child(e)
        }
    }
    r
}
