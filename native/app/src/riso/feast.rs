// SPDX-License-Identifier: GPL-3.0-only
//! What the picture wears in December: snow, lights and a poinsettia on the
//! record. All of it follows the music, so a film is always the same film.
use super::*;

/// The same number for the same thing, from 0 to 1.
fn chance(i: usize, salt: u32) -> f32 {
    let mut h = (i as u32).wrapping_mul(0x9e37_79b9) ^ salt.wrapping_mul(0x85eb_ca6b);
    h ^= h >> 15;
    h = h.wrapping_mul(0x2c1b_3c6d);
    h ^= h >> 12;
    h = h.wrapping_mul(0x297a_2d39);
    h ^= h >> 15;
    h as f32 / u32::MAX as f32
}
#[derive(Clone, Copy)]
enum Toy {
    Ball,
    Star,
    Bell,
}
use Toy::*;
/// Where each one hangs: along, from, down to and how big.
type Hung = (f32, f32, f32, f32, Toy);
#[rustfmt::skip]
const WIDE: &[Hung] = &[(678., 162., 276., 31., Ball)];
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

fn crystal(g: &mut Pen, x: f32, y: f32, r: f32, turn: f32, c: Color) {
    let wide = (r * 0.13).max(1.3);
    for i in 0..6 {
        let a = turn + i as f32 * TAU / 6.;
        let at = |a: f32, by: f32| [by * a.cos(), by * a.sin()];
        if i < 3 {
            let tip = at(a, r);
            g.line(x - tip[0], y - tip[1], x + tip[0], y + tip[1], wide, c)
        }
        if r < 6. {
            continue;
        }
        let root = at(a, r * 0.52);
        for side in [-1., 1.] {
            let twig = at(a + side * TAU / 6., r * 0.34);
            g.line(x + root[0], y + root[1], x + root[0] + twig[0], y + root[1] + twig[1], wide, c)
        }
    }
}
pub fn star(g: &mut Pen, x: f32, y: f32, r: f32, fill: Color, ink: Color, width: f32) {
    let line: Vec<_> = (0..10)
        .map(|i| {
            let (a, r) = (i as f32 * PI / 5. - PI / 2., if i % 2 == 0 { r } else { r * 0.46 });
            [x + r * a.cos(), y + r * a.sin()]
        })
        .collect();
    g.fill(line.clone(), fill);
    g.stroke(&line, true, width, ink)
}
impl Room<'_> {
    fn snow(&self) -> Color {
        if self.dark { self.c.ink } else { Color::WHITE }
    }
    /// Snow over a rectangle. It falls with the pulse, a fast piece is a storm.
    fn fall(&self, g: &mut Pen, [x, y, w, h]: [f32; 4], n: usize, salt: u32, size: f32, c: Color, out: &[[f32; 4]], words: &[[f32; 4]]) {
        let room = size * 2.;
        for i in 0..n {
            let k = |s: u32| chance(i, salt + s);
            let near = k(1);
            let fallen = k(2) as f64 * h as f64 + self.s.position * (2.2 + 5.2 * near as f64) * (size as f64 / 12.).max(0.35);
            let down = fallen.rem_euclid((h + 2. * room) as f64) as f32 - room;
            let sway = ((self.s.position / (22. + 30. * k(3) as f64)).fract() as f32 * TAU + k(4) * TAU).sin();
            let (px, py) = (x + k(5) * w + sway * size * 1.4, y + down);
            let r = size * (0.45 + 0.75 * near);
            let within = |[a, b, w, h]: [f32; 4]| px - r > a && px + r < a + w && py - r > b && py + r < b + h;
            // The display cuts what leaves it. Behind a machine there is nothing to see.
            if if out.is_empty() { !within([x, y, w, h]) } else { out.iter().any(|m| within(*m)) } {
                continue;
            }
            // Nothing falls on what has to be read.
            if words.iter().any(|[a, b, w, h]| px + r > *a && px - r < a + w && py + r > *b && py - r < b + h) {
                continue;
            }
            if i % 3 == 0 {
                crystal(g, px, py, r, k(6) * TAU + sway * 0.4, c)
            } else {
                g.dot(px, py, r * 0.3, Some(c.alpha(0.55 + 0.45 * near)), None)
            }
        }
    }
    /// Behind everything.
    pub fn sky(&self, g: &mut Pen) {
        let c = if self.dark { self.c.ink.alpha(0.8) } else { self.c.blue };
        let on = |[x, y, k]: [f32; 3], w: f32, h: f32| [x, y, w * k, h * k];
        let out = [on(self.l.deck, 536., 480.), on(self.l.meter, 536., 250.), on(self.l.synth, 1100., 780.)];
        let (x, y, w) = (self.l.left, self.l.rail, self.l.w - self.l.left);
        let title = wide(self.s.book.title.trim(), 77f32.min(self.l.w / 17.), DELA).min(w - x - 365.);
        let words = [[x, y - 118., title + 12., 100.], [w - 345., y - 118., 350., 84.], [x, y - 12., 82., 24.], [w - 82., y - 12., 82., 24.], [x, self.l.foot - 32., w - x, 40.]];
        self.fall(g, [0., 0., self.l.w, self.l.h], 170, 11, 13., c, &out, &words)
    }
    /// Inside the display.
    pub fn globe(&self, g: &mut Pen, c: Color) {
        self.fall(g, [360., 128., 360., 243.], 34, 47, 6.5, c, &[], &[])
    }
    /// What has settled on a machine, a little more while the piece lasts.
    pub fn drift(&self, g: &mut Pen, w: f32) {
        let much = 0.62 + 0.38 * ((self.s.elapsed / 6.).floor() / 40.).min(1.) as f32;
        let salt = w as u32;
        let mut line = vec![];
        let n = (w / 9.) as usize;
        for i in 0..=n {
            let x = -5. + (w + 10.) * i as f32 / n as f32;
            let edge = (i.min(n - i) as f32 / 4.).min(1.);
            let wave = 0.5 + 0.28 * (x * 0.021 + salt as f32).sin() + 0.22 * (x * 0.053 + 1.3).sin();
            line.push([x, 2. - (3. + 14. * wave * much) * edge.sqrt()])
        }
        for i in 0..=n {
            let x = w + 5. - (w + 10.) * i as f32 / n as f32;
            let drip = ((x * 0.083 + salt as f32).sin() * (x * 0.031).cos()).max(0.);
            line.push([x, 2.5 + 7. * drip])
        }
        g.fill(line.clone(), self.snow());
        g.stroke(&line, true, 2.2, self.c.ink)
    }
    /// The sixteen leaves of the record: red bracts over green ones.
    pub fn poinsettia(&self, g: &mut Pen) {
        let Inks { ink, orange, green, peach, pink, .. } = self.c;
        for under in [true, false] {
            for i in (0..16).filter(|i| (i % 2 == 1) == under) {
                let pitch = (i as f32 * 12. / 16.).round() as i32 % 12;
                let lit = self.voices.iter().any(|v| v.id != 3 && v.n.rem_euclid(12) == pitch);
                let r = if lit { 157. } else { 142. + 9. * chance(i, self.p.seed as u32) };
                let (wide, mid) = if under { (25., 104.) } else { (33., 100.) };
                g.save();
                g.rotate(i as f32 * TAU / 16.);
                let mut leaf: Vec<[f32; 2]> = cubic([0., -52.], [-wide * 0.6, -66.], [-wide, -mid + 8.], [-wide * 0.72, -mid - 14.], 10).collect();
                leaf.extend(cubic([-wide * 0.72, -mid - 14.], [-wide * 0.5, -mid - 30.], [-5., -r + 12.], [0., -r], 8).skip(1));
                let back: Vec<_> = leaf.iter().rev().skip(1).map(|p| [-p[0], p[1]]).collect();
                leaf.extend(back);
                leaf.pop();
                let hue = if lit { peach } else if under { green } else if i % 4 == 0 { orange } else { pink };
                g.fill(leaf.clone(), hue);
                g.stroke(&leaf, true, 1.7, ink);
                g.line(0., -60., 0., -r + 10., 1.5, ink);
                for (y, by) in [(80., 0.5), (98., 0.55), (116., 0.4)] {
                    for side in [-1., 1.] {
                        g.line(0., -y, side * wide * by, -y - 13., 1., ink)
                    }
                }
                g.restore()
            }
        }
    }
    fn bulb(&self, g: &mut Pen, x: f32, y: f32, turn: f32, size: f32, c: Color, lit: bool) {
        g.save();
        g.translate(x, y);
        g.rotate(turn);
        g.scale(size / 10.);
        if lit {
            g.dot(0., 11., 23., Some(c.alpha(0.16)), None);
            g.dot(0., 11., 16., Some(c.alpha(0.3)), None)
        }
        let mut drop: Vec<[f32; 2]> = cubic([-3.5, 3.], [-11., 9.], [-6., 18.], [0., 22.], 9).collect();
        let back: Vec<_> = drop.iter().rev().skip(1).map(|p| [-p[0], p[1]]).collect();
        drop.extend(back);
        // The colour of a cheap print lands beside its line.
        g.fill(drop.clone(), self.c.paper);
        g.fill(drop.iter().map(|p| [p[0] + 1.6, p[1] + 1.2]).collect(), if lit { c } else { c.alpha(0.55) });
        g.stroke(&drop, true, 1.7, self.c.ink);
        g.quad(-4., -3., 8., 7., self.c.ink);
        g.restore()
    }
    /// Each light has a note of its own, and every fourth one a drum.
    fn lit(&self, i: usize) -> bool {
        let turn = self.s.tick.max(0) as usize / 4;
        let heard = if i % 4 == 3 {
            self.voices.iter().any(|v| v.id == 3 && v.n as usize % 3 == i / 4 % 3)
        } else {
            self.voices.iter().any(|v| v.id != 3 && v.n.rem_euclid(12) as usize == i * 7 % 12)
        };
        heard || (i + turn) % 3 == 0
    }
    pub fn garland(&self, g: &mut Pen) {
        let Inks { ink, orange, blue, green, peach, .. } = self.c;
        let spans = (self.l.w / 300.).round();
        let wide = self.l.w / spans;
        const EACH: usize = 7;
        for k in 0..spans as usize {
            let x = k as f32 * wide;
            let line: Vec<_> = cubic([x, -3.], [x + wide * 0.3, 18.], [x + wide * 0.7, 18.], [x + wide, -3.], 42).collect();
            g.stroke(&line, false, 2.6, ink);
            for j in 0..EACH {
                let i = k * EACH + j;
                let [px, py] = line[3 + j * 6];
                let sway = 0.12 * ((self.s.position / 32.).fract() as f32 * TAU + i as f32).sin();
                self.bulb(g, px, py, sway, 8.6, [orange, peach, green, blue][i % 4], self.lit(i))
            }
        }
        let hung = if self.l.w > self.l.h { WIDE } else if self.l.w == self.l.h { SQUARE } else { TALL };
        for (i, &(x, from, to, r, toy)) in hung.iter().enumerate() {
            let swing = 0.035 * ((self.s.position / 16.).fract() as f32 * TAU + i as f32 * 1.7).sin();
            g.save();
            g.translate(x, to);
            // It turns around its own hook, not around the nail.
            g.line(0., from - to, 0., -r - 7., 2., ink);
            g.translate(0., -r - 7.);
            g.rotate(if self.still { 0. } else { swing * 2. });
            g.translate(0., r + 7.);
            self.toy(g, toy, r, i);
            g.restore()
        }
    }
    fn toy(&self, g: &mut Pen, toy: Toy, r: f32, i: usize) {
        let Inks { paper, ink, orange, blue, green, peach, .. } = self.c;
        match toy {
            Star => {
                g.line(0., -r - 7., 0., -r + 4., 2., ink);
                star(g, 0., 0., r, peach, ink, 2.4);
                star(g, 0., 0., r * 0.5, paper, ink, 1.6)
            }
            Ball => {
                let c = [orange, green, blue][i % 3];
                self.boxed(g, -r * 0.22, -r - 6., r * 0.44, 9., peach, 2.);
                self.disc(g, 0., 0., r, c, 2.4);
                // A band around it, with its zigzag.
                let edge = |y: f32| (r * r - y * y).sqrt() - 1.2;
                let (a, b) = (-r * 0.28, r * 0.34);
                let mut band: Vec<_> = (0..=8).map(|k| a + (b - a) * k as f32 / 8.).map(|y| [edge(y), y]).collect();
                band.extend((0..=8).rev().map(|k| a + (b - a) * k as f32 / 8.).map(|y| [-edge(y), y]));
                g.fill(band, paper);
                for y in [a, b] {
                    g.line(-edge(y), y, edge(y), y, 2., ink)
                }
                let zig: Vec<_> = (0..=8).map(|k| [edge(0.) * (k as f32 / 4. - 1.) * 0.97, if k % 2 == 0 { b - 4. } else { a + 4. }]).collect();
                g.stroke(&zig, false, 2., ink);
                g.dot(-r * 0.36, -r * 0.6, r * 0.1, Some(paper), None)
            }
            Bell => {
                g.dot(0., r * 0.86, r * 0.2, Some(orange), Some((ink, 2.)));
                let mut line: Vec<[f32; 2]> = cubic([0., -r], [-r * 0.72, -r], [-r * 0.5, r * 0.2], [-r * 0.92, r * 0.62], 14).collect();
                let back: Vec<_> = line.iter().rev().skip(1).map(|p| [-p[0], p[1]]).collect();
                line.extend(back);
                g.fill(line.clone(), peach);
                g.stroke(&line, true, 2.4, ink);
                self.boxed(g, -r, r * 0.56, r * 2., r * 0.24, peach, 2.);
                g.line(-r * 0.55, r * 0.26, r * 0.55, r * 0.26, 2., ink);
                g.dot(0., -r - 3., 4., None, Some((ink, 2.)))
            }
        }
    }
}
