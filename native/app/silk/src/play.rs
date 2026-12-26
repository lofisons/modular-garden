//! What is played with both hands at once: an octave of keys and the types of a
//! chord. Each finger is told apart, so a hand can hold a key while the other
//! changes its type, and a finger can slide from key to key. Orange is the
//! hand; what else sounds is in the ink of what sounds.
use crate::{FEEL, Silk, follow};
use rune::{Drag, El, Phase, TouchEvent, TouchPhase, Tx, el, text};
use std::rc::Rc;

/// The mouse's own number among the fingers.
pub const MOUSE: u64 = u64::MAX;
/// What a finger does: where it is now, if it is on anything, and how hard.
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Strike {
    pub finger: u64,
    pub at: Option<usize>,
    pub force: f32,
    /// It came down just now; if not, it slides.
    pub fresh: bool,
}
/// How a key is. Nothing here is kept.
#[derive(Clone, Default, Debug, PartialEq)]
pub struct Ivory {
    /// Its note, the computer's key that plays it, and the chord it is about to play.
    pub name: String,
    pub letter: String,
    pub chord: String,
    pub down: bool,
    /// It sounds inside a chord.
    pub heard: bool,
    /// It is outside the tone: printed fainter.
    pub out: bool,
    /// A lesson points at it.
    pub aim: bool,
}
const WHITE: [usize; 7] = [0, 2, 4, 5, 7, 9, 11];
/// The black keys and the white key they stand after.
const BLACK: [(usize, f32); 5] = [(1, 1.), (3, 2.), (6, 4.), (8, 5.), (10, 6.)];
/// The key at a place of an octave `w` by `h`, and how far down it is.
pub fn key_at(x: f32, y: f32, w: f32, h: f32) -> Option<(usize, f32)> {
    if x < 0. || y < 0. || x >= w || y >= h {
        return None;
    }
    let each = w / 7.;
    let tall = h * 0.6;
    if y < tall && let Some((k, _)) = BLACK.iter().find(|(_, at)| (x - at * each).abs() <= each * 0.31) {
        return Some((*k, y / tall));
    }
    Some((WHITE[(x / each) as usize % 7], y / h))
}
/// The fingers and the mouse, as strikes. `find` says what is at a place.
fn hands<S: 'static>(e: El, find: impl Fn(f32, f32, f32, f32) -> Option<(usize, f32)> + 'static, act: impl Fn(&mut S, Strike, &mut Tx) + 'static) -> El {
    let (find, act) = (Rc::new(find), Rc::new(act));
    let (by_touch, touched) = (find.clone(), act.clone());
    let force = |share: f32| (0.4 + 0.6 * share).clamp(0., 1.);
    e.on_touch(move |s: &mut S, t: TouchEvent, tx| {
        let at = by_touch(t.x, t.y, t.w, t.h);
        let fresh = t.phase == TouchPhase::Started;
        if fresh && at.is_none() {
            return false;
        }
        let up = matches!(t.phase, TouchPhase::Ended | TouchPhase::Cancelled);
        touched(s, Strike { finger: t.id, at: at.filter(|_| !up).map(|a| a.0), force: force(at.map_or(0.7, |a| a.1)), fresh }, tx);
        true
    })
    .on_drag(move |s: &mut S, d: &mut Drag, tx: &mut Tx| {
        let up = matches!(d.phase, Phase::Up) || d.cancelled();
        let at = find(d.x, d.y, d.w, d.h);
        act(s, Strike { finger: MOUSE, at: at.filter(|_| !up).map(|a| a.0), force: force(at.map_or(0.7, |a| a.1)), fresh: matches!(d.phase, Phase::Down) }, tx)
    })
}
impl Silk {
    /// An octave from C, `w` by `h`. White is the lighter of the two inks, in
    /// light and in dark. `act` hears each finger where it lands, where it
    /// slides to and, with no place, when it leaves.
    pub fn octave<S: 'static>(&self, key: &str, name: &str, (w, h): (f32, f32), keys: &[Ivory; 12], act: impl Fn(&mut S, Strike, &mut Tx) + 'static) -> El {
        let each = (w - 4.) / 7.;
        let (iw, ih) = (w - 4., h - 4.);
        let act = Rc::new(act);
        let one = act.clone();
        let whites = WHITE.iter().enumerate().map(|(i, k)| (*k, i as f32 * each, each, ih, false));
        let blacks = BLACK.iter().map(|(k, at)| (*k, at * each - each * 0.31, each * 0.62, ih * 0.6, true));
        let faces = whites.chain(blacks).map(|(k, x, w, h, black)| self.ivory(&format!("{key}-{k}"), &keys[k], (x, w, h), black, k, one.clone()));
        let bed = el().size(w, h).fill(self.side).border(2., self.edge).key(key.to_owned()).role("group").label(name.to_owned());
        // the hands are heard by one sheet over all the keys
        let sheet = hands(el().absolute(2., 2.).size(iw, ih), key_at, move |s: &mut S, t, tx| act(s, t, tx));
        bed.child(sheet.children(faces))
    }
    fn ivory<S: 'static>(&self, key: &str, i: &Ivory, (x, w, h): (f32, f32, f32), black: bool, n: usize, act: Rc<impl Fn(&mut S, Strike, &mut Tx) + 'static>) -> El {
        let k = *self;
        let (light, deep) = if k.dark { (k.ink, k.cap) } else { (k.cap, k.ink) };
        let (top, words) = if black { (deep, light) } else { (light, deep) };
        let words = if black || !k.dark { words } else { k.ground };
        let front = if black { k.side } else { mix(k.side, k.ink, if k.dark { 0.48 } else { 0. }) };
        let ink = if i.down { Some(k.tone) } else { None };
        let (stands, lies) = if black { (9., 2.) } else { (7., 1.) };
        let z = if i.down { lies } else { stands };
        let spring = (!k.still).then_some(if i.down { FEEL.press } else { FEEL.release });
        let gap = if black { 0. } else { 2. };
        let (fw, faint) = (w - gap, i.out && !i.down);
        let edge = k.edge;
        let face = follow(el().absolute(0., 0.).size(fw, h), z, spring, move |z, s| {
            let tall = (h - z).max(0.);
            let mut s = s.rect([0., 0., fw, h], if black { edge } else { front });
            if black {
                s = s.rect([2., 0., fw - 4., h - 2.], front)
            }
            let (x0, wide, tall) = if black { (2., fw - 4., tall - 2.) } else { (0., fw, tall) };
            s = s.rect([x0, 0., wide, tall], if faint { mix(top, front, 0.42) } else { top });
            match ink {
                Some(c) => s.rect([x0, 0., wide, tall], c),
                None => s,
            }
        });
        let on = if i.down { k.ground } else { words };
        // the least that is written goes first when there is no room
        let line = |says: &str, px: f32, up: f32, pixel: bool, loud: f32| {
            let long = says.chars().count().max(1) as f32;
            let px = px.min((fw - 4.) / (long * 0.62));
            (!says.is_empty()).then(|| {
                let font = if pixel { Self::pixel(px) } else { Self::mono(px, 600.) };
                el().absolute(0., h - up - 16.).size(fw, 16.).center().offset(0., if i.down { stands - lies } else { 0. }).offset_motion(k.go(FEEL.press)).child(text(says.to_owned()).font(font).color(on.alpha(loud)))
            })
        };
        let low = if black { 14. } else { 12. };
        let big = if black { 14. } else { (h * 0.12).clamp(15., 24.) };
        let d = if h < 180. { 7. } else { 10. };
        let dot = i.heard.then(|| el().absolute((fw - d) / 2., if black { h * 0.18 } else { (h * 0.66 - 8.).min(h - 70.).max(h * 0.6 + 1.) }).size(d, d).radius(d / 2.).fill(if i.down { k.ground } else { k.tone }));
        let aim = i.aim.then(|| el().absolute(1., 1.).size(fw - 2., h - 4.).border(3., k.live));
        let tap = Strike { finger: MOUSE - 1, at: Some(n), force: 0.8, fresh: true };
        el().absolute(x, 0.)
            .size(w, h)
            .key(key.to_owned())
            .role("button")
            .label(if i.chord.is_empty() { i.name.clone() } else { format!("{}, {}", i.name, i.chord) })
            .a11y_selected(i.down)
            .on_key(move |s: &mut S, ev: &rune::KeyEvent, tx: &mut Tx| {
                let yes = matches!(ev.key, rune::Key::Enter);
                if yes {
                    act(s, tap, tx)
                }
                yes
            })
            .child(face)
            .children(line(&i.name, if black { 11. } else { 13. }, low, false, 0.9))
            .children((fw > 30. || !i.letter.is_empty() && !black).then(|| line(&i.letter, 11., low + 17., false, 0.62)).flatten())
            .children(line(&i.chord, big, low + if i.letter.is_empty() { 22. } else { 40. }, true, if faint { 0.7 } else { 1. }))
            .children(dot)
            .children(aim)
    }
    /// A type of a chord: a square that is down while it is held and lit while
    /// it is in what sounds. `act` hears it struck and let go.
    pub fn kind<S: 'static>(&self, key: &str, (name, letter): (&str, &str), side: f32, on: bool, aim: bool, act: impl Fn(&mut S, Strike, &mut Tx) + 'static) -> El {
        let small = side < 60.;
        let lamp = el().absolute(if small { 6. } else { 10. }, if small { 6. } else { 10. }).size(if small { 12. } else { 20. }, 5.).fill(if on { self.tone } else { self.well }).border(1., if on { self.tone } else { self.edge });
        let px = (side * 0.2).clamp(12., 18.);
        let face = el()
            .size(side, side)
            .child(lamp)
            .children((!letter.is_empty()).then(|| text(letter.to_owned()).font(Self::mono(11., 500.)).color(self.soft).absolute(side - 20., 7.)))
            .child(text(name.to_owned()).font(Self::mono(px, 600.)).color(self.ink).truncate().w(side - if small { 8. } else { 16. }).absolute(if small { 6. } else { 10. }, side - px - 13.));
        let (z, line) = (if on { 2. } else { 6. }, if aim { self.live } else if on { self.ink } else { self.edge });
        let foot = el().absolute(0., 0.).size(side, side).fill(self.side).border(2., line);
        let motion = self.go(if on { FEEL.press } else { FEEL.release });
        let face = face.fill(self.cap).border(if aim { 3. } else { 2. }, line).offset(0., -z).offset_motion(motion);
        let e = el().size(side, side).key(key.to_owned()).role("button").label(name.to_owned()).a11y_selected(on).child(foot).child(self.sinks(face, z - 1.)).press_group();
        hands(e, |x, y, w, h| (x > -24. && y > -24. && x < w + 24. && y < h + 24.).then_some((0, (y / h).clamp(0., 1.))), act)
    }
    /// The glass that says which chord it is. The name is as big as fits; its
    /// second ink is a little under it, and `slip` lower for a moment, from 1
    /// to 0, when it has just been struck.
    pub fn visor(&self, (w, h): (f32, f32), top: &str, name: &str, notes: &str, slip: f32) -> El {
        let long = name.chars().count().max(3) as f32;
        let px = (h - if h < 110. { 46. } else { 62. }).min((w - 36.) / (long * 0.62)).clamp(20., 104.);
        // low glass: the name goes to the right, clear of the two lines
        let low = h < 110.;
        let px = if low { (h * 0.52).min(w * 0.5 / (long * 0.62)) } else { px };
        let word = text(name.to_owned()).font(Self::pixel(px)).color(self.ink).text_shadow(px * 0.035, px * (0.055 + 0.06 * slip), 0., self.tone);
        rune::col()
            .size(w, h)
            .fill(self.well)
            .border(2., self.edge)
            .px(16.)
            .py(12.)
            .justify_between()
            .role("status")
            .label(if name.is_empty() { top.to_owned() } else { format!("{name}, {notes}") })
            .child(text(top.to_owned()).font(Self::mono(12., 500.)).color(self.soft).truncate())
            .children((!low).then(|| el().w(w - 36.).grow(1.).min_h(0.).items_center().justify_center().children((!name.is_empty()).then(|| word.clone()))))
            .child(el().h(18.).child(text(notes.to_owned()).font(Self::mono(14., 500.)).color(self.ink).truncate()))
            .children((low && !name.is_empty()).then(|| rune::row().absolute(0., 6.).size(w - 18., h - 4.).items_center().justify_end().child(word)))
    }
    /// How loud it is, as a screen of dots that fills from its foot.
    pub fn grille(&self, w: f32, h: f32, loud: f32) -> El {
        let step = 11.;
        let (across, down) = ((w / step) as usize, (h / step) as usize);
        let lit = (loud.clamp(0., 1.) * down as f32).round() as usize;
        let (x0, y0) = ((w - across as f32 * step) / 2. + step / 2., (h - down as f32 * step) / 2. + step / 2.);
        let mut s = rune::Shape::new();
        for y in 0..down {
            for x in 0..across {
                let on = down - 1 - y < lit;
                let r = if on { 3.4 } else { 1.7 };
                s = s.rounded_rect([x0 + x as f32 * step - r, y0 + y as f32 * step - r, r * 2., r * 2.], r, if on { self.tone } else { self.edge })
            }
        }
        rune::canvas(s).size(w, h)
    }
}
fn mix(a: rune::Color, b: rune::Color, t: f32) -> rune::Color {
    a.mix(b, t)
}
#[cfg(test)]
mod tests {
    use super::*;
    use rune::{AppSpec, Env};
    #[test]
    fn a_place_is_a_key() {
        let at = |x, y| key_at(x, y, 700., 200.).map(|k| k.0);
        assert_eq!([at(50., 180.), at(150., 180.), at(100., 20.), at(100., 180.), at(300., 20.), at(690., 100.)], [Some(0), Some(2), Some(1), Some(2), Some(5), Some(11)]);
        assert_eq!([at(-1., 10.), at(10., 200.)], [None, None])
    }
    #[test]
    fn two_hands_play_at_once_and_a_finger_slides() {
        type Heard = Vec<(u64, Option<usize>)>;
        let spec: AppSpec<Heard> = AppSpec::new("hands", (400., 300.), Vec::new, |_: &Heard, _| {
            let k = Silk::new("", "", true);
            rune::col().size(400., 300.).child(k.kind("maj", ("Maj", "E"), 80., false, false, |s: &mut Heard, t, _| s.push((t.finger, t.at.map(|_| 100))))).child(k.octave("keys", "Teclas", (354., 160.), &Default::default(), |s: &mut Heard, t, _| s.push((t.finger, t.at))))
        });
        let mut rt = spec.with_init(Vec::new).headless_runtime((400., 300.), Env { system_dark: true, scale: 1. });
        rt.frame(0.016);
        let [x, y, ..] = rt.presented("keys").unwrap().0;
        rt.touch(1, TouchPhase::Started, x + 20., y + 150., 0.);
        rt.touch(2, TouchPhase::Started, 40., 40., 0.01);
        rt.touch(1, TouchPhase::Moved, x + 70., y + 150., 0.02);
        rt.touch(2, TouchPhase::Ended, 40., 40., 0.03);
        rt.touch(1, TouchPhase::Ended, x + 70., y + 150., 0.04);
        rt.frame(0.016);
        assert_eq!(rt.state, [(1, Some(0)), (2, Some(100)), (1, Some(2)), (2, None), (1, None)]);
        rt.state.clear();
        rt.pointer_down(x + 20., y + 150.);
        rt.pointer_up(x + 20., y + 150.);
        rt.frame(0.016);
        assert_eq!((rt.state.first(), rt.state.last()), (Some(&(MOUSE, Some(0))), Some(&(MOUSE, None))));
    }
}
