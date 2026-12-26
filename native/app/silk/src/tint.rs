//! Colours to choose from and to make, pictures to choose from, and how far a
//! thing has gone.
use crate::{Range, Silk, hand::Gesture};
use rune::{Color, El, Pixels, Shape, Tx, col, el, row, text};
use std::rc::Rc;

/// A palette as a card: printed in its own inks.
#[derive(Clone, Debug, PartialEq)]
pub struct Card<'a> {
    pub id: &'a str,
    pub name: &'a str,
    pub ground: u32,
    pub ink: u32,
    pub edge: u32,
    pub tones: Vec<u32>,
}
/// A colour as its hue, its strength and its light: 0 to 360, and 0 to 100 twice.
pub fn shade(c: u32) -> [f32; 3] {
    let [r, g, b] = [16, 8, 0].map(|s| (c >> s & 255) as f32 / 255.);
    let (hi, lo) = (r.max(g).max(b), r.min(g).min(b));
    let (l, d) = ((hi + lo) / 2., hi - lo);
    if d == 0. {
        return [0., 0., l * 100.];
    }
    let h = if hi == r { ((g - b) / d).rem_euclid(6.) } else if hi == g { (b - r) / d + 2. } else { (r - g) / d + 4. };
    [h * 60., d / (1. - (2. * l - 1.).abs()) * 100., l * 100.]
}
pub fn unshade([h, s, l]: [f32; 3]) -> u32 {
    let (s, l) = (s / 100., l / 100.);
    let a = s * l.min(1. - l);
    [0., 8., 4.].iter().fold(0, |n, o| {
        let k = (o + h / 30.).rem_euclid(12.);
        n << 8 | ((l - a * (k - 3.).min(9. - k).clamp(-1., 1.)) * 255.).round().clamp(0., 255.) as u32
    })
}
impl Silk {
    /// Accents, or any colours: an id, a name, and the colour. One that is nobody's yet is a plus. `act` hears which.
    pub fn tones<S: 'static>(&self, key: &str, label: &str, all: &[(&str, &str, Option<u32>)], chosen: usize, act: impl Fn(&mut S, usize, &mut Tx) + 'static) -> El {
        let act = Rc::new(act);
        row().key(key.to_owned()).role("radiogroup").label(label.to_owned()).flex_wrap().gap(6.).children(all.iter().enumerate().map(|(i, (id, name, tone))| {
            let (act, on) = (act.clone(), i == chosen);
            let face = el().size(26., 26.).center();
            let face = match tone {
                Some(t) => face.fill(Color::srgb(*t)),
                None => face.border(2., self.edge).child(self.glyph("plus", 14., self.soft)),
            };
            el().key(format!("{key}-{id}"))
                .size(36., 36.)
                .center()
                .border(2., if on { self.ink } else { Color::srgb(0).alpha(0.) })
                .hover_border(self.edge)
                .child(face)
                .role("radio")
                .checked(on)
                .label((*name).to_owned())
                .help(*name)
                .focusable(true)
                .focus_ring(2., 3., self.ink)
                .press_on_return()
                .on_press(move |s: &mut S, tx: &mut Tx| act(s, i, tx))
        }))
    }
    /// Palettes, each in its own inks. `act` hears which.
    pub fn cards<S: 'static>(&self, key: &str, label: &str, width: f32, all: &[Card], chosen: &str, act: impl Fn(&mut S, usize, &mut Tx) + 'static) -> El {
        let act = Rc::new(act);
        let (across, gap) = (((width + 10.) / 146.).floor().max(1.), 10.);
        let each = ((width - gap * (across - 1.)) / across).floor();
        let mut page = col().key(key.to_owned()).role("radiogroup").label(label.to_owned()).w(width).gap(gap);
        for (r, few) in all.chunks(across as usize).enumerate() {
            page = page.child(row().gap(gap).children(few.iter().enumerate().map(|(c, p)| {
                let (act, on, i) = (act.clone(), p.id == chosen, r * across as usize + c);
                let tone = ((each - 28.) / 8.).floor();
                let name = text(p.name.to_owned()).font(Self::read(13., 600.)).color(Color::srgb(p.ink)).truncate();
                let face = col().size(each, 68.).px(12.).py(10.).justify_between().child(name).child(row().children(p.tones.iter().take(8).map(|t| el().size(tone, 9.).fill(Color::srgb(*t)))));
                self.block(face, 68., if on { 1. } else { 4. }, on, Color::srgb(p.ground), if on { self.ink } else { Color::srgb(p.edge) })
                    .size(each, 68.)
                    .key(format!("{key}-{}", p.id))
                    .role("radio")
                    .checked(on)
                    .label(p.name.to_owned())
                    .focusable(true)
                    .focus_ring(2., 5., self.ink)
                    .press_on_return()
                    .on_press(move |s: &mut S, tx: &mut Tx| act(s, i, tx))
            })))
        }
        page
    }
    /// A colour by its hue, its strength and its light, as `shade` tells them.
    pub fn shades<S: 'static>(&self, key: &str, names: [&str; 3], width: f32, now: [f32; 3], act: impl Fn(&mut S, [f32; 3], Gesture, &mut Tx) + 'static) -> El {
        let act = Rc::new(act);
        col().w(width).gap(10.).children((0..3).map(|i| {
            let act = act.clone();
            let r = Range::new(now[i], 0., if i == 0 { 360. } else { 100. }).say(move |v| if i == 0 { format!("{v:.0}°") } else { format!("{v:.0} %") });
            let head = row().w(width).justify_between().items_center().child(self.legend(names[i])).child(text(r.text()).font(Self::mono(12., 500.)).color(self.ink));
            col().gap(2.).child(head).child(self.slide(&format!("{key}-{i}"), names[i], width, r, move |s: &mut S, g, tx| {
                let mut v = now;
                if let Gesture::Change(to) = g {
                    v[i] = to
                }
                act(s, v, g, tx)
            }))
        }))
    }
    /// How much is done, 0 to 1.
    pub fn progress(&self, key: &str, label: &str, width: f32, done: f32) -> El {
        let full = (width - 8.) * done.clamp(0., 1.);
        el().key(key.to_owned()).role("progressbar").label(format!("{label}, {:.0} %", done * 100.)).size(width, 16.).fill(self.well).border(2., self.edge).shape(Shape::new().rect([4., 4., full, 8.], self.tone))
    }
    /// Something to choose by how it looks: its picture, its name and a word more.
    pub fn picture<S: 'static>(&self, key: &str, name: &str, note: &str, (w, h): (f32, f32), print: Option<&Pixels>, on: bool, act: impl Fn(&mut S, &mut Tx) + 'static) -> El {
        let face = el().size(w, h).children(print.map(|p| el().absolute(2., 2.).size(w - 4., h - 4.).pixels(p)));
        let face = self.block(face, h, if on { 1. } else { 4. }, on, self.well, if on { self.tone } else { self.edge }).size(w, h);
        let says = col().gap(1.).w(w).child(text(name.to_owned()).font(Self::read(13., 600.)).color(if on { self.tone } else { self.ink }).truncate()).children((!note.is_empty()).then(|| text(note.to_owned()).font(Self::mono(11., 500.)).color(self.soft).truncate()));
        col()
            .key(key.to_owned())
            .w(w)
            .gap(8.)
            .press_group()
            .role("radio")
            .checked(on)
            .label(format!("{name}, {note}"))
            .focusable(true)
            .focus_ring(2., 4., self.ink)
            .press_on_return()
            .on_press(move |s: &mut S, tx: &mut Tx| act(s, tx))
            .child(face)
            .child(says)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_colour_goes_and_comes_back() {
        for c in [0xff6d1f, 0x97dbab, 0x8e76ec, 0, 0xffffff, 0x808080, 0x0000ff] {
            assert_eq!(unshade(shade(c)), c, "{c:06x} {:?}", shade(c))
        }
    }
}
