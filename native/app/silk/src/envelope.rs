//! The envelope: a curve taken by its three points. Attack, decay and sustain,
//! release, each from 0 to 1.
use crate::Silk;
use rune::{Cursor, Drag, El, Key, KeyEvent, LineCap, Phase, Shape, Tx, el};
use std::rc::Rc;

/// What each stage can take of the width, and the plateau between them.
const SHARE: [f32; 4] = [0.22, 0.22, 0.3, 0.26];
const PAD: f32 = 0.05;
/// The points it goes through, from its start to its end, 0 to 1 both ways.
pub fn stages([a, d, s, r]: [f32; 4]) -> [[f32; 2]; 5] {
    let c = |v: f32| v.clamp(0., 1.);
    let up = c(a) * SHARE[0];
    let down = up + c(d) * SHARE[1];
    let off = down + SHARE[2];
    [[0., 0.], [up, 1.], [down, c(s)], [off, c(s)], [off + c(r) * SHARE[3], 0.]]
}
fn across(x: f32) -> f32 {
    PAD + x * (1. - PAD * 2.)
}
fn down(y: f32) -> f32 {
    0.92 - y * 0.82
}
/// The stages with one of the three points taken to a place, 0 to 1 of the page.
fn moved(now: [f32; 4], which: usize, x: f32, y: f32) -> [f32; 4] {
    let (p, t, mut v) = (stages(now), (x - PAD) / (1. - PAD * 2.), now);
    match which {
        0 => v[0] = t / SHARE[0],
        1 => (v[1], v[2]) = ((t - p[1][0]) / SHARE[1], (0.92 - y) / 0.82),
        _ => v[3] = (t - p[3][0]) / SHARE[3],
    }
    v.map(|v| v.clamp(0., 1.))
}
impl Silk {
    /// `names` are its three points'. `act` hears nothing when a hand takes one, and then every value.
    pub fn envelope<S: 'static>(&self, key: &str, label: &str, names: [&str; 3], (w, h): (f32, f32), now: [f32; 4], act: impl Fn(&mut S, Option<[f32; 4]>, &mut Tx) + 'static) -> El {
        let p = stages(now).map(|[x, y]| [across(x) * w, down(y) * h]);
        let foot = down(0.) * h;
        let mut s = Shape::new();
        for q in &p[1..4] {
            s = s.line([q[0], 0.], [q[0], foot], 1., LineCap::Butt, self.hair)
        }
        s = s.line([0., foot], [w, foot], 1., LineCap::Butt, self.edge);
        // under the curve, the light as a screen of dots
        let (mut y, mut odd) = (foot - 4., false);
        while y > 0. {
            let mut x = if odd { 3. } else { 0. };
            while x < w {
                let high = p.windows(2).find(|q| x >= q[0][0] && x < q[1][0]).map(|q| q[0][1] + (q[1][1] - q[0][1]) * (x - q[0][0]) / (q[1][0] - q[0][0]).max(0.01));
                if high.is_some_and(|high| y > high + 3.) {
                    s = s.rect([x, y, 1.5, 1.5], self.tone.alpha(0.55))
                }
                x += 6.
            }
            y -= 5.;
            odd = !odd
        }
        for q in p.windows(2) {
            s = s.line(q[0], q[1], 2.5, LineCap::Round, self.tone)
        }
        let act = Rc::new(act);
        let taken = [p[1], p[2], p[4]];
        let handles = taken.iter().zip(names).enumerate().map(|(i, (q, name))| {
            let act = act.clone();
            let says = [now[0], now[1], now[3]][i] * 100.;
            el().key(format!("{key}-{i}"))
                .absolute(q[0] - 12., q[1] - 12.)
                .size(24., 24.)
                .center()
                .role("slider")
                .label(format!("{name}, {says:.0} %"))
                .focusable(true)
                .focus_ring(2., -3., self.ink)
                .child(el().size(9., 9.).fill(self.ink))
                .on_key(move |s: &mut S, ev: &KeyEvent, tx: &mut Tx| {
                    let by = if ev.mods.shift { 0.01 } else { 0.04 };
                    let (x, y) = match ev.key {
                        Key::Left => (-by, 0.),
                        Key::Right => (by, 0.),
                        Key::Up => (0., by),
                        Key::Down => (0., -by),
                        _ => return false,
                    };
                    let mut v = now;
                    match i {
                        0 => v[0] += x + y,
                        1 => (v[1], v[2]) = (v[1] + x, v[2] + y),
                        _ => v[3] += x + y,
                    }
                    act(s, None, tx);
                    act(s, Some(v.map(|v| v.clamp(0., 1.))), tx);
                    true
                })
        });
        let hand = act.clone();
        el().size(w, h)
            .key(key.to_owned())
            .role("group")
            .label(label.to_owned())
            .fill(self.well)
            .shape(s)
            .cursor(Cursor::Pointer)
            .on_drag(move |s: &mut S, d: &mut Drag, tx: &mut Tx| {
                if matches!(d.phase, Phase::Down) {
                    // the one that is nearest comes to the hand
                    let far = |q: &[f32; 2]| (q[0] - d.x).hypot(q[1] - d.y);
                    let near = (0..3).min_by(|a, b| far(&taken[*a]).total_cmp(&far(&taken[*b])));
                    d.data = near.unwrap_or(0) as f32;
                    hand(s, None, tx)
                }
                hand(s, Some(moved(now, d.data as usize, d.x / w, d.y / h)), tx)
            })
            .children(handles)
            .child(el().absolute(0., 0.).size(w, h).border(2., self.edge).inert())
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_point_taken_to_where_it_is_changes_nothing() {
        let now = [0.3, 0.6, 0.5, 0.8];
        let p = stages(now);
        for (which, q) in [p[1], p[2], p[4]].into_iter().enumerate() {
            let to = moved(now, which, across(q[0]), down(q[1]));
            assert!(to.iter().zip(now).all(|(a, b)| (a - b).abs() < 1e-5), "{to:?}")
        }
        assert_eq!(moved(now, 1, 0., 2.)[1..3], [0., 0.])
    }
}
