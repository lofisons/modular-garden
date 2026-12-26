// SPDX-License-Identifier: GPL-3.0-only
//! Values under a hand: a knob, a fader or a rail, by drag, wheel and keys.
use crate::{app::*, kit::*};
use crate::tongue::{Told, text, tr};
use rune::{Drag, El, Key, KeyEvent, Phase, TextEdit, Tx};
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
    Along,
}
pub fn gestures(s: &Studio, k: Kit, b: El, id: &str, title: &str, a: Range, travel: Travel) -> El {
    let linear = travel != Travel::Turn;
    let key = id.to_owned();
    let name = title.to_owned();
    let _ = s;
    let (turned, wheel) = (a.clone(), a.clone());
    b.key(id.to_owned())
        .role("slider")
        .named(format!("{title} · {}", a.text()))
        .focusable(true)
        .focus_ring(2., 1., k.ink)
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
                        (d.x, d.start_x, d.dx, d.w - 2. * FADER, 21.)
                    };
                    let was = FADER + room * a.place(d.data);
                    let at = if (from - was).abs() <= grip { was + moved * slow } else { at };
                    (at - FADER) / room.max(1.)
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
/// The knob: its scale, how far it went in the channel's colour, and a cap
/// whose needle is the value.
pub fn dial(s: &Studio, k: Kit, id: &str, title: &str, r: Rect, a: Range, signal: rune::Color) -> El {
    let [_, _, w, h] = r;
    let size = (h - 36.).min(w - 4.).clamp(26., 84.);
    let mut ink = k.silk;
    ink.tone = signal;
    let held = s.held == id;
    // What can go both ways is drawn from its middle.
    let from = if a.both { 0.5 } else { 0. };
    let left = (w - size) / 2.;
    let title = &*tr(title);
    let fit = (w / (title.chars().count().max(1) as f32 * 0.67)).clamp(8.5, 10.5);
    let readout = a.text();
    let hit = gestures(s, k, area([0., 0., w, h - 18.]), id, title, a.clone(), Travel::Turn)
        .cursor(rune::Cursor::ResizeNs)
        .press_group()
        .hover_group()
        .child(area([0., 0., w, 15.]).center().child(k.legend(title, fit)))
        .child(ink.dial(size, a.place(a.value), from, None, held).absolute(left, 16.));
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
        .center()
        .hover(k.screen)
        .child(text(readout).font(silk::Silk::pixel(14.)).color(k.ink).truncate()),
    )
}
