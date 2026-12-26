//! The knob. The needle is the value; the colour is the second ink and comes
//! after it, or stays where something else has taken what sounds.
use crate::{FEEL, Range, Silk, follow, hand::{self, Gesture, Travel}};
use rune::{Color, El, LineCap, Path, Shape, Tx, canvas, col, el, text};
use std::f32::consts::TAU;

/// The point `r` from the centre, `turn` degrees from the top.
pub(crate) fn at(c: f32, turn: f32, r: f32) -> [f32; 2] {
    let a = (turn - 90.).to_radians();
    [c + r * a.cos(), c + r * a.sin()]
}
fn deg(share: f32) -> f32 {
    -135. + 270. * share
}
/// An arc round `c`, between two turns in degrees from the top.
pub(crate) fn arc(c: f32, r: f32, a: f32, b: f32) -> Path {
    let (lo, hi) = (a.min(b), a.max(b));
    Path::arc([c, c], r, (lo - 90.).to_radians(), (hi - 90.).to_radians())
}
pub(crate) fn ring(c: f32, r: f32) -> Path {
    Path::arc([c, c], r, 0., TAU).close()
}
impl Silk {
    /// A knob `size` across: 36 dense, 48 in a strip, 64 in a panel, 104 for
    /// the one that leads. `live` is what sounds when something else moves it.
    pub fn knob<S: 'static>(&self, key: &str, label: &str, size: f32, r: Range, live: Option<f32>, act: impl Fn(&mut S, Gesture, &mut Tx) + 'static) -> El {
        let held = hand::held(key);
        let dial = hand::on(self.dial(size, r.share(r.value), r.share(r.anchor.unwrap_or(r.min)), live.map(|v| r.share(v)), held).press_group().hover_group(), key, label, &r, Travel::Turn, act)
            .focus_ring(2., 3., self.ink)
            .focus_ring_radius(size / 2. + 3.);
        col().items_center().gap(4.).child(self.legend(label)).child(dial).child(self.figure(&r.text()))
    }
    /// The figure under a control.
    pub fn figure(&self, says: &str) -> El {
        el().h(26.).center().child(text(says.to_owned()).font(Self::pixel(15.)).color(self.ink).truncate())
    }
    /// The dial alone, for a host with gestures of its own, which makes it a
    /// press group. Shares go from 0 to 1.
    pub fn dial(&self, size: f32, share: f32, from: f32, live: Option<f32>, held: bool) -> El {
        let k = *self;
        let big = size > 90.;
        let (c, rest) = (size / 2., if big { 6. } else { 4. });
        let r = c * 0.62;
        let tooth = if big { 6. } else if size > 50. { 3.5 } else { 2. };
        let marks = if size < 50. { 10 } else { 30 };
        let ink = live.unwrap_or(share);
        let line = if held { k.awake } else { k.edge };
        // what does not move: the scale and the way
        let mut scale = Shape::new();
        for i in 0..=marks {
            let (long, turn) = (i % 5 == 0, deg(i as f32 / marks as f32));
            scale = scale.line(at(c, turn, c * if long { 0.91 } else { 0.95 }), at(c, turn, c), 1., LineCap::Butt, k.soft.alpha(if long { 1. } else { 0.55 }));
        }
        scale = scale.stroke_path(&arc(c, c * 0.82, -135., 135.), 3., LineCap::Butt, k.hair);
        let full = || el().absolute(0., 0.).size(size, size);
        let slow = if k.still || live.is_some() { None } else { Some(FEEL.register) };
        let quick = if k.still || held { None } else { Some(FEEL.travel) };
        let travel = follow(full(), ink, slow, move |p, s| if (p - from).abs() < 0.001 { s } else { s.stroke_path(&arc(c, c * 0.82, deg(from), deg(p)), 3., LineCap::Butt, k.tone) });
        // the light stays where it is: only the needle and the teeth turn
        let inner = r - tooth - 2.;
        let mut hatch = Shape::new();
        let mut d = inner * 0.28;
        while d < inner {
            let (half, q) = ((inner * inner - d * d).sqrt(), std::f32::consts::FRAC_1_SQRT_2);
            hatch = hatch.line([c + (d - half) * q, c + (d + half) * q], [c + (d + half) * q, c + (d - half) * q], 1., LineCap::Butt, k.edge.alpha(0.6));
            d += if big { 5. } else { 3.5 };
        }
        let width = if big { 5. } else { 3. };
        let mark = move |s: Shape, p: f32, color: Color| {
            let far = if size > 50. { 0.12 } else { 0. };
            s.line(at(c, deg(p), r - tooth - 2.), at(c, deg(p), r * far), width, LineCap::Butt, color)
        };
        let count = if big { 60 } else if size > 50. { 32 } else { 20 };
        let teeth = follow(full(), share, quick, move |p, mut s| {
            for i in 0..count {
                let turn = deg(p) + 360. / count as f32 * i as f32;
                s = s.line(at(c, turn, r - 1.), at(c, turn, r - tooth), 1., LineCap::Butt, line)
            }
            s
        });
        let second = follow(full(), ink, slow, move |p, s| mark(s, p, k.tone));
        let needle = follow(full(), share, quick, move |p, s| mark(s, p, k.ink));
        let disc = |fill: Color| el().absolute(c - r, c - r).size(r * 2., r * 2.).radius(r).fill(fill).border(2., line).group_border(k.awake);
        // the cap stands `rest` over its foot and goes down under the hand
        let cap = self.sinks(full(), rest - 1.).child(disc(k.cap)).child(teeth).child(canvas(hatch).absolute(0., 0.).size(size, size)).child(second).child(needle);
        el().size(size, size)
            .child(canvas(scale).absolute(0., 0.).size(size, size))
            .child(travel)
            // its side, as tall as it stands
            .child(el().absolute(c - r, c - r).size(r * 2., r * 2. + rest).radius(r).fill(k.side).border(2., line).group_border(k.awake))
            .child(cap)
    }
    /// What goes down `by` when the group it is in is pressed, and comes back.
    pub fn sinks(&self, e: El, by: f32) -> El {
        e.group_press().press_offset(0., by).press_motion(self.go(FEEL.press), self.go(FEEL.release))
    }
}
