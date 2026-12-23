// SPDX-License-Identifier: GPL-3.0-only
//! What more than one page plays on: keys, pads and the flower's screen.
use crate::{app::*, flora::lattice, kit::*, parts::*};
use rune::{Color, Drag, El, Phase, Shape, TextStyle, Tx, text};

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
        .radius(9.)
        .fill(Color::srgb(0x08080a))
        .box_shadow(sunk(1., 4., 0.8))
        .box_shadow(shine(1., 0.09, false))
        .key(keys.key)
        .role("group")
        .label("Teclado");
    let mono = |v: String, size: f32, c: Color| text(v).font(TextStyle::new(size, 480.).family(FIGURES)).color(c).truncate();
    for black in [false, true] {
        for &(n, kx, kw, _) in bed.iter().filter(|p| p.3 == black) {
            let down = (keys.held)(n);
            let tall = if black { (h - 6.) * DEEP } else { h - 6. };
            let sink = if down { if black { 2. } else { 1.5 } } else { 0. };
            let mut e = part(if black { "ebony" } else { "ivory" }, [3. + kx + 0.5, 3. + sink, kw - 1., tall])
                .radius(if black { 4. } else { 5. })
                .box_shadow(if black { drop(if down { 1. } else { 3. }, 5., 0.7) } else { drop(1., 1., 0.4) })
                .key(format!("{}-{n}", keys.key))
                .label((keys.name)(n));
            let ink = if black { Color::srgb(0xcfcad0) } else { Color::srgb(0x302928) };
            if down {
                e = e.child(area([0., 0., kw - 1., tall]).radius(4.).fill(k.band(0).alpha(if black { 0.5 } else { 0.42 })))
            }
            let foot = tall - if black { 24. } else { 26. };
            if kw > 17. {
                e = e.child(area([0., foot, kw - 1., 14.]).center().child(mono((keys.name)(n), if kw > 40. { 11. } else { 9. }, ink)));
                let hint = (keys.hint)(n);
                if !hint.is_empty() {
                    e = e.child(area([0., foot - 17., kw - 1., 13.]).center().child(mono(hint, 9., ink.alpha(0.7))))
                }
            }
            if (keys.marks)(n) {
                e = e.child(area([kw * 0.28, tall - 7., kw * 0.42, 3.]).radius(1.5).fill(k.band(0).alpha(0.9)))
            }
            b = b.child(e)
        }
    }
    b.child(area([3., 2., w - 6., 2.]).fill(Color::srgb(0x7a2b26))).on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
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
/// Kinu's touch pad: a seat, a moulded cap, a slot of light and a glow around
/// the edge while the finger is down.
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
    let warm = k.is_warm();
    let print = Color::srgb(if warm { 0x231810 } else { 0x1c1c23 });
    let strong = light.blend(Color::srgb(0xff5a1e), 0.12);
    let sink = if hit { h * 0.013 } else { 0. };
    let cap = part(if warm { "pad-clay" } else { "pad-mist" }, [0., sink, w, h])
        .child(
            area([w * 0.15, h * 0.15, w * 0.2, 4.])
                .radius(2.)
                .fill(if on || hit { strong } else { Color::srgb(0x1b1a1e).blend(light, 0.4) })
                .box_shadow(shine(1., 0.27, false)),
        )
        .children((on || hit).then(|| {
            area([w * 0.09, h * 0.09, w * 0.82, h * 0.82]).radius(10.).box_shadow(rune::Shadow {
                blur: 13.,
                spread: 4.,
                color: strong.alpha(if hit { 1. } else { 0.62 }),
                inset: true,
                ..Default::default()
            })
        }))
        .child(area([4., 0., w - 8., h]).center().child(words(name.to_owned(), 14., 580., print).truncate()))
        .child(
            area([0., h - h * 0.13 - 13., w * 0.85, 13.]).child(
                row_end(w * 0.85).child(text(small.to_owned()).font(TextStyle::new(10.5, 500.).family(FIGURES)).color(print.alpha(0.85))),
            ),
        );
    k.pressable(area([x, y, w, h]), key, name.to_owned())
        .radius(w * 0.14)
        .a11y_selected(on)
        .child(part("seat", [0., 0., w, h]))
        .child(cap)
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
    pen = s.flora.flower(pen, [w * 0.095, h * 0.02, w * 0.81, h * 0.885], petals, k.ink, k.band(1));
    pen = s.flora.scope(pen, [0., h * 0.89, w, h * 0.1], k.band(0), k.band(1), 1.5);
    k.glass([x, y, w, h]).role("img").label("Flor modulada por el nivel de salida").child(page(pen, [0., 0., w, h]))
}
/// A block of a tape: its name, and lit while it sounds.
pub fn tape(k: Kit, key: String, r: Rect, name: &str, on: bool, now: bool, act: impl Fn(&mut Studio, &mut Tx) + 'static) -> El {
    let face = k.band(1);
    let e = k.tap(key, name.to_owned(), r, act).a11y_selected(on).radius(7.);
    let e = e
        .fill(k.face.blend(face, if now { 0.55 } else { 0.27 }))
        .gradient(white(0.05), white(0.))
        .border(1., if on { k.tone } else { white(0.09) })
        .hover(k.face.blend(face, 0.38));
    e.child(area([8., 0., r[2] - 12., r[3]]).child(label(name, [0., 0., r[2] - 12., r[3]], 12., 520., k.ink)))
}
pub fn dim(e: El, off: bool) -> El {
    if off { e.disabled(true).opacity(0.45) } else { e }
}
/// A few names in one tray, one of them chosen.
pub fn strip(k: Kit, key: &str, [x, y, w, h]: Rect, names: &[&str], on: usize, act: impl Fn(&mut Studio, usize) + Clone + 'static) -> El {
    let one = (w - 6.) / names.len() as f32;
    let mut b = k.plane(area([x, y, w, h]), Plane::Inset, 10.);
    for (i, n) in names.iter().enumerate() {
        let act = act.clone();
        b = b.child(k.segment(format!("{key}-{i}"), *n, [3. + one * i as f32, 3., one, h - 6.], on == i, move |s, _| act(s, i)))
    }
    b
}
/// What a rack says at the right of its name.
pub fn aside(k: Kit, w: f32, said: impl Into<String>) -> El {
    area([w / 2. - 40., 11., w / 2., 18.]).child(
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
            .line([3., seat(a)], [inner - 3., seat(a)], 2.6 * deep + 0.4, rune::LineCap::Butt, Color::srgb(0).alpha(0.62))
            .line([3., seat(a) + 1.7 * deep], [inner - 3., seat(a) + 1.7 * deep], 0.9, rune::LineCap::Butt, Color::srgb(0xffffff).alpha(0.2 * deep))
    }
    let light = k.band(if spring { 0 } else { 1 });
    let mark = Shape::new()
        .line([4., seat(angle)], [inner - 4., seat(angle)], 6., rune::LineCap::Round, Color::srgb(0).alpha(0.7))
        .line([5., seat(angle)], [inner - 5., seat(angle)], 3., rune::LineCap::Round, light);
    let said = if spring { format!("{:+.1} semitonos", value * 2.) } else { format!("{:.0} %", value * 100.) };
    let step = move |s: &mut Studio, by: f64| {
        let low = if spring { -1. } else { 0. };
        s.wheel(which, (s.g.wheels[which] + by).clamp(low, 1.))
    };
    area([x, y, w, h])
        .radius(9.)
        .fill(Color::srgb(0x08080a))
        .box_shadow(sunk(1., 4., 0.8))
        .box_shadow(shine(1., 0.09, false))
        .key(key)
        .role("slider")
        .label(format!("{title} · {said}"))
        .cursor(rune::Cursor::ResizeNs)
        .focusable(true)
        .focus_ring(2., -2., k.tone)
        .child(
            area([6., 6., inner, tall])
                .radius(5.)
                .clip_rounded(5.)
                .fill(Color::srgb(0x3a3a40))
                .child(page(ribs, [0., 0., inner, tall]))
                .child(area([0., 0., inner, mid]).gradient(Color::srgb(0).alpha(0.75), Color::srgb(0).alpha(0.)))
                .child(area([0., mid, inner, tall - mid]).gradient(Color::srgb(0).alpha(0.), Color::srgb(0).alpha(0.75)))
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
