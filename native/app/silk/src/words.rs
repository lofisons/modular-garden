//! A song's words with a view of their own: they come up as they are sung, and
//! the word being sung stands on its shadow.
use crate::{Silk, Way};
use rune::{El, Tx, col, el, row, text};
use std::rc::Rc;

#[derive(Clone, Debug, PartialEq)]
pub struct Sung {
    pub at: f32,
    pub text: String,
}
/// The line being sung, if one has begun.
pub fn line_at(lines: &[Sung], now: f32) -> Option<usize> {
    lines.partition_point(|l| l.at <= now).checked_sub(1)
}
/// How many words of a line have begun: each takes as long as it is written.
fn words_at(words: &[&str], share: f32) -> usize {
    let all: usize = words.iter().map(|w| w.chars().count() + 1).sum();
    let (mut n, mut i) = (0, 0);
    while i < words.len() && n as f32 <= share * all as f32 {
        n += words[i].chars().count() + 1;
        i += 1
    }
    if share < 0. { 0 } else { i }
}
/// Where the words are on their way up.
#[derive(Clone, Debug)]
pub struct Verse {
    way: Way,
    line: usize,
}
impl Default for Verse {
    fn default() -> Self {
        Self { way: Way::new(0.), line: 0 }
    }
}
impl Verse {
    pub fn step(&mut self, lines: &[Sung], now: f32, dt: f32, still: bool) -> bool {
        let line = line_at(lines, now).unwrap_or(0);
        if line != self.line {
            self.way.to(line as f32, (30., 0.72));
            self.line = line
        }
        self.way.step(dt, still)
    }
    /// Another song: at its first line.
    pub fn home(&mut self) {
        *self = Self::default()
    }
}
/// A line in rows no longer than `wide` letters, by its words.
fn rows(line: &str, wide: usize) -> Vec<Vec<&str>> {
    let mut out = vec![vec![]];
    let mut n = 0;
    for w in line.split_whitespace() {
        let long = w.chars().count() + 1;
        if n > 0 && n + long > wide + 1 {
            out.push(vec![]);
            n = 0
        }
        n += long;
        out.last_mut().unwrap().push(w)
    }
    out
}
impl Silk {
    /// `seek` is asked for the second of the line that is pressed.
    pub fn sung<S: 'static>(&self, w: f32, h: f32, lines: &[Sung], seconds: f32, now: f32, verse: &Verse, seek: impl Fn(&mut S, f32, &mut Tx) + 'static) -> El {
        let px = (w * 0.09).min(h * 0.13).clamp(18., 62.);
        let wide = ((w / (px * 0.54)) as usize).max(8);
        let tall = px * 1.18;
        let gap = px * 0.42;
        let sung = line_at(lines, now);
        let seek = Rc::new(seek);
        // the middle of each line, down the page
        let mut y = 0.;
        let set: Vec<_> = lines
            .iter()
            .map(|l| {
                let r = rows(&l.text, wide);
                let high = r.len() as f32 * tall;
                let top = y;
                y += high + gap;
                (r, top, high)
            })
            .collect();
        let middle = |i: usize| set.get(i).map_or(0., |s| s.1 + s.2 / 2.);
        let at = verse.way.at.max(0.);
        let up = middle(at as usize) + (middle((at as usize + 1).min(set.len().saturating_sub(1))) - middle(at as usize)) * at.fract();
        let mut e = el().size(w, h).clip_y().role("group").label(crate::said("Letra"));
        for (i, (r, top, high)) in set.iter().enumerate() {
            let y = h / 2. + top - up;
            if y + high < 0. || y > h {
                continue;
            }
            let here = sung == Some(i);
            let l = &lines[i];
            let end = lines.get(i + 1).map_or(seconds, |n| n.at).min(l.at + 6.);
            let all: Vec<&str> = l.text.split_whitespace().collect();
            let said = if here { words_at(&all, (now - l.at) / ((end - l.at) * 0.86).max(0.5)) } else { 0 };
            let mut n = 0;
            let line = col().children(r.iter().map(|words| {
                row().h(tall).items_center().gap(px * 0.24).children(words.iter().map(|word| {
                    n += 1;
                    let color = if here && n <= said { self.ink } else { self.soft.alpha(if here { 1. } else { 0.6 }) };
                    let t = text((*word).to_owned()).font(Self::read(px, 600.).tracking(px * -0.02)).color(color);
                    if here && n == said { t.text_shadow(px * 0.045, px * 0.055, 0., self.tone) } else { t }
                }))
            }));
            let (seek, to) = (seek.clone(), l.at);
            e = e.child(line.key(format!("sung-{i}")).role("button").label(l.text.clone()).absolute(0., y).w(w).on_press(move |s: &mut S, tx: &mut Tx| seek(s, to, tx)))
        }
        e
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn words_are_said_in_their_time() {
        let words = ["uno", "dos", "tres"];
        assert_eq!([-0.1, 0., 0.4, 1.].map(|s| words_at(&words, s)), [0, 1, 2, 3]);
        assert_eq!(rows("una casa azul en la playa", 9), [vec!["una", "casa"], vec!["azul", "en"], vec!["la", "playa"]]);
        let l = [1., 3.].map(|at| Sung { at, text: String::new() });
        assert_eq!([0., 1., 5.].map(|t| line_at(&l, t)), [None, Some(0), Some(1)]);
    }
}
