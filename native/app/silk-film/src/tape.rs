//! Two reels. What is played is written on the tape as it goes under the head,
//! a track for each part, and is wound with it: the reel on the right is the
//! song so far, the one on the left is still blank.
use crate::{
    film::{Film, KNOCK, PARTS, Part},
    letters::Face,
    parts::{IN, NAMES, Now, dial, face},
    pen::{P, Pen, Trace, W, Way, joined, way},
    sampler::span,
};
use std::f64::consts::{PI, TAU};

const HUB: f64 = 62.;
const FULL: f64 = 146.;
const RIM: f64 = 164.;
const SPEED: f64 = 210.;
const L: P = [262., 258.];
const R: P = [838., 258.];
const ROLL: [P; 2] = [[74., 452.], [1026., 452.]];
const ROUND: f64 = 26.;
const LINE: f64 = ROLL[0][1] + ROUND + 7.;
struct Wound {
    left: f64,
    right: f64,
    turned: [f64; 2],
}
/// How far it is wound, and by how much each reel has turned. It is as thick as what is on it: the area is what is kept.
fn wound(t: f64, long: f64) -> Wound {
    let k = (t / long.max(1e-3)).clamp(0., 1.);
    let area = FULL * FULL - HUB * HUB;
    let (left, right, far) = ((FULL * FULL - k * area).sqrt(), (HUB * HUB + k * area).sqrt(), long * k * SPEED);
    Wound { left, right, turned: [2. * far / (FULL + left), 2. * far / (HUB + right)] }
}
fn out(p: P, at: f64, by: f64) -> P {
    [p[0] + at.cos() * by, p[1] + at.sin() * by]
}
/// The angle at which the line from a reel leaves it to go round its roller.
fn leaves(c: P, r: f64, roll: P, side: f64) -> f64 {
    let (dx, dy) = (roll[0] - c[0], roll[1] - c[1]);
    dy.atan2(dx) + side * ((r - ROUND) / dx.hypot(dy)).acos()
}
/// The tape from reel to reel, `off` px from its middle, and how far along it the head is.
fn path(left: f64, right: f64, off: f64) -> (Way, f64) {
    let bow = |c: P, from: f64, to: f64| (0..9).map(move |i| out(c, from + (to - from) * i as f64 / 8., ROUND + 7. + off));
    let (a, b, down) = (leaves(L, left, ROLL[0], 1.), leaves(R, right, ROLL[1], -1.), PI / 2.);
    let mut all = vec![out(L, a, left + off)];
    all.extend(bow(ROLL[0], a, if a > down { down } else { down - TAU }));
    all.push([550., LINE + off]);
    let before = way(all.clone()).long;
    all.extend(bow(ROLL[1], down, b));
    all.push(out(R, b, right + off));
    (way(all), before)
}
fn reel(p: &mut Pen, [x, y]: P, r: f64, turn: f64, written: impl FnOnce(&mut Pen)) {
    let i = p.inks;
    p.at(x, y, 1., |p| {
        p.round(0., 0., RIM, i.edge, 3., i.well);
        p.round(0., 0., r, i.edge, 2., i.plate);
        let mut k = HUB + 5.;
        while k < r - 2. {
            p.circle(0., 0., k, i.hair, 1.);
            k += 5.
        }
        p.rotate(turn);
        written(p);
        // the flange: a thin ring and three arms, so that what is wound can be seen
        for k in 0..3 {
            p.turned(0., 0., k as f64 * TAU / 3., |p| {
                let mut arm = Trace::default();
                for [x, y] in [[HUB - 4., -17.], [RIM - 9., -11.], [RIM - 9., 11.], [HUB - 4., 17.]] {
                    arm.to(x, y)
                }
                arm.close();
                let arm = arm.done();
                p.shape(&arm, i.cap);
                p.stroke(&arm, i.edge, 2.);
                p.round((HUB + RIM) / 2., 0., 6., i.edge, 1.5, i.well)
            })
        }
        p.circle(0., 0., RIM - 8., i.edge, 2.);
        p.round(0., 0., HUB, i.edge, 2., i.cap);
        p.circle(0., 0., HUB - 9., i.hair, 1.5);
        p.round(0., 0., 21., i.edge, 2., i.plate);
        for k in 0..3 {
            let a = k as f64 * TAU / 3.;
            p.line(a.cos() * 7., a.sin() * 7., a.cos() * 21., a.sin() * 21., i.ink, 6.)
        }
        p.round(0., 0., 7., i.edge, 2., i.well)
    })
}
/// A needle is slow: it says what was heard over the last third of a second.
fn meter(p: &mut Pen, film: &Film, t: f64, side: usize, [x, y, w, h]: [f64; 4]) {
    let (i, z, big) = (p.inks, w / 296., w > 400.);
    let (c, r) = ([x + w / 2., y + h + 34. * z], 158. * z);
    p.box_(x, y, w, h, i.edge, 2., i.well);
    let held = p.save();
    p.clip_rect(x, y, w, h);
    let at = |v: f64| (-42. + 84. * v).to_radians() - PI / 2.;
    let dot = |v: f64, k: f64| out(c, at(v), k);
    let mark = |p: &mut Pen, v: f64, from: f64, to: f64, color, weight| {
        let (a, b) = (dot(v, from), dot(v, to));
        p.line(a[0], a[1], b[0], b[1], color, weight)
    };
    p.bow(c[0], c[1], r, at(0.), at(0.72), i.edge, 2.);
    p.bow(c[0], c[1], r + 2., at(0.72), at(1.), i.tone, 5.);
    for (v, s) in [(0., "−20"), (0.2, "−10"), (0.4, "−5"), (0.57, "−2"), (0.72, "0"), (1., "+3")] {
        mark(p, v, r, r + 9., if v >= 0.72 { i.tone } else { i.edge }, 2.);
        let q = dot(v, r + 19. * z);
        p.word(s, q[0], q[1] + 4., if big { 17. } else { 13. }, W.mid().ink(if v > 0.72 { i.ink } else { i.soft }))
    }
    for k in 0..=20 {
        mark(p, k as f64 / 20., r, r + 5., if k > 14 { i.tone } else { i.edge }, 1.2)
    }
    let (mut v, mut all) = (0., 0.);
    for k in 0..9 {
        let m = (-k as f64 / 3.).exp();
        v += film.side(side, t - k as f64 * 0.045, 0.06) * m;
        all += m
    }
    mark(p, ((v / all - 0.42) / 0.5).clamp(0., 1.02), 20., r + 6., i.ink, 3.);
    p.round(c[0], c[1], 46. * z, i.edge, 2., i.cap);
    p.back(held);
    p.border(x, y, w, h, i.edge, 2.);
    let (foot, size) = (y + h - 14., if big { 24. } else { 17. });
    p.word(["L", "R"][side], x + 14., foot, size, W.face(Face::Loud));
    p.word("VU", x + w - 14., foot, size, W.face(Face::Loud).right())
}
pub fn draw(p: &mut Pen, now: Now) {
    let (Now { film, t, still, tall }, i) = (now, p.inks);
    // the tape is as long as the side that is being played
    let needle = film.needle(t);
    let (long, spent) = (needle.long, needle.at);
    let Wound { left, right, turned } = wound(spent, long);
    face(p, "RT–02", "テープレコーダー", "CUARTO DE CINTA", tall);
    // each note is an arc of the turn it was wound in
    let (body, head) = path(left, right, 0.);
    let late = (body.long - head) / SPEED;
    let from = leaves(R, right, ROLL[1], -1.);
    let turn = |k: usize| if still { 0. } else { turned[k] };
    reel(p, L, left, turn(0), |_| ());
    reel(p, R, right, turn(1), |p| {
        for part in PARTS {
            let mut q = Trace::default();
            for n in film.between(part, t - spent - late, t - late) {
                let w = wound(n.at + late - (t - spent), long);
                let a = from - w.turned[1];
                let b = a - (n.long.min(0.9) * SPEED / w.right).max(0.03);
                let start = out([0., 0.], a, w.right);
                q.go(start[0], start[1]);
                q.arc(0., 0., w.right, a, b)
            }
            p.stroke(&q.done(), p.of(part), 2.)
        }
    });
    p.word("DA", 60., 110., 13., W.ink(i.soft));
    p.word("RECIBE", 1040., 110., 13., W.right().ink(i.soft));
    p.word("BOBINA", 550., 150., 13., W.mid().ink(i.soft));
    p.word(&format!("{:.0}%", (1. - spent / long) * 100.), 550., 192., 38., W.mid().face(Face::Pixel));
    p.word(&film.section(t).to_uppercase(), 550., 222., 14., W.mid().max(200.).ink(i.soft));
    // the tape: blank until the head, and then what was played
    p.stretch(&body, 0., body.long, 18., i.edge);
    p.stretch(&body, 0., body.long, 14., i.well);
    for (k, part) in PARTS.into_iter().enumerate() {
        let (all, head) = path(left, right, (k as f64 - 1.5) * 3.4);
        for n in film.between(part, t - late - 3., t) {
            let a = head + (t - n.at) * SPEED;
            let b = head.max(a - (n.long.min(t - n.at) * SPEED).max(5.));
            if b < all.long {
                p.stretch(&all, b, all.long.min(a), 2.5, p.of(part))
            }
        }
    }
    for [x, y] in ROLL {
        p.round(x, y, ROUND, i.edge, 2.5, i.cap);
        p.circle(x, y, ROUND - 8., i.hair, 1.5);
        let a = if still { 0. } else { spent * SPEED / ROUND };
        p.stroke(&joined([[x, y], out([x, y], a, ROUND - 6.)]), i.edge, 2.);
        p.round(x, y, 5., i.edge, 2., i.well)
    }
    // the head comes down on it as each blow is written
    let y = 432. + if still { 0. } else { film.shaken(Part::Drums, t, KNOCK, None).max(0.) * 2.4 };
    p.cap(476., y, 148., 46., 6., 6., i.cap, i.edge, 2.);
    p.word("GRABAR", 562., y + 28., 15., W.mid());
    p.fill(492., y + 16., 11., 11., if t < film.end && t > film.first { i.tone } else { i.edge });
    p.line(550., LINE + 12., 550., IN, i.edge, 2.);
    p.line(48., IN + 14., 1052., IN + 14., i.edge, 2.);
    if tall {
        meter(p, film, t, 0, [48., 564., 492., 296.]);
        meter(p, film, t, 1, [560., 564., 492., 296.]);
        p.line(48., 882., 1052., 882., i.edge, 2.);
        // the last four seconds of tape, laid flat
        let (x, w, h, long) = (142., 606., 48., 4.);
        let head = x + w;
        p.word("LO GRABADO", 48., 912., 14., W.ink(i.soft));
        for (k, part) in PARTS.into_iter().enumerate() {
            let (y, list) = (930. + k as f64 * 58., film.between(part, t - long - 3., t));
            let (low, high) = span(list);
            p.word(NAMES[k], 48., y + 29., 13., W.max(84.));
            p.box_(x, y, w, h, i.edge, 2., i.well);
            for n in list {
                let a = (x + 2.).max(head - (t - n.at) / long * w);
                let b = (head - 2.).min(head - (t - n.at - n.long).max(0.) / long * w);
                let row = if high > low { (high - n.pitch as f64) / (high - low) } else { 0.5 };
                if b > a {
                    p.fill(a, y + 8. + row * (h - 22.), (b - a - 2.).max(if part == Part::Drums { 6. } else { 3. }), 6., p.of(part))
                }
            }
        }
        p.line(head, 922., head, 1160., i.tone, 3.);
        p.line(772., 896., 772., 1166., i.edge, 2.);
        for k in 0..4 {
            dial(p, now, k, 848. + (k % 2) as f64 * 136., 962. + (k / 2) as f64 * 134., 92., (66., 13., None))
        }
        return;
    }
    meter(p, film, t, 0, [48., 560., 296., 188.]);
    meter(p, film, t, 1, [360., 560., 296., 188.]);
    for k in 0..2 {
        dial(p, now, k, 752. + k as f64 * 118., 632., 92., (70., 13., None))
    }
    for (k, part) in PARTS.into_iter().enumerate() {
        let y = 580. + k as f64 * 45.;
        p.fill(946., y, 12., 12., p.of(part));
        p.word(NAMES[k], 966., y + 11., 13., W);
        p.box_(946., y + 18., 106., 8., i.edge, 1.5, i.well);
        p.fill(947., y + 19., 104. * film.level(part, t), 6., i.live)
    }
}
pub fn route() -> Vec<P> {
    vec![[0., IN], [550., IN], [550., LINE + 8.]]
}

#[cfg(test)]
#[test]
fn what_one_reel_gives_the_other_takes() {
    let all = |t| {
        let w = wound(t, 40.);
        w.left.powi(2) + w.right.powi(2)
    };
    for t in [0., 13., 40.] {
        assert!((all(t) - all(0.)).abs() < 1e-6)
    }
    assert_eq!(wound(40., 40.).right, wound(0., 40.).left)
}
