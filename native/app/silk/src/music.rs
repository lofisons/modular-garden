//! What a player reads: a chord on the neck and on the keys, a tablature, the
//! beats of a bar, a metronome and a tuner. The web's own measures
//! (`../react/Frets.tsx`, `Tab.tsx`, `Metronome.tsx`, `Tuner.tsx`).
use crate::{FEEL, Range, Silk, follow, hand::{self, Gesture, Travel}};
use rune::{Color, El, LineCap, Phase, Shape, Spring, Tx, canvas, col, el, row, text};
use std::rc::Rc;

/// The least and the most of the metronome's rod.
const SLOW: f32 = 40.;
const FAST: f32 = 208.;

const NECK_GAP: f32 = 34.;
const NECK_TALL: f32 = 46.;
const NECK_LEFT: f32 = 34.;
const NECK_TOP: f32 = 34.;
const TAB_ROW: f32 = 27.;
const TAB_HEAD: f32 = 24.;
const TAB_LEAD: f32 = 26.;

/// A chord's shape. `frets` from the lowest string: below 0 it is not played.
pub struct Neck<'a> {
    pub frets: &'a [i32],
    /// The open strings, the lowest first, as MIDI notes.
    pub strings: &'a [i32],
    /// Its fingers there are squares.
    pub root: Option<i32>,
    /// A finger laid over many strings: its fret, and from which to which.
    pub barre: Option<(i32, usize, usize)>,
    /// The fingers' ink, when it is not the text's.
    pub color: Option<Color>,
}
/// What a hand does with a number of a tablature: `h p / \ b r ~`.
pub type Said = (String, Option<char>);
pub struct Tab<'a> {
    /// The strings' names, the lowest first.
    pub names: &'a [String],
    /// What each string plays at each step, the lowest first.
    pub steps: &'a [Vec<Option<Said>>],
    /// Steps in a bar.
    pub bar: usize,
    pub at: Option<(usize, usize)>,
    pub now: Option<usize>,
    pub color: Option<Color>,
}
/// How strong a beat is: 0 is silent, 1 a beat, 2 the first of its group.
pub struct Beats<'a> {
    pub accents: &'a [u8],
    pub parts: usize,
    /// The beat that sounds, and how far into it.
    pub now: Option<(usize, f32)>,
    pub tall: f32,
}
/// What the tuner hears. `cents` is how far it is from `note`.
#[derive(Copy, Clone, Default)]
pub struct Heard<'a> {
    pub note: &'a str,
    pub cents: f32,
    pub hz: &'a str,
    pub says: &'a str,
    pub exact: bool,
    pub on: bool,
    /// Where the strobe is, in turns of its widest row.
    pub drift: f32,
}
fn placed(e: El, x: f32, y: f32) -> El {
    el().absolute(x - 60., y - 20.).size(120., 40.).center().child(e)
}
impl Silk {
    fn on_way(&self) -> Spring {
        if self.still { Spring::NONE } else { FEEL.travel }
    }
    /// A chord on its neck, `width` wide. The fingers go from one shape to the
    /// next. `act` hears the string that was plucked.
    pub fn neck<S: 'static>(&self, key: &str, name: &str, n: Neck, width: f32, act: impl Fn(&mut S, usize, &mut Tx) + 'static) -> El {
        let count = n.strings.len().max(2);
        let across = NECK_LEFT + NECK_GAP * (count - 1) as f32 + 26.;
        let u = width / across;
        let most = n.frets.iter().copied().max().unwrap_or(0);
        let least = n.frets.iter().copied().filter(|f| *f > 0).min().unwrap_or(1);
        let first = if most <= 4 { 1 } else { least };
        let rows = (most - first + 1).max(4);
        let tall = (NECK_TOP + NECK_TALL * rows as f32 + 8.) * u;
        let (x, y) = (move |s: usize| (NECK_LEFT + s as f32 * NECK_GAP) * u, move |f: i32| (NECK_TOP + (f - first) as f32 * NECK_TALL + NECK_TALL / 2.) * u);
        let (top, far) = (NECK_TOP * u, NECK_TOP * u + NECK_TALL * rows as f32 * u);
        let mut s = Shape::new();
        for i in 0..=rows {
            let y = top + i as f32 * NECK_TALL * u;
            s = s.line([x(0), y], [x(count - 1), y], 1., LineCap::Butt, self.edge)
        }
        for i in 0..count {
            let played = n.frets.get(i).is_some_and(|f| *f >= 0);
            let w = (2.6 - 1.6 * i as f32 / (count - 1) as f32) * u.min(1.);
            s = s.line([x(i), top], [x(i), far], w.max(1.), LineCap::Butt, if played { self.ink } else { self.edge })
        }
        if first == 1 {
            s = s.rect([x(0) - 1., top - 4. * u, x(count - 1) - x(0) + 2., 4. * u], self.ink)
        }
        let dot = n.color.unwrap_or(self.ink);
        let mut e = el().size(width, tall).child(canvas(s).absolute(0., 0.).size(width, tall));
        if first > 1 {
            e = e.child(el().absolute(0., y(first) - 10.).size(x(0) - 12. * u, 20.).center().child(text(first.to_string()).font(Self::pixel((17. * u).max(11.))).color(self.soft)))
        }
        if let Some((fret, from, to)) = n.barre {
            let r = 10.5 * u;
            e = e.child(el().key(format!("{key}-barre")).absolute(x(from) - r, y(fret) - r).size(x(to) - x(from) + 2. * r, 2. * r).radius(r).fill(dot).motion(self.on_way()))
        }
        for (i, fret) in n.frets.iter().enumerate().take(count) {
            let root = n.root.is_some_and(|r| n.strings.get(i).is_some_and(|o| (o + fret - r).rem_euclid(12) == 0));
            // the barre is the finger of what is under it
            if !root && n.barre.is_some_and(|b| b.0 == *fret && (b.1..=b.2).contains(&i)) {
                continue;
            }
            let (cx, cy, r, f) = if *fret > 0 { (x(i), y(*fret), 10.5 * u, dot) } else { (x(i), top - 19. * u, 6. * u, self.ground.alpha(0.)) };
            let open = *fret <= 0;
            let line = if root { self.tone } else { self.ink };
            let mut one = el().key(format!("{key}-finger-{i}")).absolute(cx - r, cy - r).size(2. * r, 2. * r).motion(self.on_way());
            if *fret < 0 {
                let m = 5. * u;
                one = one.child(canvas(Shape::new().line([r - m, r - m], [r + m, r + m], 1.6, LineCap::Butt, self.soft).line([r + m, r - m], [r - m, r + m], 1.6, LineCap::Butt, self.soft)).size(2. * r, 2. * r))
            } else {
                one = if root { one.fill(if open { f } else { self.tone }) } else { one.radius(r).fill(f) };
                one = if open { one.border(1.6, line) } else { one.border(2. * u.min(1.), self.ground) }
            }
            e = e.child(one)
        }
        let (last, left, gap) = (std::cell::Cell::new(usize::MAX), x(0), NECK_GAP * u);
        e.key(key.to_owned()).role("img").label(name.to_owned()).on_drag(move |s: &mut S, d: &mut rune::Drag, tx: &mut Tx| {
            // pressed it plucks one; across, it strums
            let on = ((d.x - left) / gap).round().clamp(0., (count - 1) as f32) as usize;
            if matches!(d.phase, Phase::Down) || on != last.get() && !matches!(d.phase, Phase::Up) {
                last.set(on);
                act(s, on, tx)
            }
        })
    }
    /// A chord on a small keyboard of whole octaves: the root is a square.
    pub fn keyboard(&self, name: &str, notes: &[i32], root: Option<i32>, width: f32, color: Option<Color>) -> El {
        let low = notes.iter().copied().min().unwrap_or(60).div_euclid(12) * 12;
        let high = notes.iter().copied().max().unwrap_or(low + 12);
        let octaves = ((high - low) / 12 + 1).max(2);
        let (w, h) = (width / (octaves * 7) as f32, width / 98. * 26. + 24.);
        let line = color.unwrap_or(self.live);
        let mark = |s: Shape, p: i32, x: f32, y: f32| {
            let r = (w * 0.2).min(5.);
            if root.is_some_and(|r| (p - r).rem_euclid(12) == 0) { s.rect([x - r, y - r, 2. * r, 2. * r], self.ground) } else { s.rounded_rect([x - r, y - r, 2. * r, 2. * r], r, self.ground) }
        };
        let mut s = Shape::new();
        for o in 0..octaves {
            for (i, p) in [0, 2, 4, 5, 7, 9, 11].iter().enumerate() {
                let (p, x) = (low + o * 12 + p, (o * 7) as f32 * w + i as f32 * w);
                s = s.rect([x, 0., w, h], self.edge).rect([x + 0.5, 1., w - 1., h - 2.], if notes.contains(&p) { line } else { self.ground });
                if notes.contains(&p) {
                    s = mark(s, p, x + w / 2., h - 9.)
                }
            }
        }
        for o in 0..octaves {
            for (at, p) in [(1., 1), (2., 3), (4., 6), (5., 8), (6., 10)] {
                let (p, x) = (low + o * 12 + p, ((o * 7) as f32 + at) * w);
                let b = w * 0.64;
                s = s.rect([x - b / 2., 0., b, h * 0.6], self.edge).rect([x - b / 2. + 1., 1., b - 2., h * 0.6 - 2.], if notes.contains(&p) { line } else { self.side });
                if notes.contains(&p) {
                    s = mark(s, p, x, h * 0.6 - 8.)
                }
            }
        }
        canvas(s).size(width, h).role("img").label(name.to_owned())
    }
    /// A walk on a neck that lies, the lowest string below: each step is
    /// numbered in the order it is played. `steps` are string, fret, root.
    pub fn walk(&self, name: &str, strings: usize, steps: &[(usize, i32, bool)], width: f32, color: Option<Color>) -> El {
        let least = steps.iter().map(|s| s.1).filter(|f| *f > 0).min().unwrap_or(1);
        let most = steps.iter().map(|s| s.1).max().unwrap_or(4);
        let first = if most <= 5 { 1 } else { least };
        let cols = (most - first + 1).max(4);
        let (left, gap, top) = (30., 20., 8.);
        let one = (width - left - 6.) / cols as f32;
        let tall = top * 2. + gap * (strings.max(2) - 1) as f32 + 18.;
        let y = |s: usize| top + (strings - 1 - s) as f32 * gap;
        let mut s = Shape::new();
        for i in 0..=cols {
            s = s.line([left + i as f32 * one, y(strings - 1)], [left + i as f32 * one, y(0)], if i == 0 && first == 1 { 4. } else { 1. }, LineCap::Butt, if i == 0 && first == 1 { self.ink } else { self.edge })
        }
        for i in 0..strings {
            s = s.line([left, y(i)], [left + cols as f32 * one, y(i)], 2. - i as f32 / strings as f32, LineCap::Butt, self.ink.alpha(0.6))
        }
        let mut e = el().size(width, tall).role("img").label(name.to_owned()).child(canvas(s).absolute(0., 0.).size(width, tall));
        for (i, (string, fret, root)) in steps.iter().enumerate() {
            let x = if *fret == 0 { left - 14. } else { left + ((fret - first) as f32 + 0.5) * one };
            let b = el().absolute(x - 9., y(*string) - 9.).size(18., 18.).center().fill(if *root { self.tone } else { color.unwrap_or(self.ink) });
            let b = if *root { b } else { b.radius(9.) };
            e = e.child(b.child(text((i + 1).to_string()).font(Self::mono(11., 700.)).color(self.ground)))
        }
        for i in 0..cols {
            e = e.child(placed(text((first + i).to_string()).font(Self::mono(10., 500.)).color(self.soft), left + (i as f32 + 0.5) * one, tall - 8.))
        }
        e
    }
    /// A tablature over as many lines as it takes. `act` hears the step and the string.
    pub fn tab<S: 'static>(&self, key: &str, name: &str, t: Tab, width: f32, act: impl Fn(&mut S, usize, usize, &mut Tx) + 'static) -> El {
        let (n, bar) = (t.names.len(), t.bar.max(1));
        let bars = t.steps.len().div_ceil(bar).max(1);
        let fit = (((width - TAB_LEAD) / (bar as f32 * 30.)) as usize).clamp(1, bars);
        // no line with one bar left over
        let each = [fit, fit.saturating_sub(1), fit.saturating_sub(2)].into_iter().find(|k| *k > 1 && bars.is_multiple_of(*k)).unwrap_or(if bars > fit && fit > 2 { 2 } else { fit });
        let one = (width - TAB_LEAD) / (each * bar) as f32;
        let act = Rc::new(act);
        let mut page = col().key(key.to_owned()).role("group").label(name.to_owned()).w(width).gap(12.);
        for line in 0..bars.div_ceil(each) {
            let first = line * each * bar;
            let count = (each * bar).min(t.steps.len().saturating_sub(first));
            let tall = TAB_HEAD + TAB_ROW * n as f32;
            let (x, y) = (move |step: usize| TAB_LEAD + ((step - first) as f32 + 0.5) * one, move |s: usize| TAB_HEAD + ((n - 1 - s) as f32 + 0.5) * TAB_ROW);
            let end = TAB_LEAD + count as f32 * one;
            let mut s = Shape::new();
            if let Some(now) = t.now.filter(|v| (first..first + count).contains(v)) {
                s = s.rect([x(now) - one / 2., y(n - 1) - 8., one, y(0) - y(n - 1) + 16.], self.live.alpha(0.16))
            }
            for i in 0..n {
                s = s.line([TAB_LEAD, y(i)], [end, y(i)], 2. - 1.1 * i as f32 / n as f32, LineCap::Butt, self.ink.alpha(0.42))
            }
            for b in 0..=count.div_ceil(bar) {
                let x = TAB_LEAD + (b * bar).min(count) as f32 * one;
                s = s.line([x, y(n - 1)], [x, y(0)], 1., LineCap::Butt, self.edge)
            }
            let mut marks = Shape::new();
            let mut over = Vec::new();
            for step in first..first + count {
                for (string, said) in t.steps[step].iter().enumerate() {
                    let Some((word, mark)) = said else { continue };
                    let (px, py) = (x(step), y(string));
                    let next = (step + 1..first + count).find(|k| t.steps[*k].get(string).is_some_and(Option::is_some)).map(x);
                    let now = t.now == Some(step);
                    let long = word.chars().count() as f32;
                    over.push(el().absolute(px - 5. - 4. * long, py - 10.).size(10. + 8. * long, 20.).center().fill(self.plate).child(text(word.clone()).font(Self::pixel(16.)).color(if now { self.live } else { t.color.unwrap_or(self.ink) })));
                    marks = self.gesture(marks, *mark, px, py, next, one);
                    if let Some(m) = mark.filter(|m| matches!(m, 'h' | 'p')) {
                        let to = next.unwrap_or(px + one * 0.9);
                        over.push(placed(text(m.to_uppercase().to_string()).font(Self::mono(9., 600.)).color(self.tone), (px + to) / 2., py - 23.))
                    }
                }
            }
            let mut e = el().size(width, tall).child(canvas(s).absolute(0., 0.).size(width, tall)).children(over).child(canvas(marks).absolute(0., 0.).size(width, tall));
            for (i, name) in t.names.iter().enumerate() {
                e = e.child(el().absolute(0., y(i) - 8.).h(16.).child(text(name.clone()).font(Self::mono(12., 500.)).color(self.soft)))
            }
            for b in 0..count.div_ceil(bar) {
                e = e.child(el().absolute(TAB_LEAD + (b * bar) as f32 * one + 3., 0.).child(text((first / bar + b + 1).to_string()).font(Self::mono(11., 500.)).color(self.soft)))
            }
            if let Some((step, string)) = t.at.filter(|a| (first..first + count).contains(&a.0)) {
                let w = one.clamp(20., 28.);
                e = e.child(el().key(format!("{key}-at")).absolute(x(step) - w / 2., y(string) - 12.5).size(w, 25.).border(2., self.tone).motion(self.on_way()))
            }
            let act = act.clone();
            page = page.child(e.key(format!("{key}-line-{line}")).on_drag(move |s: &mut S, d: &mut rune::Drag, tx: &mut Tx| {
                // a touch that goes on is a page being scrolled
                if matches!(d.phase, Phase::Up) && d.dx.abs() + d.dy.abs() < 8. && !d.cancelled() && count > 0 {
                    let step = (((d.x - TAB_LEAD) / one).floor().max(0.) as usize).min(count - 1);
                    let row = (((d.y - TAB_HEAD) / TAB_ROW).floor().max(0.) as usize).min(n - 1);
                    act(s, first + step, n - 1 - row, tx)
                }
            }))
        }
        page
    }
    /// What is done with a note, drawn as it is done.
    fn gesture(&self, s: Shape, mark: Option<char>, x: f32, y: f32, next: Option<f32>, one: f32) -> Shape {
        let end = next.unwrap_or(x + one * 0.9);
        let (w, c) = (1.5, self.tone);
        match mark {
            Some('h' | 'p') => s.stroke_svg(&format!("M{} {}Q{} {} {} {}", x + 5., y - 11., (x + end) / 2., y - 21., end - 5., y - 11.), w, LineCap::Butt, c),
            Some(m @ ('/' | '\\')) => {
                let d = if m == '/' { 5. } else { -5. };
                s.line([x + 11., y + d], [(end - 11.).max(x + 16.), y - d], w, LineCap::Butt, c)
            }
            Some('~') => {
                let a = x + 10.;
                let k = (((end.min(x + one * 1.7) - a - 6.) / 7.) as usize).max(2);
                s.stroke_svg(&format!("M{a} {}{}", y - 9., "q1.75 -5 3.5 0t3.5 0".repeat(k)), w, LineCap::Butt, c)
            }
            Some(m @ ('b' | 'r')) => {
                let up = m == 'b';
                let (a, b, tip, by) = (x + 10., x + 18., if up { y - 20. } else { y + 13. }, if up { 5. } else { -5. });
                s.stroke_svg(&format!("M{a} {y}Q{b} {y} {b} {tip}M{} {}L{b} {tip}L{} {}", b - 3.5, tip + by, b + 3.5, tip + by), w, LineCap::Butt, c)
            }
            _ => s,
        }
    }
    /// A key a beat, filled as strong as it is. `act` hears the beat.
    pub fn beats<S: 'static>(&self, key: &str, name: &str, b: Beats, width: f32, act: impl Fn(&mut S, usize, &mut Tx) + 'static) -> El {
        let n = b.accents.len().max(1);
        let gap = if n > 8 { 4. } else { 6. };
        let each = (width - gap * (n - 1) as f32) / n as f32;
        let act = Rc::new(act);
        row().key(key.to_owned()).role("group").label(name.to_owned()).w(width).gap(gap).children(b.accents.iter().enumerate().map(|(i, a)| {
            let act = act.clone();
            let share = [0., 0.36, 1.][(*a).min(2) as usize];
            let now = b.now.filter(|v| v.0 == i).map(|v| v.1);
            let mut s = Shape::new().rect([2., 2. + (b.tall - 4.) * (1. - share), each - 4., (b.tall - 4.) * share], self.edge);
            if let Some(at) = now.filter(|_| *a > 0) {
                s = s.rect([2., 2. + (b.tall - 4.) * (1. - share), each - 4., (b.tall - 4.) * share], self.live.alpha(0.85 * (1. - at).max(0.).powi(2)))
            }
            for p in 0..b.parts.max(1) {
                let on = now.is_some_and(|at| (at * b.parts as f32) as usize >= p);
                s = s.rect([7. + p as f32 * 7., b.tall - 11., 4., 4.], self.ink.alpha(if on { 1. } else { 0.45 }))
            }
            el().key(format!("{key}-{i}")).size(each, b.tall).fill(self.well).border(2., if now.is_some() { self.live } else { self.edge }).hover_border(self.awake).child(canvas(s).absolute(0., 0.).size(each, b.tall))
                .child(el().absolute(5., 5.).child(text((i + 1).to_string()).font(Self::mono(11., 600.)).color(if *a > 0 { self.ink } else { self.soft })))
                .role("button").label(format!("{name} {}", i + 1)).on_press(move |s: &mut S, tx: &mut Tx| act(s, i, tx))
        }))
    }
    /// The one with a rod. `beat` is where it is, in beats, while it goes; the
    /// second ink of its rod comes `late`. Its weight says the tempo and sets it.
    pub fn metronome<S: 'static>(&self, key: &str, name: &str, bpm: f32, beat: Option<f32>, late: f32, width: f32, act: impl Fn(&mut S, Gesture, &mut Tx) + 'static) -> El {
        let u = width / 260.;
        let share = |v: f32| (v.clamp(SLOW, FAST) / SLOW).ln() / (FAST / SLOW).ln();
        // how far up the rod its weight is: the higher, the slower
        let high = move |v: f32| 222. - 160. * share(v);
        let p = move |x: f32, y: f32| [x * u, y * u];
        let mut s = Shape::new().stroke_with([p(95., 14.), p(165., 14.), p(214., 286.), p(46., 286.)], true, 2., LineCap::Butt, self.edge);
        s = s.line(p(58., 238.), p(202., 238.), 1., LineCap::Butt, self.edge).line(p(101., 24.), p(159., 24.), 1., LineCap::Butt, self.edge);
        let mut e = el().size(width, 300. * u);
        for v in [40., 60., 80., 100., 120., 160., 208.] {
            let y = 262. - high(v);
            let half = 34. + 48. * (y - 14.) / 272.;
            s = s.line(p(130. - half + 6., y), p(130. - half + 14., y), 1., LineCap::Butt, self.edge);
            e = e.child(el().absolute((130. + half - 30.) * u, (y - 7.) * u).w(26. * u).h(14. * u).items_end().child(text(format!("{v:.0}")).font(Self::mono((9.5 * u).max(9.), 500.)).color(self.soft)))
        }
        // where a point `r` up the rod is when it leans
        let at = move |r: f32, side: f32, lean: f32| {
            let a = (23. * lean).to_radians();
            p(130. + r * a.sin() + side * a.cos(), 262. - r * a.cos() + side * a.sin())
        };
        let lean = |b: f32| if self.still { 0. } else { (std::f32::consts::PI * b).sin() };
        let (now, then) = (beat.map_or(0., lean), beat.map_or(0., |b| lean(b - late)));
        let r = high(bpm);
        let weight = move |l: f32| [at(r + 13., -17., l), at(r + 13., 17., l), at(r - 13., 12., l), at(r - 13., -12., l)];
        s = s.line(at(0., 0., then), at(240., 0., then), 2., LineCap::Butt, self.tone).stroke_with(weight(then), true, 2., LineCap::Butt, self.tone);
        s = s.line(at(0., 0., now), at(240., 0., now), 2., LineCap::Butt, self.ink).fill(weight(now), self.cap).stroke_with(weight(now), true, 2., LineCap::Butt, self.ink);
        for (h, w) in [(5., 9.), (0., 8.), (-5., 7.)] {
            s = s.line(at(r + h, -w, now), at(r + h, w, now), 1., LineCap::Butt, self.edge)
        }
        s = s.rounded_rect([123. * u, 255. * u, 14. * u, 14. * u], 7. * u, self.edge).rounded_rect([125. * u, 257. * u, 10. * u, 10. * u], 5. * u, self.well);
        let rail = Range { rest: 100., ..Range::new(FAST * SLOW / bpm.clamp(SLOW, FAST), SLOW, FAST).log().step(0.) };
        // the rail is upside down: up is slower
        let act = move |s: &mut S, g: Gesture, tx: &mut Tx| act(s, if let Gesture::Change(v) = g { Gesture::Change((FAST * SLOW / v).round()) } else { g }, tx);
        e.child(canvas(s).absolute(0., 0.).size(width, 300. * u)).child(hand::on(el().absolute(60. * u, (262. - 222. - 16.) * u).size(140. * u, 192. * u).focus_ring(1., 2., self.ink), key, name, &rail, Travel::Up(16. * u), act))
    }
    /// The note that is heard, in two inks: the second is as far as it is out of tune.
    pub fn tuner(&self, name: &str, h: Heard, width: f32) -> El {
        let off = (h.cents / 50.).clamp(-1., 1.);
        let tall = (width * 0.36).clamp(96., 150.);
        let big = tall * 0.86;
        let ink = if !h.on { self.edge } else if h.exact { self.live } else { self.ink };
        let slow = (!self.still).then_some(FEEL.register);
        let letter = |c: Color, by: f32| el().absolute(by, 0.).size(width, tall).center().child(text(h.note.to_owned()).font(if h.on { Self::display(big) } else { Self::pixel(big * 0.7) }).color(c));
        let mut note = el().size(width, tall);
        if h.on && !h.exact {
            note = note.child(letter(self.tone, off * 46.).key("tuner-second").motion(if self.still { Spring::NONE } else { FEEL.register }))
        }
        let note = note.child(letter(ink, 0.));
        let says = row().w(width).h(24.).items_center().child(el().w(width * 0.25).child(text(if h.on { format!("{:+.0}", h.cents) } else { String::new() }).font(Self::pixel(19.)).color(self.ink)))
            .child(row().w(width * 0.5).justify_center().child(text(h.says.to_owned()).font(Self::read(17., 600.)).color(if h.on && h.exact { self.live } else { self.ink }).truncate()))
            .child(row().w(width * 0.25).justify_end().child(text(h.hz.to_owned()).font(Self::pixel(17.)).color(self.soft).truncate()));
        let mut s = Shape::new();
        if h.on {
            let c = if h.exact { self.live } else { self.soft };
            for (i, every) in [48f32, 24., 12.].into_iter().enumerate() {
                let y = 5. + i as f32 * 18.;
                let mut x = 5. + (h.drift * 48.).rem_euclid(every) - every;
                while x < width - 5. {
                    let (a, b) = (x.max(5.), (x + every / 2.).min(width - 5.));
                    if b > a {
                        s = s.rect([a, y, b - a, 15.], c)
                    }
                    x += every
                }
            }
        }
        let strobe = el().size(width, 61.).fill(self.well).border(2., self.edge).child(canvas(s).absolute(0., 0.).size(width, 61.));
        let room = width - 36.;
        let mut marks = Shape::new().line([18., 9.], [18. + room, 9.], 1., LineCap::Butt, self.edge);
        let mut cents = el().size(width, 42.);
        for v in [-50, -25, 0, 25, 50] {
            let x = 18. + room * (v + 50) as f32 / 100.;
            marks = marks.line([x, 9.], [x, 17.], 1., LineCap::Butt, self.soft);
            cents = cents.child(placed(text(format!("{v:+}").replace("+0", "0")).font(Self::mono(12., 500.)).color(self.soft), x, 30.))
        }
        cents = cents.child(canvas(marks).absolute(0., 0.).size(width, 42.));
        if h.on {
            let c = if h.exact { self.live } else { self.tone };
            cents = cents.child(follow(el().absolute(0., 0.).size(width, 42.), off, slow, move |p, s| s.rect([18. + room * (p + 1.) / 2. - 1.5, 0., 3., 19.], c)))
        }
        col().role("img").label(format!("{name}: {} {}", h.note, h.says)).w(width).gap(14.).child(note).child(says).child(strobe).child(cents)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    use rune::{AppSpec, Env};
    #[derive(Default)]
    struct Hand {
        strings: Vec<usize>,
        cell: Option<(usize, usize)>,
        tempo: f32,
    }
    #[test]
    fn a_press_plucks_and_a_drag_strums() {
        let spec = AppSpec::new("Music", (600., 700.), Hand::default, |_: &Hand, _| {
            let k = Silk::new("plata", "naranja", true);
            let names = ["E", "A"].map(str::to_owned);
            let steps = vec![vec![None, None]; 8];
            col()
                .child(k.neck("neck", "C", Neck { frets: &[-1, 3, 2, 0, 1, 0], strings: &[40, 45, 50, 55, 59, 64], root: Some(0), barre: None, color: None }, 230., |s: &mut Hand, i, _| s.strings.push(i)))
                .child(k.tab("tab", "Tab", Tab { names: &names, steps: &steps, bar: 8, at: None, now: None, color: None }, 346., |s: &mut Hand, step, string, _| s.cell = Some((step, string))))
                .child(k.metronome("rod", "Tempo", 100., None, 0., 260., |s: &mut Hand, g, _| if let Gesture::Change(v) = g { s.tempo = v }))
        });
        let mut rt = spec.with_init(Hand::default).headless_runtime((600., 700.), Env { system_dark: true, scale: 1. });
        rt.frame(0.016);
        let at = rt.presented("neck").unwrap().0;
        rt.pointer_down(at[0] + 34., at[1] + 100.);
        rt.frame(0.016);
        rt.pointer_move(at[0] + 70., at[1] + 100.);
        rt.frame(0.016);
        rt.pointer_move(at[0] + 104., at[1] + 100.);
        rt.frame(0.016);
        rt.pointer_up(at[0] + 104., at[1] + 100.);
        rt.frame(0.016);
        assert_eq!(rt.state.strings, [0, 1, 2]);
        let at = rt.presented("tab-line-0").unwrap().0;
        // the third step of the lowest string
        rt.pointer_down(at[0] + 26. + 40. * 2.5, at[1] + 24. + 27. * 1.5);
        rt.frame(0.016);
        rt.pointer_up(at[0] + 26. + 40. * 2.5, at[1] + 24. + 27. * 1.5);
        rt.frame(0.016);
        assert_eq!(rt.state.cell, Some((2, 0)));
        let at = rt.presented("rod").unwrap().0;
        rt.pointer_down(at[0] + 40., at[1] + 6.);
        rt.frame(0.016);
        assert_eq!(rt.state.tempo, 40., "up is slower");
        rt.pointer_move(at[0] + 40., at[1] + at[3] - 4.);
        rt.frame(0.016);
        assert_eq!(rt.state.tempo, 208.);
    }
}
