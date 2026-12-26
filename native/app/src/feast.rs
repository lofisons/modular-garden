// SPDX-License-Identifier: GPL-3.0-only
//! What the picture wears in December: snow, lights and a poinsettia on the
//! record. All of it follows the music, so a film is always the same film.
//! It is `src/feast.ts`.
use crate::session::Session;
use silk_film::{
    Pen, Sheet,
    pen::{Inks, P, Trace, joined},
};
use std::f64::consts::{PI, TAU};

/// What the snow and the lights hear.
pub struct Night {
    still: bool,
    /// In sixteenths, and in seconds.
    position: f64,
    elapsed: f64,
    tick: i64,
    seed: u32,
    voices: Vec<(usize, i32)>,
}
impl Night {
    pub fn of(g: &Session, t: f64, elapsed: f64, now: f64, still: bool) -> Self {
        Self {
            still,
            position: if g.running { g.position() } else { t * 2. },
            elapsed,
            tick: g.tick,
            seed: g.shown().seed as u32,
            voices: g.memory.sounding(now).iter().map(|e| (e.id, e.n)).collect(),
        }
    }
}
/// The same number for the same thing, from 0 to 1.
fn chance(i: usize, salt: u32) -> f64 {
    let mut h = (i as u32).wrapping_mul(0x9e37_79b9) ^ salt.wrapping_mul(0x85eb_ca6b);
    h ^= h >> 15;
    h = h.wrapping_mul(0x2c1b_3c6d);
    h ^= h >> 12;
    h = h.wrapping_mul(0x297a_2d39);
    h ^= h >> 15;
    h as f64 / u32::MAX as f64
}
type Area = [f64; 4];
#[derive(Clone, Copy)]
enum Toy {
    Ball,
    Star,
    Bell,
}
use Toy::*;
/// Where each one hangs: along, from, down to and how big.
type Hung = (f64, f64, f64, f64, Toy);
#[rustfmt::skip]
const LEVEL: &[Hung] = &[(678., 162., 276., 31., Ball)];
#[rustfmt::skip]
const SQUARE: &[Hung] = &[
    (77., 0., 320., 34., Ball), (77., 354., 560., 36., Star), (77., 590., 860., 34., Bell),
    (1363., 0., 250., 36., Star), (1363., 280., 500., 34., Bell), (1363., 534., 800., 34., Ball),
    (599., 146., 244., 25., Ball),
];
#[rustfmt::skip]
const TALL: &[Hung] = &[
    (160., 154., 330., 38., Ball), (160., 368., 610., 40., Star), (160., 644., 900., 38., Bell),
    (920., 154., 390., 38., Bell), (920., 430., 660., 38., Ball), (920., 698., 960., 40., Star),
];
/// Paper and ink, and the five of a palette that Christmas uses.
#[derive(Clone, Copy)]
struct Wool {
    paper: u32,
    ink: u32,
    orange: u32,
    blue: u32,
    pink: u32,
    green: u32,
    peach: u32,
}
fn wool(i: &Inks) -> Wool {
    let [orange, green, peach, blue, pink, ..] = i.channels;
    Wool { paper: i.ground, ink: i.ink, orange, blue, pink, green, peach }
}
fn closed(p: &mut Pen, points: impl Iterator<Item = P>, fill: u32, line: Option<(u32, f64)>) {
    let mut t = Trace::default();
    for [x, y] in points {
        t.to(x, y)
    }
    t.close();
    let shape = t.done();
    p.shape(&shape, fill);
    if let Some((c, w)) = line {
        p.stroke(&shape, c, w)
    }
}
fn crystal(p: &mut Pen, x: f64, y: f64, r: f64, turn: f64, c: u32) {
    let mut t = Trace::default();
    let mut line = |a: P, b: P| {
        t.go(x + a[0], y + a[1]);
        t.to(x + b[0], y + b[1])
    };
    for i in 0..6 {
        let a = turn + i as f64 * TAU / 6.;
        let at = |a: f64, by: f64| [by * a.cos(), by * a.sin()];
        if i < 3 {
            let [u, v] = at(a, r);
            line([-u, -v], [u, v])
        }
        if r < 6. {
            continue;
        }
        let root = at(a, r * 0.52);
        for side in [-1., 1.] {
            let twig = at(a + side * TAU / 6., r * 0.34);
            line(root, [root[0] + twig[0], root[1] + twig[1]])
        }
    }
    p.stroke(&t.done(), c, (r * 0.13).max(1.3))
}
fn star(p: &mut Pen, r: f64, fill: u32, ink: u32, width: f64) {
    let points = (0..10).map(|i| {
        let (a, r) = (i as f64 * PI / 5. - PI / 2., if i % 2 == 0 { r } else { r * 0.46 });
        [r * a.cos(), r * a.sin()]
    });
    closed(p, points, fill, Some((ink, width)))
}
impl Night {
    /// It snows behind the instruments, and the lights hang in front.
    /// `bloom`: how far round the disc is, when it carries the poinsettia.
    pub fn dress(&self, p: &mut Pen, s: &Sheet, bloom: Option<f64>) {
        let (c, dark) = (wool(&p.inks), p.inks.dark);
        self.sky(p, s, if dark { c.ink } else { c.blue }, if dark { 0.8 } else { 1. });
        for (i, ([x, y, k], w)) in [(s.deck, 536.), (s.master, s.size[0]), (s.machine, 1100.)].into_iter().enumerate() {
            p.at(x, y, k, |p| {
                self.drift(p, w, if dark { c.ink } else { 0xffffff }, c.ink);
                if let (0, Some(turn)) = (i, bloom) {
                    p.turned(220., 240., turn, |p| self.poinsettia(p, c))
                }
            })
        }
        self.garland(p, s, c)
    }
    /// Snow falls with the pulse, a fast piece is a storm. Behind a machine
    /// there is nothing to see, and nothing falls on what has to be read.
    fn sky(&self, p: &mut Pen, s: &Sheet, c: u32, most: f32) {
        let at = |[x, y, k]: [f64; 3], w: f64, h: f64| [x, y, w * k, h * k];
        let machines = [at(s.deck, 536., 480.), at(s.master, s.size[0], s.size[1]), at(s.machine, 1100., if s.tall { 1190. } else { 780. })];
        let top = s.head - s.title;
        let words = [[s.m, top, s.w * 0.62, s.title * 1.2], [s.w * 0.7, top, s.w * 0.3, s.title * 1.2], [s.m, s.rail - 14., s.w - s.m * 2., 28.]];
        const SIZE: f64 = 13.;
        let room = SIZE * 2.;
        for i in 0..170 {
            let k = |n: u32| chance(i, 11 + n);
            let near = k(1);
            let fallen = k(2) * s.h + self.position * (2.2 + 5.2 * near) * (SIZE / 12.);
            let y = fallen.rem_euclid(s.h + 2. * room) - room;
            let sway = ((self.position / (22. + 30. * k(3))).fract() * TAU + k(4) * TAU).sin();
            let x = k(5) * s.w + sway * SIZE * 1.4;
            let r = SIZE * (0.45 + 0.75 * near);
            let within = |[a, b, w, h]: &Area| x - r > *a && x + r < a + w && y - r > *b && y + r < b + h;
            let over = |[a, b, w, h]: &Area| x + r > *a && x - r < a + w && y + r > *b && y - r < b + h;
            if machines.iter().any(within) || words.iter().any(over) {
                continue;
            }
            p.alpha = most;
            if i % 3 == 0 {
                crystal(p, x, y, r, k(6) * TAU + sway * 0.4, c)
            } else {
                p.alpha = most * (0.55 + 0.45 * near) as f32;
                p.disc(x, y, r * 0.3, c)
            }
        }
        p.alpha = 1.
    }
    /// What has settled on a machine, a little more while the piece lasts.
    fn drift(&self, p: &mut Pen, w: f64, snow: u32, ink: u32) {
        let much = 0.62 + 0.38 * ((self.elapsed / 6.).floor() / 40.).min(1.);
        let n = (w / 9.) as usize;
        let top = (0..=n).map(|i| {
            let x = -5. + (w + 10.) * i as f64 / n as f64;
            let edge = (i.min(n - i) as f64 / 4.).min(1.);
            let wave = 0.5 + 0.28 * (x * 0.021 + w).sin() + 0.22 * (x * 0.053 + 1.3).sin();
            [x, 2. - (3. + 14. * wave * much) * edge.sqrt()]
        });
        let foot = (0..=n).map(|i| {
            let x = w + 5. - (w + 10.) * i as f64 / n as f64;
            [x, 2.5 + 7. * ((x * 0.083 + w).sin() * (x * 0.031).cos()).max(0.)]
        });
        closed(p, top.chain(foot), snow, Some((ink, 2.2)))
    }
    /// The sixteen leaves of the record: red bracts over green ones.
    fn poinsettia(&self, p: &mut Pen, Wool { ink, orange, pink, green, peach, .. }: Wool) {
        for under in [true, false] {
            for i in (0..16).filter(|i| (i % 2 == 1) == under) {
                let pitch = (i as f64 * 12. / 16.).round() as i32 % 12;
                let lit = self.voices.iter().any(|v| v.0 != 3 && v.1.rem_euclid(12) == pitch);
                let r = if lit { 157. } else { 142. + 9. * chance(i, self.seed) };
                let (wide, mid) = if under { (25., 104.) } else { (33., 100.) };
                let hue = if lit { peach } else if under { green } else if i % 4 == 0 { orange } else { pink };
                p.turned(0., 0., i as f64 * TAU / 16., |p| {
                    let mut leaf = Trace::default();
                    for s in [-1., 1.] {
                        let w = s * wide;
                        leaf.go(0., -52.);
                        leaf.curve([w * 0.6, -66.], [w, -mid + 8.], [w * 0.72, -mid - 14.]);
                        leaf.curve([w * 0.5, -mid - 30.], [s * 5., -r + 12.], [0., -r])
                    }
                    let leaf = leaf.done();
                    p.shape(&leaf, hue);
                    p.stroke(&leaf, ink, 1.7);
                    p.line(0., -60., 0., -r + 10., ink, 1.5);
                    for (y, by) in [(80., 0.5), (98., 0.55), (116., 0.4)] {
                        p.stroke(&joined([[-wide * by, -y - 13.], [0., -y], [wide * by, -y - 13.]]), ink, 1.)
                    }
                })
            }
        }
    }
    /// Each light has a note of its own, and every fourth one a drum.
    fn lit(&self, i: usize) -> bool {
        let heard = if i % 4 == 3 {
            self.voices.iter().any(|v| v.0 == 3 && v.1.rem_euclid(3) as usize == i / 4 % 3)
        } else {
            self.voices.iter().any(|v| v.0 != 3 && v.1.rem_euclid(12) as usize == i * 7 % 12)
        };
        heard || (i + self.tick.max(0) as usize / 4) % 3 == 0
    }
    fn garland(&self, p: &mut Pen, s: &Sheet, c: Wool) {
        const EACH: usize = 7;
        let spans = (s.w / 300.).round();
        let wide = s.w / spans;
        for k in 0..spans as usize {
            let x = k as f64 * wide;
            let cord = [[x, -3.], [x + wide * 0.3, 18.], [x + wide * 0.7, 18.], [x + wide, -3.]];
            let mut t = Trace::default();
            t.to(x, -3.);
            t.curve(cord[1], cord[2], cord[3]);
            p.stroke(&t.done(), c.ink, 2.6);
            for j in 0..EACH {
                let (i, t) = (k * EACH + j, (3 + j * 6) as f64 / 42.);
                let u = 1. - t;
                let [x, y] = [0, 1].map(|d| u * u * u * cord[0][d] + 3. * u * u * t * cord[1][d] + 3. * u * t * t * cord[2][d] + t * t * t * cord[3][d]);
                let sway = if self.still { 0. } else { 0.12 * ((self.position / 32.).fract() * TAU + i as f64).sin() };
                p.turned(x, y, sway, |p| p.at(0., 0., 0.86, |p| bulb(p, c, [c.orange, c.peach, c.green, c.blue][i % 4], self.lit(i))))
            }
        }
        let hung = if s.w > s.h { LEVEL } else if s.w == s.h { SQUARE } else { TALL };
        for (i, &(x, from, to, r, toy)) in hung.iter().enumerate() {
            let swing = if self.still { 0. } else { 0.07 * ((self.position / 16.).fract() * TAU + i as f64 * 1.7).sin() };
            // It turns around its own hook, not around the nail.
            p.line(x, from, x, to - r - 7., c.ink, 2.);
            p.turned(x, to - r - 7., swing, |p| p.at(0., r + 7., 1., |p| ornament(p, c, toy, r, i)))
        }
    }
}
fn bulb(p: &mut Pen, c: Wool, hue: u32, lit: bool) {
    if lit {
        for (r, alpha) in [(23., 0.16), (16., 0.3)] {
            p.alpha = alpha;
            p.disc(0., 11., r, hue)
        }
        p.alpha = 1.
    }
    let mut t = Trace::default();
    t.to(-3.5, 3.);
    t.curve([-11., 9.], [-6., 18.], [0., 22.]);
    t.curve([6., 18.], [11., 9.], [3.5, 3.]);
    t.close();
    let drop = t.done();
    p.shape(&drop, c.paper);
    // The colour of a cheap print lands beside its line.
    p.alpha = if lit { 1. } else { 0.55 };
    p.at(1.6, 1.2, 1., |p| p.shape(&drop, hue));
    p.alpha = 1.;
    p.stroke(&drop, c.ink, 1.7);
    p.fill(-4., -3., 8., 7., c.ink)
}
fn ornament(p: &mut Pen, Wool { paper, ink, orange, blue, green, peach, .. }: Wool, toy: Toy, r: f64, i: usize) {
    match toy {
        Star => {
            p.line(0., -r - 7., 0., -r + 4., ink, 2.);
            star(p, r, peach, ink, 2.4);
            star(p, r * 0.5, paper, ink, 1.6)
        }
        Bell => {
            p.round(0., r * 0.86, r * 0.2, ink, 2., orange);
            let mut t = Trace::default();
            t.to(-r * 0.92, r * 0.62);
            t.curve([-r * 0.5, r * 0.2], [-r * 0.72, -r], [0., -r]);
            t.curve([r * 0.72, -r], [r * 0.5, r * 0.2], [r * 0.92, r * 0.62]);
            t.close();
            let body = t.done();
            p.shape(&body, peach);
            p.stroke(&body, ink, 2.4);
            p.box_(-r, r * 0.56, r * 2., r * 0.24, ink, 2., peach);
            p.line(-r * 0.55, r * 0.26, r * 0.55, r * 0.26, ink, 2.);
            p.circle(0., -r - 3., 4., ink, 2.)
        }
        Ball => {
            p.box_(-r * 0.22, -r - 6., r * 0.44, 9., ink, 2., peach);
            p.round(0., 0., r, ink, 2.4, [orange, green, blue][i % 3]);
            // A band around it, with its zigzag.
            let edge = |y: f64| (r * r - y * y).sqrt() - 1.2;
            let (a, b) = (-r * 0.28, r * 0.34);
            let side = |k: usize| a + (b - a) * k as f64 / 8.;
            let band = (0..=8).map(|k| [edge(side(k)), side(k)]).chain((0..=8).rev().map(|k| [-edge(side(k)), side(k)]));
            closed(p, band, paper, None);
            for y in [a, b] {
                p.line(-edge(y), y, edge(y), y, ink, 2.)
            }
            let zig = (0..=8).map(|k| [edge(0.) * (k as f64 / 4. - 1.) * 0.97, if k % 2 == 0 { b - 4. } else { a + 4. }]);
            p.stroke(&joined(zig), ink, 2.);
            p.disc(-r * 0.36, -r * 0.6, r * 0.1, paper)
        }
    }
}
