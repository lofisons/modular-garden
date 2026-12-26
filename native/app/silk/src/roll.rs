//! A melody on a piano roll: its keys on the left, the highest note above, and
//! each note a bar as long as it sounds. It says where the hand is, in beats
//! and pitches; what that does is the app's.
use crate::Silk;
use rune::{Drag, El, LineCap, Phase, Shape, Tx, canvas, col, el, row, text};
use std::rc::Rc;

/// A note: the beat it starts at, how many it lasts, and whether it is chosen.
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Bar {
    pub at: f32,
    pub long: f32,
    pub pitch: i32,
    pub on: bool,
}
pub struct Roll<'a> {
    pub bars: &'a [Bar],
    pub low: i32,
    pub high: i32,
    /// All of it, a bar, and a step, in beats.
    pub beats: f32,
    pub bar: f32,
    pub step: f32,
    /// How wide a beat is, and how tall a note.
    pub wide: f32,
    pub tall: f32,
    /// The beat that sounds.
    pub now: Option<f32>,
    /// What is being framed: from and to which beat, from and to which pitch.
    pub frame: Option<(f32, f32, i32, i32)>,
    /// The pitches the key has: the others are darker.
    pub inside: &'a dyn Fn(i32) -> bool,
    /// The hand writes with one touch: a finger that slides over nothing moves the page.
    pub writes: bool,
    pub touch: bool,
}
/// What the hand does. `edge` is a note's right end; `other` the mouse's second button.
#[derive(Copy, Clone, Debug, PartialEq)]
pub enum Touch {
    Down { edge: bool, other: bool },
    Move,
    Up { twice: bool },
    Cancel,
    /// A key of the piano on the left.
    Key,
}
const KEYS: f32 = 44.;
/// A black key, from the pitch.
fn dark(p: i32) -> bool {
    [1, 3, 6, 8, 10].contains(&p.rem_euclid(12))
}
impl Silk {
    /// `act` hears what the hand does and where: the beat, not yet on a step, and the pitch.
    pub fn roll<S: 'static>(&self, key: &str, name: &str, r: Roll, act: impl Fn(&mut S, (Touch, f32, i32), &mut Tx) + 'static) -> El {
        let act = Rc::new(act);
        let rows = (r.high - r.low + 1).max(1);
        let (w, h) = (r.beats * r.wide, rows as f32 * r.tall);
        let (wide, tall, high) = (r.wide, r.tall, r.high);
        let there = move |x: f32, y: f32| (x / wide, high - (y / tall).floor() as i32);
        // the rows, then the steps
        let mut s = Shape::new();
        let mut keys = Shape::new();
        for i in 0..rows {
            let (p, y) = (high - i, i as f32 * tall);
            s = s.rect([0., y, w, tall], if !(r.inside)(p) { self.ground } else if dark(p) { self.well } else { self.plate });
            if p.rem_euclid(12) == 0 || p.rem_euclid(12) == 5 {
                s = s.line([0., y + tall], [w, y + tall], 1., LineCap::Butt, self.edge)
            }
            // as the keyboard draws them: the black ones shorter
            keys = keys.rect([0., y, KEYS, tall], self.edge).rect([1., y, KEYS - 2., tall - 1.], self.ground);
            if dark(p) {
                keys = keys.rect([0., y, KEYS * 0.6, tall - 1.], self.edge).rect([1., y, KEYS * 0.6 - 2., tall - 1.], self.side)
            }
        }
        let steps = (r.beats / r.step).round() as i32;
        for i in 0..=steps {
            let (at, x) = (i as f32 * r.step, i as f32 * r.step * wide);
            let whole = |n: f32| (at / n - (at / n).round()).abs() < 0.001;
            s = s.line([x, 0.], [x, h], if whole(r.bar) { 2. } else { 1. }, LineCap::Butt, if whole(r.bar) { self.soft.alpha(0.7) } else if whole(1.) { self.edge } else { self.hair });
        }
        let reach: f32 = if r.touch { 16. } else { 7. };
        let send = move |s: &mut S, d: &mut Drag, tx: &mut Tx, act: &Rc<dyn Fn(&mut S, (Touch, f32, i32), &mut Tx)>, from: [f32; 2], long: Option<f32>| {
            if d.phase == Phase::Down {
                d.data_xy = [from[0] + d.x, from[1] + d.y]
            }
            let (beat, pitch) = there(d.data_xy[0] + d.dx, d.data_xy[1] + d.dy);
            let what = match d.phase {
                // an end may be as long as a third of its note, so that it can also be moved
                Phase::Down => Touch::Down { edge: long.is_some_and(|l| d.x > l - reach.min(l / 3.)), other: false },
                Phase::Move => Touch::Move,
                Phase::Up if d.cancelled() => Touch::Cancel,
                Phase::Up => Touch::Up { twice: d.clicks > 1 && d.dx.abs() + d.dy.abs() < 4. },
            };
            act(s, (what, beat, pitch), tx)
        };
        let act: Rc<dyn Fn(&mut S, (Touch, f32, i32), &mut Tx)> = act;
        let (on_grid, on_other) = (act.clone(), act.clone());
        let grid = el().key(format!("{key}-grid")).size(w, h).child(canvas(s).absolute(0., 0.).size(w, h));
        let grid = grid.on_secondary_press_local(move |s: &mut S, p, tx| {
            let (beat, pitch) = there(p.x, p.y);
            on_other(s, (Touch::Down { edge: false, other: true }, beat, pitch), tx);
            on_other(s, (Touch::Up { twice: false }, beat, pitch), tx)
        });
        let mut grid = if r.touch && r.writes {
            grid.on_press(move |s: &mut S, tx: &mut Tx| {
                let Some(p) = tx.press_point() else { return };
                let (beat, pitch) = there(p.x, p.y);
                on_grid(s, (Touch::Down { edge: false, other: false }, beat, pitch), tx);
                on_grid(s, (Touch::Up { twice: false }, beat, pitch), tx)
            })
        } else {
            grid.touch_drags_at_once().on_drag(move |s: &mut S, d: &mut Drag, tx: &mut Tx| send(s, d, tx, &on_grid, [0., 0.], None))
        };
        for (i, b) in r.bars.iter().enumerate() {
            let (x, y, long) = (b.at * wide, (high - b.pitch) as f32 * tall, (b.long * wide).max(4.));
            let act = act.clone();
            let line = if b.on { self.ink } else { self.ground };
            let face = el()
                .key(format!("{key}-note-{i}"))
                .absolute(x, y)
                .size(long, tall)
                .fill(if b.on { self.tone } else { self.live })
                .border(1.5, line)
                // the end that is pulled
                .child(el().absolute(long - 6., tall * 0.28).size(1.5, tall * 0.44).fill(self.ground.alpha(0.7)));
            let face = if r.writes || !r.touch { face.touch_drags_at_once().on_drag(move |s: &mut S, d: &mut Drag, tx: &mut Tx| send(s, d, tx, &act, [x, y], Some(long))) } else { face };
            grid = grid.child(face)
        }
        if let Some((from, to, low, top)) = r.frame {
            grid = grid.child(el().absolute(from * wide, (high - top) as f32 * tall).size(((to - from) * wide).max(2.), (top - low + 1) as f32 * tall).fill(self.tone.alpha(0.14)).border(1.5, self.tone))
        }
        if let Some(at) = r.now {
            grid = grid.child(el().absolute(at * wide - 1., 0.).size(2., h).fill(self.ink))
        }
        let on_key = act;
        let names = (r.low..=r.high).filter(|p| p.rem_euclid(12) == 0).map(|p| el().absolute(KEYS - 22., (high - p) as f32 * tall).size(20., tall - 1.).center().child(text(format!("C{}", p / 12 - 1)).font(Self::mono(10., 600.)).color(self.soft)));
        let keys = el().key(format!("{key}-keys")).size(KEYS, h).child(canvas(keys).absolute(0., 0.).size(KEYS, h)).children(names).on_press(move |s: &mut S, tx: &mut Tx| {
            if let Some(p) = tx.press_point() {
                on_key(s, (Touch::Key, 0., there(0., p.y).1), tx)
            }
        });
        let side = col().w(w.min(100_000.)).child(grid);
        row().key(key.to_owned()).w_full().role("group").label(name.to_owned()).items_start().child(keys).child(el().key(format!("{key}-across")).grow(1.).min_w(0.).scroll_x().child(side))
    }
}
