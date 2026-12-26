//! A shelf that is a wheel: the disc is its hub and the titles stand round it.
//! It is thrown, it brakes, and it stops on one. The initials inside turn with it.
use crate::{Disc, Silk, Way, knob::at, reel::notches};
use rune::{Cursor, Drag, El, Key, KeyEvent, Path, Phase, TextPath, Tx, el, row, text};

/// Between one title and the next, and between initials, in degrees.
const STEP: f32 = 12.5;
const LETTER: f32 = 17.;
/// The bare room either side of the chosen one.
const ROOM: f32 = 5.;

/// What a hand wants of it.
#[derive(Copy, Clone, Debug, PartialEq)]
pub enum Turn {
    Held(f32),
    /// Let go, with where its speed would take it.
    Let(f32),
    To(usize),
    /// The one in front, pressed again.
    Open,
}
/// Which is in front, and where the wheel is on its way there.
#[derive(Clone, Debug)]
pub struct Shelf {
    pub chosen: usize,
    way: Way,
    letter: Way,
    /// The first of each initial, in order.
    letters: Vec<(char, usize)>,
    /// Under which letter each one is looked for.
    under: Vec<char>,
}
/// The letter a title is looked for under: with no article and no mark.
pub fn initial(title: &str) -> char {
    let t = title.trim();
    let low = t.to_lowercase();
    let skip = ["el ", "la ", "los ", "las ", "the "].iter().find(|a| low.starts_with(**a)).map_or(0, |a| a.len());
    let c = t.get(skip..).unwrap_or(t).chars().find(|c| c.is_alphanumeric()).unwrap_or('#');
    let c = crate::kana::bare(c).unwrap_or(c);
    if c.is_ascii_digit() { '#' } else { c.to_uppercase().next().unwrap_or(c) }
}
impl Shelf {
    pub fn new<'a>(titles: impl Iterator<Item = &'a str>, chosen: usize) -> Self {
        let mut s = Self { chosen: 0, way: Way::new(0.), letter: Way::new(0.), letters: vec![], under: vec![] };
        s.fill(titles, chosen);
        s
    }
    /// Its discs are others now: it is on `chosen` at once. They come in the
    /// order of their letters, by title or by whatever they are sorted.
    pub fn fill<'a>(&mut self, titles: impl Iterator<Item = &'a str>, chosen: usize) {
        self.letters.clear();
        self.under.clear();
        for (i, t) in titles.enumerate() {
            let c = initial(t);
            if self.letters.iter().all(|l| l.0 != c) {
                self.letters.push((c, i))
            }
            self.under.push(c)
        }
        self.chosen = chosen.min(self.count().saturating_sub(1));
        self.way.hold(self.chosen as f32);
        self.letter.hold(self.letter_of(self.chosen) as f32)
    }
    pub fn count(&self) -> usize {
        self.under.len()
    }
    fn letter_of(&self, i: usize) -> usize {
        self.letters.iter().rposition(|l| l.1 <= i).unwrap_or(0)
    }
    /// Does it. True when the one in front is to be opened.
    pub fn turn(&mut self, t: Turn) -> bool {
        let last = self.count().saturating_sub(1);
        let near = |at: f32| at.round().clamp(0., last as f32) as usize;
        match t {
            Turn::Open => return self.count() > 0,
            Turn::Held(at) => {
                let at = at.clamp(-0.4, last as f32 + 0.4);
                self.way.hold(at);
                self.chosen = near(at)
            }
            Turn::Let(at) => self.chosen = near(at),
            Turn::To(i) => self.chosen = i.min(last),
        }
        if !matches!(t, Turn::Held(_)) {
            let far = (self.way.at - self.chosen as f32).abs() > 6.;
            self.way.to(self.chosen as f32, if far { (14., 1.) } else { (30., 0.72) })
        }
        self.letter.to(self.letter_of(self.chosen) as f32, (30., 0.72));
        false
    }
    pub fn step(&mut self, dt: f32, still: bool) -> bool {
        let a = self.way.step(dt, still);
        self.letter.step(dt, still) || a
    }
}
/// What stands on it.
pub struct Shown<'a> {
    pub label: &'a str,
    /// The one that sounds, which may be another, and how far it has turned.
    pub playing: Option<usize>,
    pub turn: f32,
    /// How loud it is, from 0 to 1: the chosen name's shadow swells with it.
    pub loud: f32,
}
impl Silk {
    /// `name` gives a disc's title and who it is by.
    pub fn shelf<S: 'static>(&self, key: &str, size: [f32; 2], shelf: &Shelf, shown: Shown, name: impl Fn(usize) -> (String, String), act: impl Fn(&mut S, Turn, &mut Tx) + 'static) -> El {
        let [w, h] = size;
        let hub = (h * 0.84).min(w * 0.44);
        let u = hub / 380.;
        let (cx, cy) = (hub / 2. + 2., h / 2.);
        let (title, artist) = name(shelf.chosen);
        let sounds = shown.playing == Some(shelf.chosen);
        let mut e = el().size(w, h).clip_y().child(self.disc(Disc { title: &title, artist: &artist, size: hub, turn: if sounds { shown.turn } else { 0. } }).absolute(cx - hub / 2., cy - hub / 2.));
        // words out along a spoke, as a turned line would be
        let spoke_at = |words: String, style, color, turn: f32, from: f32, drop: f32, off: [f32; 2]| {
            let p = |r: f32| {
                let [x, y] = at(0., turn + 90., r);
                [cx + x + off[0], cy + y + off[1]]
            };
            let (a, b) = (p(from), p(from + 2400.));
            text(words).font(style).color(color).text_path(TextPath::new(Path::new().move_to(a).line_to(b)).baseline_offset(drop)).absolute(0., 0.).size(w, h)
        };
        let spoke = |words, style, color, turn, from, drop| spoke_at(words, style, color, turn, from, drop, [0.; 2]);
        for (i, (c, _)) in shelf.letters.iter().enumerate() {
            let d = i as f32 - shelf.letter.at;
            if d.abs() < 3.4 {
                let color = if d.abs() < 0.5 { self.tone } else { self.soft.alpha((3.4 - d.abs()).min(1.)) };
                e = e.child(spoke(c.to_string(), Self::mono(13., 600.), color, d * LETTER, 215. * u + 8., 4.7))
            }
        }
        let first = (shelf.way.at - 4.).max(0.) as usize;
        for i in first..(shelf.way.at + 5.).max(0.) as usize {
            let d = i as f32 - shelf.way.at;
            if i >= shelf.count() || d.abs() >= 3.7 {
                continue;
            }
            let near = (1. - d.abs()).max(0.);
            let (title, artist) = name(i);
            let title = title.to_uppercase();
            let reach = 262. * u + 8.;
            let sound = shown.playing == Some(i);
            // a long name is set smaller, never cut, while it can be read
            let fits = (w - cx - reach - if sound { 44. } else { 12. }) / (title.chars().count().max(1) as f32 * 0.86);
            let big = (38. * u.max(0.8)).min(fits.max(17.));
            let px = 19. * u.clamp(0.8, 1.) + (big - 19. * u.clamp(0.8, 1.)).max(0.) * near;
            let turn = d * STEP + d.clamp(-1., 1.) * ROOM;
            // a name that would leave by the edge fades before it is cut
            let end = reach + title.chars().count() as f32 * px * 0.86;
            let left = (cy - turn.abs().to_radians().sin() * end - px * 0.4) / 24.;
            let (front, fade) = (d.abs() < 0.5, (3.7 - d.abs()).min(left).clamp(0., 1.));
            if fade == 0. {
                continue;
            }
            let color = if front { self.ink } else { self.soft.alpha(fade) };
            if front {
                // words on a line take no shadow from Rune: it is printed under them
                for off in shadow(px, shown.loud) {
                    e = e.child(spoke_at(title.clone(), Self::display(px), self.tone, turn, reach, px * 0.12, off).a11y_hidden())
                }
            }
            let line = spoke(title.clone(), Self::display(px), color, turn, reach, px * 0.12);
            e = e.child(line).child(spoke(artist, Self::read((px * 0.5).max(11.), 400.), color, turn, reach, px * 0.12 + (px * 0.72).max(15.)));
            if sound && front && near > 0.98 {
                let x = cx + reach + title.chars().count() as f32 * px * 0.86 + 6.;
                e = e.child(self.glyph("sound", 24., self.tone).absolute(x.min(w - 30.), cy - 14.))
            }
        }
        let count = if shelf.count() == 0 { String::new() } else { format!("{} / {}", shelf.chosen + 1, shelf.count()) };
        e = e.child(row().absolute(w - 90., h - 22.).w(88.).justify_end().child(text(count).font(Self::mono(12., 500.)).color(self.soft)));
        let act = std::rc::Rc::new(act);
        let (place, chosen) = (shelf.way.at, shelf.chosen);
        let (keyed, wheeled) = (act.clone(), act.clone());
        let titles: Vec<char> = shelf.under.clone();
        let letters: Vec<usize> = shelf.letters.iter().map(|l| l.1).collect();
        let letter = shelf.letter.at;
        let own = key.to_owned();
        e.key(key.to_owned())
            .role("listbox")
            .label(format!("{}: {title}, {artist}", shown.label))
            .focusable(true)
            .focus_ring(2., -2., self.ink)
            .cursor(Cursor::Grab)
            .on_key(move |s: &mut S, ev: &KeyEvent, tx: &mut Tx| {
                let n = titles.len() as i32;
                let by = match &ev.key {
                    Key::Down | Key::Right => 1,
                    Key::Up | Key::Left => -1,
                    Key::PageDown => 5,
                    Key::PageUp => -5,
                    Key::Home => -n,
                    Key::End => n,
                    Key::Enter => {
                        keyed(s, Turn::Open, tx);
                        return true;
                    }
                    Key::Text(t) if t != " " && !ev.mods.ctrl && !ev.mods.alt && !ev.mods.cmd => {
                        // the same letter again goes on to its next title
                        let c = initial(t);
                        let Some(i) = (1..=titles.len()).map(|k| (chosen + k) % titles.len()).find(|i| titles[*i] == c) else { return false };
                        keyed(s, Turn::To(i), tx);
                        return true;
                    }
                    _ => return false,
                };
                if n > 0 {
                    keyed(s, Turn::To((chosen as i32 + by).clamp(0, n - 1) as usize), tx)
                }
                true
            })
            .on_wheel(move |s: &mut S, ev, tx| {
                let by = notches(if ev.dy.abs() > ev.dx.abs() { ev.dy } else { ev.dx });
                if by != 0 {
                    wheeled(s, Turn::To((chosen as i32 + by).max(0) as usize), tx)
                }
                true
            })
            .on_drag(move |s: &mut S, d: &mut Drag, tx: &mut Tx| {
                let round = |x: f32, y: f32| (y - cy).atan2(x - cx).to_degrees();
                let far = d.dx.hypot(d.dy) >= 5.;
                match d.phase {
                    Phase::Down => {
                        d.data = place;
                        tx.focus(&own, false)
                    }
                    _ if d.cancelled() || d.escaped() => act(s, Turn::Let(d.data), tx),
                    Phase::Up if !far => {
                        let (r, a) = ((d.x - cx).hypot(d.y - cy), round(d.x, d.y));
                        let off = (a.abs() - ROOM).max(0.) * a.signum() / STEP;
                        let to = if r < hub / 2. { None } else if r < 245. * u { letters.get((letter + a / LETTER).round().max(0.) as usize).copied() } else { Some((place + off).round().max(0.) as usize) };
                        match to {
                            Some(i) if i != chosen => act(s, Turn::To(i), tx),
                            _ => act(s, Turn::Open, tx),
                        }
                    }
                    _ if far => {
                        let mut by = round(d.x, d.y) - round(d.start_x, d.start_y);
                        by -= (by / 360.).round() * 360.;
                        let at = d.data - by / STEP;
                        if matches!(d.phase, Phase::Up) {
                            // thrown, it goes on: the speed along the circle, in titles
                            let [vx, vy] = d.velocity();
                            let (x, y) = (d.x - cx, d.y - cy);
                            let speed = ((x * vy - y * vx) / (x * x + y * y).max(900.)).to_degrees() / STEP;
                            act(s, Turn::Let(at - (speed * 0.26).clamp(-9., 9.)), tx)
                        } else {
                            act(s, Turn::Held(at), tx)
                        }
                    }
                    _ => {}
                }
            })
    }
    /// Words on their shadow, which swells with what sounds.
    pub fn shadowed(&self, mut words: El, px: f32, loud: f32) -> El {
        for [x, y] in shadow(px, loud) {
            words = words.text_shadow(x, y, 0., self.tone)
        }
        words
    }
}
/// A shadow is always a little below its words. It swells, and never so much
/// that it shows over the letters: it is a shadow, not an outline.
fn shadow(px: f32, loud: f32) -> Vec<[f32; 2]> {
    let (rest, swell) = (px * 0.08, px * 0.075 * loud.clamp(0., 1.).powf(1.4));
    if swell < 0.3 {
        return vec![[rest, rest]];
    }
    (0..12).map(|i| (i as f32 * 30.).to_radians()).map(|a| [rest + swell * a.cos(), rest + swell * a.sin()]).chain([[rest, rest]]).collect()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn titles_are_under_their_letter() {
        for (t, c) in [("El faro", 'F'), ("Ánimo", 'A'), ("The Wall", 'W'), ("99 noches", '#'), ("宇宙", '宇'), ("Laberinto", 'L')] {
            assert_eq!(initial(t), c, "{t}")
        }
    }
    #[test]
    fn it_is_held_let_go_and_opened() {
        let mut s = Shelf::new(["Agua", "Bruma", "Brisa", "Faro"].into_iter(), 1);
        s.turn(Turn::Held(2.2));
        assert_eq!(s.chosen, 2);
        s.turn(Turn::Let(9.));
        assert_eq!(s.chosen, 3);
        while s.step(0.016, false) {}
        assert_eq!((s.way.at, s.letter.at), (3., 2.));
        assert!(s.turn(Turn::Open));
        s.fill([].into_iter(), 4);
        assert!(!s.turn(Turn::Open) && s.count() == 0);
    }
}
