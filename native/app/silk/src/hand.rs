//! A hand on a value: drag, wheel and keys, the same for every part that has one.
use rune::{Cursor, Drag, El, Key, KeyEvent, Phase, Tx};
use std::{cell::RefCell, rc::Rc};

thread_local! { static HELD: RefCell<String> = const { RefCell::new(String::new()) }; }
/// Whether a hand has this part now. Only how it is drawn depends on it.
pub fn held(key: &str) -> bool {
    HELD.with_borrow(|h| h == key)
}
pub(crate) fn hold(key: &str) {
    HELD.with_borrow_mut(|h| key.clone_into(h))
}

type Say = Rc<dyn Fn(f32) -> String>;
/// Where a gesture is: one of them is one step of undo.
#[derive(Copy, Clone, PartialEq, Debug)]
pub enum Gesture {
    Begin,
    Change(f32),
    End,
}
/// A value, how far it goes and what it says.
#[derive(Clone)]
pub struct Range {
    pub value: f32,
    pub min: f32,
    pub max: f32,
    pub step: f32,
    /// What two taps go back to.
    pub rest: f32,
    /// Where its travel is drawn from, and where it stops a moment.
    pub anchor: Option<f32>,
    pub log: bool,
    pub say: Say,
}
impl Range {
    pub fn new(value: f32, min: f32, max: f32) -> Self {
        Self { value, min, max, step: 1., rest: min, anchor: None, log: false, say: Rc::new(|v| format!("{v:.0}")) }
    }
    pub fn step(self, step: f32) -> Self {
        Self { step, ..self }
    }
    pub fn rest(self, rest: f32) -> Self {
        Self { rest, ..self }
    }
    /// It goes both ways from here, as a pan does.
    pub fn both(self, anchor: f32) -> Self {
        Self { anchor: Some(anchor), rest: anchor, ..self }
    }
    /// Heard by its ratio, so turned by its ratio: a frequency, a time.
    pub fn log(self) -> Self {
        Self { log: true, ..self }
    }
    pub fn say(self, say: impl Fn(f32) -> String + 'static) -> Self {
        Self { say: Rc::new(say), ..self }
    }
    pub fn text(&self) -> String {
        (self.say)(self.value)
    }
    /// A value as a share of the travel.
    pub fn share(&self, v: f32) -> f32 {
        let v = v.clamp(self.min, self.max);
        let s = if self.log { (v / self.min).ln() / (self.max / self.min).ln() } else { (v - self.min) / (self.max - self.min) };
        if s.is_finite() { s.clamp(0., 1.) } else { 0. }
    }
    /// The value at a share of the travel, on its step.
    pub fn at(&self, share: f32) -> f32 {
        let s = share.clamp(0., 1.);
        self.snap(if self.log { self.min * (self.max / self.min).powf(s) } else { self.min + (self.max - self.min) * s })
    }
    pub fn snap(&self, v: f32) -> f32 {
        let v = if self.step > 0. { self.min + ((v - self.min) / self.step).round() * self.step } else { v };
        v.clamp(self.min, self.max)
    }
    /// The value at a share a hand asks for: near the anchor, it is the anchor.
    pub fn felt(&self, share: f32) -> f32 {
        match self.anchor {
            Some(a) if (share - self.share(a)).abs() <= 0.025 => a,
            _ => self.at(share),
        }
    }
    /// One notch: a step, or a hundredth of the way where steps are finer than that.
    pub fn nudge(&self, by: f32) -> f32 {
        let far = self.at(self.share(self.value) + by * 0.01);
        if (far - self.value).abs() <= self.step * by.abs() { self.snap(self.value + self.step * by) } else { far }
    }
}
/// How a hand moves it.
#[derive(Copy, Clone, PartialEq)]
pub enum Travel {
    /// By how far it goes from where it was taken, up or right.
    Turn,
    /// Along a rail that stands, with this much room for the cap at each end.
    Up(f32),
    /// Along one that lies.
    Across(f32),
}
/// Gives a part its hand. `act` hears the gesture's beginning, every value and its end.
pub fn on<S: 'static>(e: El, key: &str, label: &str, r: &Range, travel: Travel, act: impl Fn(&mut S, Gesture, &mut Tx) + 'static) -> El {
    let act = Rc::new(act);
    let once = {
        let act = act.clone();
        Rc::new(move |s: &mut S, v: f32, tx: &mut Tx| {
            act(s, Gesture::Begin, tx);
            act(s, Gesture::Change(v), tx);
            act(s, Gesture::End, tx)
        })
    };
    let (keyed, wheeled, dragged, name) = (r.clone(), r.clone(), r.clone(), key.to_owned());
    let by_wheel = once.clone();
    e.key(key.to_owned())
        .role("slider")
        .label(format!("{label}, {}", r.text()))
        .focusable(true)
        .cursor(if matches!(travel, Travel::Across(_)) { Cursor::ResizeEw } else { Cursor::ResizeNs })
        .on_key(move |s: &mut S, ev: &KeyEvent, tx: &mut Tx| {
            let (r, far) = (&keyed, if ev.mods.shift { 10. } else { 1. });
            let v = match ev.key {
                Key::Up | Key::Right => r.nudge(far),
                Key::Down | Key::Left => r.nudge(-far),
                Key::Home => r.min,
                Key::End => r.max,
                Key::Backspace | Key::Delete => r.rest,
                _ => return false,
            };
            once(s, v, tx);
            true
        })
        .on_wheel(move |s: &mut S, ev, tx| {
            // turned by the wheel only once it has been touched: a page scrolls past it
            if ev.dy == 0. || !tx.focused().is_some_and(|f| f == name) {
                return false;
            }
            by_wheel(s, wheeled.nudge(ev.dy.signum() * if ev.mods.shift { 0.2 } else { 1. }), tx);
            true
        })
        .on_drag({
            let key = key.to_owned();
            move |s: &mut S, d: &mut Drag, tx: &mut Tx| {
                let r = &dragged;
                let up = matches!(d.phase, Phase::Up);
                if matches!(d.phase, Phase::Down) {
                    d.data = r.share(r.value);
                    hold(&key);
                    tx.focus(&key, false);
                    act(s, Gesture::Begin, tx);
                }
                let off = d.cancelled() || d.escaped();
                let near = d.dx.abs() + d.dy.abs() < 3.;
                let to = if off {
                    Some(r.at(d.data))
                } else if up && d.clicks >= 2 && near {
                    Some(r.rest)
                } else if travel == Travel::Turn && near {
                    None
                } else {
                    let fine = if d.press_mods().shift { 0.2 } else { 1. };
                    let rail = |at: f32, from: f32, moved: f32, room: f32, pad: f32| {
                        let way = (room - 2. * pad).max(1.);
                        // taken by its cap it goes with the hand; elsewhere it comes to the hand
                        if (from - pad - way * d.data).abs() <= pad { d.data + moved * fine / way } else { (at - pad) / way }
                    };
                    Some(r.felt(match travel {
                        Travel::Turn => d.data + (d.dx * 0.25 - d.dy) * fine / 180.,
                        Travel::Up(pad) => rail(d.h - d.y, d.h - d.start_y, -d.dy, d.h, pad),
                        Travel::Across(pad) => rail(d.x, d.start_x, d.dx, d.w, pad),
                    }))
                };
                if let Some(v) = to {
                    act(s, Gesture::Change(v), tx)
                }
                if up || off {
                    hold("");
                    act(s, Gesture::End, tx)
                }
            }
        })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_range_goes_and_comes_back() {
        for r in [Range::new(0., -50., 50.), Range::new(200., 20., 20000.).log().step(0.)] {
            for i in 0..=10 {
                let s = i as f32 / 10.;
                assert!((r.share(r.at(s)) - s).abs() < 0.001)
            }
        }
        let pan = Range::new(0., -50., 50.).both(0.);
        assert_eq!(pan.felt(0.52), 0.);
        assert_eq!(pan.felt(0.6), 10.);
        assert_eq!(Range::new(5., 0., 10.).nudge(1.), 6.);
        assert_eq!(Range::new(500., 0., 1000.).nudge(1.), 510.);
    }
}
