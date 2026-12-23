// SPDX-License-Identifier: GPL-3.0-only
//! Values under a hand: a knob, a fader or a rail, by drag, wheel and keys.
use crate::{app::*, kinu, kit::*};
use rune::{Drag, El, Key, KeyEvent, LineCap, Phase, Shape, TextEdit, TextStyle, Tx, text};
use std::rc::Rc;

/// A value, the way it goes and what turning it does.
#[derive(Clone)]
pub struct Range {
    pub value: f32,
    pub min: f32,
    pub max: f32,
    pub step: f32,
    pub rest: f32,
    log: bool,
    both: bool,
    said: Rc<dyn Fn(f32) -> String>,
    set: Rc<dyn Fn(&mut Studio, f32)>,
}
impl Range {
    pub fn new(value: f64, [min, max]: [f32; 2], rest: f32, set: impl Fn(&mut Studio, f64) + 'static) -> Self {
        Self {
            value: value as f32,
            min,
            max,
            step: 1.,
            rest,
            log: false,
            both: false,
            said: Rc::new(|v| format!("{v:.0}")),
            set: Rc::new(move |s, v| set(s, v as f64)),
        }
    }
    /// One that belongs to the garden, and so to Undo.
    pub fn patch(
        value: f64,
        ends: [f32; 2],
        rest: f32,
        set: impl Fn(&mut garden_core::music::Patch, f64) + 'static,
    ) -> Self {
        Self::new(value, ends, rest, move |s, v| s.change(|p| set(p, v)))
    }
    pub fn step(mut self, step: f32) -> Self {
        self.step = step;
        self
    }
    /// A frequency or a time is heard by its ratio, so it turns by ratio too.
    pub fn log(mut self) -> Self {
        self.log = true;
        self
    }
    /// Drawn from its middle: it can go both ways.
    pub fn both(mut self) -> Self {
        self.both = true;
        self
    }
    pub fn unit(self, unit: &'static str) -> Self {
        self.said(move |v| format!("{v:.0}{unit}"))
    }
    pub fn said(mut self, f: impl Fn(f32) -> String + 'static) -> Self {
        self.said = Rc::new(f);
        self
    }
    pub fn is_both(&self) -> bool {
        self.both
    }
    pub fn text(&self) -> String {
        (self.said)(self.value)
    }
    /// Where a value stands on its way, 0 to 1.
    pub fn place(&self, v: f32) -> f32 {
        let (lo, hi) = (self.min, self.max);
        let v = v.clamp(lo, hi);
        let f = if self.log { (v / lo).ln() / (hi / lo).ln() } else { (v - lo) / (hi - lo).max(0.001) };
        f.clamp(0., 1.)
    }
    fn at(&self, f: f32) -> f32 {
        let f = f.clamp(0., 1.);
        if self.log { self.min * (self.max / self.min).powf(f) } else { self.min + (self.max - self.min) * f }
    }
    fn snap(&self, v: f32) -> f32 {
        ((v / self.step).round() * self.step).clamp(self.min, self.max)
    }
    /// One notch: a step, or a hundredth of the way where steps are too fine.
    fn nudge(&self, by: f32) -> f32 {
        let next = self.at(self.place(self.value) + by * 0.01);
        let near = (next - self.value).abs() <= self.step;
        self.snap(if near { self.value + self.step * by } else { next })
    }
    pub fn put(&self, s: &mut Studio, v: f32) {
        (self.set)(s, self.snap(v))
    }
}
/// A value to write by hand.
pub fn typed(s: &mut Studio, title: &str, a: Range, tx: &mut Tx) {
    let digits = if a.step < 0.1 { 2 } else if a.step < 1. { 1 } else { 0 };
    s.field = TextEdit::new(format!("{:.digits$}", a.value));
    s.typing = Some((title.to_owned(), a));
    s.modal = Modal::Value;
    tx.focus("field", false)
}
pub fn accept(s: &mut Studio) -> bool {
    let Some((_, a)) = s.typing.clone() else { return true };
    let clean: String = s.field.text.replace(',', ".").chars().filter(|c| c.is_ascii_digit() || ".-".contains(*c)).collect();
    match clean.parse::<f32>() {
        Ok(v) if v >= a.min && v <= a.max => {
            s.with(|g| {
                g.end();
                g.begin()
            });
            a.put(s, v);
            s.with(|g| g.end());
            true
        }
        _ => {
            s.with(|g| g.say(format!("Escribe un valor entre {} y {}.", a.min, a.max)));
            false
        }
    }
}
/// The room a fader's cap needs over and under its travel.
pub const FADER: f32 = 23.;
/// How a hand moves a value: turning it in place, or along its rail.
#[derive(Copy, Clone, PartialEq)]
pub enum Travel {
    Turn,
    Up,
}
pub fn gestures(s: &Studio, k: Kit, b: El, id: &str, title: &str, a: Range, travel: Travel) -> El {
    let linear = travel != Travel::Turn;
    let key = id.to_owned();
    let name = title.to_owned();
    let _ = s;
    let (turned, wheel) = (a.clone(), a.clone());
    b.key(id.to_owned())
        .role("slider")
        .label(format!("{title} · {}", a.text()))
        .focusable(true)
        .focus_ring(2., -2., k.tone)
        .on_key(move |s: &mut Studio, ev: &KeyEvent, tx: &mut Tx| {
            let jump = if ev.mods.shift { 10. } else { 1. };
            let a = &turned;
            let value = match ev.key {
                Key::Up | Key::Right => a.nudge(jump),
                Key::Down | Key::Left => a.nudge(-jump),
                Key::Home => a.min,
                Key::End => a.max,
                Key::Backspace => a.rest,
                Key::Enter => {
                    typed(s, &name, a.clone(), tx);
                    return true;
                }
                _ => return false,
            };
            s.coast();
            a.put(s, value);
            tx.instant();
            true
        })
        .on_wheel(move |s: &mut Studio, ev, tx| {
            if ev.dy != 0. {
                s.coast();
                wheel.put(s, wheel.nudge(-ev.dy.signum() * if ev.mods.shift { 10. } else { 1. }));
                tx.instant()
            }
            true
        })
        .on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
            tx.instant();
            if matches!(d.phase, Phase::Down) {
                d.data = a.value;
                s.held = key.clone();
                s.with(|g| {
                    g.end();
                    g.begin()
                });
                tx.focus(&key, false);
            }
            let up = matches!(d.phase, Phase::Up);
            if d.cancelled || d.escaped {
                a.put(s, d.data);
            } else if d.clicks >= 2 && up && d.dy.abs() < 3. && d.dx.abs() < 3. {
                a.put(s, a.rest);
            } else if linear || d.dy.abs() + d.dx.abs() > 1. {
                let slow = if d.press_mods.shift { 0.2 } else { 1. };
                let next = if linear {
                    // Taken by its cap it moves with the hand; elsewhere on
                    // the rail, the cap comes to the hand.
                    let (at, from, moved, room, grip) = if travel == Travel::Up {
                        (d.h - d.y, d.h - d.start_y, -d.dy, d.h - 2. * FADER, 21.)
                    } else {
                        (d.x, d.start_x, d.dx, d.w - 16., 10.)
                    };
                    let edge = if travel == Travel::Up { FADER } else { 8. };
                    let was = edge + room * a.place(d.data);
                    let at = if (from - was).abs() <= grip { was + moved * slow } else { at };
                    (at - edge) / room.max(1.)
                } else {
                    let turned = ((d.x - d.start_x) * 0.25 - (d.y - d.start_y)) / 145.;
                    a.place(d.data) + turned * slow
                };
                a.put(s, a.at(next));
            }
            if up || d.cancelled || d.escaped {
                s.held.clear();
                s.with(|g| g.end())
            }
        })
}
/// Kinu's knob: its scale, what is dialled in as an arc, and a machined cap
/// whose mark is the channel's colour. Bright metal is the song's own.
pub fn dial(s: &Studio, k: Kit, id: &str, title: &str, r: Rect, a: Range, signal: rune::Color) -> El {
    dial_in(s, k, id, title, r, a, "cap-satin", signal)
}
pub fn dial_in(
    s: &Studio,
    k: Kit,
    id: &str,
    title: &str,
    r: Rect,
    a: Range,
    cap: &'static str,
    signal: rune::Color,
) -> El {
    let [_, _, w, h] = r;
    let size = (h - 36.).min(w - 4.).clamp(26., 84.);
    let rad = size / 2.;
    let frac = a.place(a.value);
    let angle = 135. + frac * 270.;
    // What can go both ways is drawn from its middle.
    let both = a.both;
    let origin = if both { 270. } else { 135. };
    let held = s.held == id;
    let point = |d: f32, f: f32| {
        [
            rad + rad * f * d.to_radians().cos(),
            rad + rad * f * d.to_radians().sin(),
        ]
    };
    let mut pen = Shape::new();
    let marks = if size < 40. { 10 } else { 30 };
    for i in 0..=marks {
        let theta = 135. + 270. * i as f32 / marks as f32;
        let main = i % 5 == 0;
        pen = pen.line(
            point(theta, if main { 0.9 } else { 0.95 }),
            point(theta, 1.),
            1.,
            LineCap::Butt,
            k.muted.alpha(if main { 1. } else { 0.58 }),
        );
    }
    pen = pen.stroke(arc(rad, rad, rad * 0.82, 135., 405., 60), 2., white(if k.high { 0.4 } else { 0.13 }));
    if (angle - origin).abs() > 0.1 {
        pen = pen.stroke(arc(rad, rad, rad * 0.82, origin, angle, 60), 2., signal)
    }
    let cr = rad * 0.72;
    let mut index = Shape::new();
    let (from, to) = (point(angle, 0.3), point(angle, 0.55));
    index = index
        .line(from, to, (rad * 0.075).max(2.) + 1.5, LineCap::Round, rune::Color::srgb(0).alpha(0.55))
        .line(from, to, (rad * 0.075).max(2.), LineCap::Round, signal);
    let left = (w - size) / 2.;
    let name = text(title.to_owned())
        .font(TextStyle::new(kinu::TEXT_CAPTION, 470.))
        .color(k.muted)
        .truncate();
    let readout = a.text();
    let top = 16.;
    let hit = gestures(s, k, area([0., 0., w, h - 18.]), id, title, a.clone(), Travel::Turn)
        .cursor(rune::Cursor::ResizeNs)
        .child(area([0., 0., w, 15.]).center().child(name))
        .child(page(pen, [left, top, size, size]))
        .child(
            crate::parts::part(cap, [left + rad - cr, top + rad - cr, cr * 2., cr * 2.])
                .radius(cr)
                .box_shadow(crate::parts::drop(if held { 1. } else { 3. }, if held { 2. } else { 6. }, 0.6))
                .scale(if held { 0.975 } else { 1. }),
        )
        .child(page(index, [left, top, size, size]).scale(if held { 0.975 } else { 1. }));
    area(r).child(hit).child(
        k.tap(
            format!("{id}-value"),
            format!("Escribir {title}"),
            [w / 2. - 34f32.min(w / 2.), h - 21., 68f32.min(w), 23.],
            {
                let title = title.to_owned();
                move |s, t| typed(s, &title, a.clone(), t)
            },
        )
        .radius(6.)
        .center()
        .hover(k.screen)
        .child(
            text(readout)
                .font(TextStyle::new(12., 500.).family(FIGURES))
                .color(k.ink)
                .truncate(),
        ),
    )
}
