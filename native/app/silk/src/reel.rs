//! A reel behind its window: the choices are printed on it, one is in the
//! middle and its neighbours look in. It is turned by the wheel, by a hand
//! and by the arrows. What is above comes with up.
use crate::{FEEL, Silk, hand};
use rune::{Drag, El, Key, KeyEvent, Phase, Tx, col, el, text};
use std::{cell::Cell, rc::Rc};

const ROW: f32 = 26.;
const TALL: f32 = 56.;
thread_local! { static WHEEL: Cell<f32> = const { Cell::new(0.) }; }
/// A wheel's turns as notches: a mouse gives one a click, a trackpad one every 24 px.
pub(crate) fn notches(dy: f32) -> i32 {
    if dy.abs() >= 80. {
        WHEEL.set(0.);
        return -dy.signum() as i32;
    }
    let left = WHEEL.get();
    let left = if left * dy < 0. { dy } else { left + dy };
    let n = (left / 24.).trunc();
    WHEEL.set(left - n * 24.);
    -n as i32
}
impl Silk {
    /// `options` from the top down.
    pub fn reel<S: 'static>(&self, key: &str, label: &str, options: Rc<Vec<String>>, chosen: usize, width: f32, act: impl Fn(&mut S, usize, &mut Tx) + 'static) -> El {
        let last = options.len().saturating_sub(1);
        let chosen = chosen.min(last);
        let held = hand::held(key);
        let line = if held { self.tone } else { self.edge };
        let act = Rc::new(act);
        let turn = Rc::new(move |s: &mut S, by: i32, tx: &mut Tx| {
            let to = (chosen as i32 + by).clamp(0, last as i32) as usize;
            if to != chosen {
                act(s, to, tx)
            }
        });
        // only what can be seen on the way is printed
        let near = chosen.saturating_sub(5)..(chosen + 6).min(options.len());
        let words = near.map(|i| {
            let on = i == chosen;
            let color = if !on { self.soft } else if held { self.tone } else { self.ink };
            el().key(format!("{key}-word-{i}")).absolute(2., (TALL - ROW) / 2. + (i as f32 - chosen as f32) * ROW).size(width - 4., ROW).center().motion(if self.still { rune::Spring::NONE } else { FEEL.travel }).child(text(options[i].clone()).font(Self::pixel(if on { 18. } else { 14. })).color(color).truncate())
        });
        let band = el().absolute(2., 12.).size(width - 4., TALL - 24.).fill(self.cap).border_sides([1., 0., 1., 0.], line);
        let (keyed, wheeled, dragged, name) = (turn.clone(), turn.clone(), turn, key.to_owned());
        let slot = el()
            .key(key.to_owned())
            .role("spinbutton")
            .label(format!("{label}, {}", options.get(chosen).map_or("", |s| s)))
            .focusable(true)
            .focus_ring(2., 3., self.ink)
            .size(width, TALL)
            .fill(self.well)
            .border(2., line)
            .hover_border(if held { self.tone } else { self.awake })
            .child(el().absolute(0., 2.).size(width, TALL - 4.).clip_y().child(band).children(words))
            .on_wheel(move |s: &mut S, ev, tx| {
                wheeled(s, notches(ev.dy), tx);
                true
            })
            .on_key(move |s: &mut S, ev: &KeyEvent, tx: &mut Tx| {
                let by = match ev.key {
                    Key::Up => -1,
                    Key::Down => 1,
                    Key::PageUp => -10,
                    Key::PageDown => 10,
                    Key::Home => i32::MIN / 2,
                    Key::End => i32::MAX / 2,
                    _ => return false,
                };
                keyed(s, by, tx);
                true
            })
            .on_drag(move |s: &mut S, d: &mut Drag, tx: &mut Tx| {
                match d.phase {
                    Phase::Down => {
                        d.data = chosen as f32;
                        hand::hold(&name);
                        tx.focus(&name, false)
                    }
                    _ if d.cancelled() || d.escaped() => dragged(s, d.data as i32 - chosen as i32, tx),
                    Phase::Up if d.dy.abs() < 3. => dragged(s, ((d.y - TALL / 2.) / ROW).round() as i32, tx),
                    _ => dragged(s, d.data as i32 - (d.dy / ROW).round() as i32 - chosen as i32, tx),
                }
                if matches!(d.phase, Phase::Up) || d.cancelled() || d.escaped() {
                    hand::hold("")
                }
            });
        col().gap(6.).items_center().child(self.legend(label)).child(slot)
    }
}
