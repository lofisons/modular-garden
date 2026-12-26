// SPDX-License-Identifier: GPL-3.0-only
//! What more than one page plays on: keys, pads and the flower's screen.
use crate::{app::*, flora::lattice, kit::*};
use crate::tongue::{Told, text, tr};
use rune::{Color, Drag, El, Phase, Shape, TextStyle, Tx};

/// Black keys, by pitch class.
pub fn is_black(n: i32) -> bool {
    [1, 3, 6, 8, 10].contains(&n.rem_euclid(12))
}
pub struct Keys<'a> {
    pub key: &'static str,
    pub low: i32,
    pub count: i32,
    /// Drums have no black keys: eight equal ones.
    pub flat: bool,
    pub name: &'a dyn Fn(i32) -> String,
    pub hint: &'a dyn Fn(i32) -> String,
    pub marks: &'a dyn Fn(i32) -> bool,
    pub held: &'a dyn Fn(i32) -> bool,
}
/// Where each key is: x, width and whether it is black.
fn places(w: f32, low: i32, count: i32, flat: bool) -> Vec<(i32, f32, f32, bool)> {
    let whites = (low..low + count).filter(|&n| flat || !is_black(n)).count().max(1) as f32;
    let one = w / whites;
    let (mut x, mut all) = (0., vec![]);
    for n in low..low + count {
        if !flat && is_black(n) {
            let wide = (one * 0.58).min(64.);
            all.push((n, x - wide / 2., wide, true))
        } else {
            all.push((n, x, one, false));
            x += one
        }
    }
    all
}
const DEEP: f32 = 0.6;
/// A bed of keys. The hand slides from one to the next; how low it strikes
/// is how hard.
pub fn piano(
    k: Kit,
    [x, y, w, h]: Rect,
    keys: Keys,
    act: impl Fn(&mut Studio, i32, Option<f64>) + 'static,
) -> El {
    let Keys { low, count, flat, .. } = keys;
    let bed = places(w - 6., low, count, flat);
    let mut b = area([x, y, w, h])
        .fill(k.silk.side)
        .border(2., k.edge)
        .key(keys.key)
        .role("group")
        .named("Teclado");
    // White is the lighter of the two inks, in light and in dark.
    let dark = k.silk.dark;
    let (light, deep) = if dark { (k.ink, k.raised) } else { (k.raised, k.ink) };
    let mono = |v: String, size: f32, c: Color| text(v).font(TextStyle::new(size, 480.).family(FIGURES)).color(c).truncate();
    for black in [false, true] {
        for &(n, kx, kw, _) in bed.iter().filter(|p| p.3 == black) {
            let down = (keys.held)(n);
            let tall = if black { (h - 6.) * DEEP } else { h - 6. };
            let stands = if black { 8. } else { 6. };
            let sink = if down { stands - 2. } else { 0. };
            let top = if down { k.tone } else if black { deep } else { light };
            let ink = if down { k.over(k.tone) } else if black { light } else if dark { k.base } else { deep };
            let side = if black { k.silk.side } else { k.silk.side.blend(k.ink, if dark { 0.45 } else { 0. }) };
            let gap = if black { 0. } else { 1. };
            let mut e = area([3. + kx + gap, 3., kw - gap * 2., tall]).fill(side).key(format!("{}-{n}", keys.key)).named((keys.name)(n));
            if black {
                e = e.border(2., k.edge)
            }
            let high = tall - stands + sink;
            e = e.child(if black { area([2., 0., kw - 4., high]) } else { area([0., 0., kw - 2., high]) }.fill(top));
            let foot = high - if black { 20. } else { 22. };
            if kw > 17. {
                e = e.child(area([0., foot, kw - 1., 14.]).center().child(mono((keys.name)(n), if kw > 40. { 11. } else { 9. }, ink)));
                let hint = (keys.hint)(n);
                if !hint.is_empty() {
                    e = e.child(area([0., foot - 17., kw - 1., 13.]).center().child(mono(hint, 9., ink.alpha(0.7))))
                }
            }
            if (keys.marks)(n) {
                e = e.child(area([kw / 2. - gap - 3., if black { high * 0.2 } else { foot + 14. }, 5., 5.]).radius(2.5).fill(if down { ink } else { k.tone }))
            }
            b = b.child(e)
        }
    }
    b.on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
        tx.instant();
        let (kx, ky) = (d.x - 3., d.y - 3.);
        let tall = d.h - 6.;
        let at = |black: bool| {
            bed.iter().find(|p| p.3 == black && kx >= p.1 && kx < p.1 + p.2).map(|p| p.0)
        };
        let inside = ky >= -12. && ky <= tall + 24.;
        let over = if inside { (ky < tall * DEEP).then(|| at(true)).flatten().or_else(|| at(false)) } else { None };
        let was = (d.data != 0.).then_some(d.data as i32);
        let next = if matches!(d.phase, Phase::Up) || d.cancelled || d.escaped { None } else { over };
        if was != next {
            // The new note goes down before the old one goes up, as a hand does.
            if let Some(n) = next {
                let deep = (ky / if is_black(n) && !flat { tall * DEEP } else { tall }).clamp(0., 1.);
                act(s, n, Some(0.55 + 0.43 * deep as f64))
            }
            if let Some(n) = was {
                act(s, n, None)
            }
            d.data = next.unwrap_or(0) as f32
        }
    })
}
/// A pad: its lamp, its letter and its name. It is printed in its colour while
/// the finger is down.
#[allow(clippy::too_many_arguments)]
pub fn pad(
    k: Kit,
    key: String,
    [x, y, w, h]: Rect,
    name: &str,
    small: &str,
    light: Color,
    on: bool,
    hit: bool,
    act: impl Fn(&mut Studio, &mut Tx, bool) + 'static,
) -> El {
    drum(k, key, [x, y, w, h], name, small, light, on, hit, move |s, tx, v| act(s, tx, v.is_some()))
}
/// The same pad, told how hard it is struck: lower is harder.
#[allow(clippy::too_many_arguments)]
pub fn drum(
    k: Kit,
    key: String,
    [x, y, w, h]: Rect,
    name: &str,
    small: &str,
    light: Color,
    on: bool,
    hit: bool,
    act: impl Fn(&mut Studio, &mut Tx, Option<f64>) + 'static,
) -> El {
    let name = &*tr(name);
    let e = k.pressable(area([x, y, w, h]), key, name.to_owned()).a11y_selected(on);
    let e = if hit { e.fill(light).border(2., k.ink) } else { k.plane(e, Plane::Raised, 0.).hover_border(k.ink) };
    let e = if on && !hit { e.border(2., k.ink) } else { e };
    let ink = if hit { k.over(light) } else { k.ink };
    let faint = if hit { ink } else { k.muted };
    let px = (w * 0.15).min((w - 18.) / (name.chars().count().max(1) as f32 * 0.62)).clamp(9., 15.);
    e.child(area([10., 10., (w * 0.24).min(20.), 5.]).fill(if hit { ink } else if on { light } else { k.screen }).border(1., if hit { ink } else { k.edge }))
        .child(area([w * 0.4, 6., w * 0.6 - 9., 13.]).child(row_end(w * 0.6 - 9.).child(text(small.to_owned()).font(TextStyle::new(10.5, 500.).family(FIGURES)).color(faint).truncate())))
        .child(text(name.to_owned()).font(silk::Silk::mono(px, 600.)).color(ink).truncate().w(w - 16.).absolute(10., h - px * 1.3 - 11.))
        .on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
            tx.instant();
            match d.phase {
                Phase::Down => act(s, tx, Some(0.55 + 0.43 * (d.y / d.h).clamp(0., 1.) as f64)),
                Phase::Up => act(s, tx, None),
                _ if d.cancelled => act(s, tx, None),
                _ => (),
            }
        })
}
fn row_end(w: f32) -> El {
    rune::row().size(w, 13.).justify_end()
}
/// The flower on its glass.
pub fn monitor(s: &Studio, k: Kit, [x, y, w, h]: Rect, petals: f32) -> El {
    let mut pen = lattice(Shape::new(), [0., 0., w, h], k.ink, 20.);
    pen = s.flora.flower(pen, [w * 0.095, h * 0.02, w * 0.81, h * 0.885], petals, k.ink, k.ink);
    pen = s.flora.scope(pen, [0., h * 0.89, w, h * 0.1], k.ink, k.tone, 1.5);
    k.glass([x, y, w, h]).role("img").named("Flor modulada por el nivel de salida").child(page(pen, [0., 0., w, h]))
}
/// A block of a tape: its name, and lit while it sounds.
pub fn tape(k: Kit, key: String, r: Rect, name: &str, on: bool, now: bool, act: impl Fn(&mut Studio, &mut Tx) + 'static) -> El {
    let e = k.tap(key, name.to_owned(), r, act).a11y_selected(on);
    let e = k.plane(e, Plane::Raised, 0.).hover_border(k.ink);
    let e = if on || now { e.border(2., k.ink) } else { e };
    let e = e.children(now.then(|| area([2., r[3] - 6., r[2] - 4., 4.]).fill(k.tone)));
    e.child(area([10., 0., r[2] - 14., r[3]]).child(label(name, [0., 0., r[2] - 14., r[3]], 12., 520., k.ink)))
}
pub fn dim(e: El, off: bool) -> El {
    if off { e.disabled(true).opacity(0.45) } else { e }
}
/// A few names in one tray, one of them chosen.
pub fn strip(k: Kit, key: &str, [x, y, w, h]: Rect, names: &[&str], on: usize, act: impl Fn(&mut Studio, usize) + Clone + 'static) -> El {
    let one = w / names.len() as f32;
    let mut b = k.plane(area([x, y, w, h]), Plane::Inset, 0.);
    for (i, n) in names.iter().enumerate() {
        let act = act.clone();
        b = b.child(k.segment(format!("{key}-{i}"), *n, [one * i as f32, 0., one, h], on == i, move |s, _| act(s, i)))
    }
    b
}
/// What a rack says at the right of its name.
pub fn aside(k: Kit, w: f32, said: impl Into<String>) -> El {
    area([w / 2. - 16., 11., w / 2., 18.]).child(
        rune::row().size(w / 2., 18.).justify_end().child(text(said.into()).font(TextStyle::new(11.5, 450.).family(FIGURES)).color(k.muted).truncate()),
    )
}
/// Two bars that rise with the two sides of the master.
pub fn sides(s: &Studio, k: Kit, [x, y, w, h]: Rect) -> El {
    let one = (w - 3.) / 2.;
    area([x, y, w, h])
        .child(k.meter([0., 0., one, h], place(s.meters[5]), true, "left-side".into()))
        .child(k.meter([one + 3., 0., one, h], place(s.meters[6]), true, "right-side".into()))
}
/// A peak on a scale of 60 dB.
pub fn place(peak: f32) -> f32 {
    ((20. * peak.max(1e-6).log10() + 60.) / 60.).clamp(0., 1.)
}
/// A wheel in its slot, seen from the front: its ribs crowd together towards
/// the edges. The one for pitch goes back to the middle when the hand leaves.
pub fn wheel(k: Kit, key: &'static str, title: &str, [x, y, w, h]: Rect, which: usize, value: f64) -> El {
    let spring = which == 0;
    // From -1 to 1, up the slot.
    let turn = if spring { value } else { value * 2. - 1. } as f32;
    let (inner, tall) = (w - 12., h - 12.);
    let mid = tall / 2.;
    let angle = turn * 0.95;
    let seat = |a: f32| mid - a.sin() * mid;
    let mut ribs = Shape::new();
    for i in -16..=16 {
        let a = i as f32 * 0.19 + angle;
        if a.abs() >= 1.5 {
            continue;
        }
        let deep = a.cos();
        ribs = ribs
            .line([4., seat(a)], [inner - 4., seat(a)], 0.6 + 0.8 * deep, rune::LineCap::Butt, k.edge.alpha(0.35 + 0.65 * deep))
    }
    let light = if value == 0. { k.ink } else { k.tone };
    let mark = Shape::new()
        .line([2., seat(angle)], [inner - 2., seat(angle)], 8., rune::LineCap::Butt, k.raised)
        .line([4., seat(angle)], [inner - 4., seat(angle)], 4., rune::LineCap::Butt, light);
    let said = if spring { format!("{:+.1} semitonos", value * 2.) } else { format!("{:.0} %", value * 100.) };
    let step = move |s: &mut Studio, by: f64| {
        let low = if spring { -1. } else { 0. };
        s.wheel(which, (s.g.wheels[which] + by).clamp(low, 1.))
    };
    area([x, y, w, h])
        .fill(k.screen)
        .border(2., k.edge)
        .hover_border(k.ink)
        .key(key)
        .role("slider")
        .named(format!("{title} · {said}"))
        .cursor(rune::Cursor::ResizeNs)
        .focusable(true)
        .focus_ring(2., 1., k.ink)
        .child(
            area([6., 6., inner, tall])
                .clip_rounded(0.)
                .fill(k.raised)
                .child(page(ribs, [0., 0., inner, tall]))
                .child(page(mark, [0., 0., inner, tall])),
        )
        .on_key(move |s: &mut Studio, ev: &rune::KeyEvent, tx: &mut Tx| {
            match ev.key {
                rune::Key::Up | rune::Key::Right => step(s, 0.05),
                rune::Key::Down | rune::Key::Left => step(s, -0.05),
                rune::Key::Home | rune::Key::Backspace => s.wheel(which, 0.),
                _ => return false,
            }
            tx.instant();
            true
        })
        .on_wheel(move |s: &mut Studio, ev, tx| {
            // The pitch would stay bent: only a hand can let it go.
            if spring {
                return false;
            }
            step(s, -ev.dy.signum() as f64 * 0.05);
            tx.instant();
            true
        })
        .on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
            tx.instant();
            if matches!(d.phase, Phase::Down) {
                d.data = s.g.wheels[which] as f32
            }
            let left = matches!(d.phase, Phase::Up) || d.cancelled || d.escaped;
            if left && spring {
                return s.wheel(which, 0.);
            }
            if d.cancelled || d.escaped {
                return s.wheel(which, d.data as f64);
            }
            if d.clicks >= 2 && left && d.dy.abs() < 3. {
                return s.wheel(which, 0.);
            }
            let moved = -d.dy / (d.h * if spring { 0.42 } else { 0.84 });
            let low = if spring { -1. } else { 0. };
            s.wheel(which, (d.data + moved).clamp(low, 1.) as f64)
        })
}
