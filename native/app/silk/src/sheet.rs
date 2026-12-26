//! What comes over a page: a dialog, and the list a key opens.
use crate::{Key, Silk, Voice};
use rune::{Align, El, Side, Transition, Tx, col, el, row, text};
use std::rc::Rc;

/// One line of a menu. `group` puts a line over it.
#[derive(Copy, Clone, Default)]
pub struct Entry<'a> {
    pub icon: &'a str,
    pub word: &'a str,
    pub aside: &'a str,
    pub on: bool,
    pub danger: bool,
    pub group: bool,
}
impl Silk {
    /// Over everything, `page` being the window: in its middle, or up from the
    /// foot of a narrow one. `foot` are its keys. It goes to the app's root, last.
    pub fn dialog<S: 'static>(&self, key: &str, title: &str, close_word: &str, page: (f32, f32), wide: f32, body: El, foot: Vec<El>, close: impl Fn(&mut S, &mut Tx) + 'static) -> El {
        let narrow = page.0 < 600.;
        let w = if narrow { page.0 } else { wide.min(page.0 - 48.) };
        let close = Rc::new(close);
        let (by_key, by_side) = (close.clone(), close);
        let head = row()
            .h(56.)
            .pl(18.)
            .pr(10.)
            .items_center()
            .justify_between()
            .child(text(title.to_owned()).font(Self::read(17., 650.)).color(self.ink).truncate().w(w - 90.))
            .child(self.key(&format!("{key}-close"), close_word, Key { icon: "close", voice: Voice::Quiet, ..Key::default() }, move |s: &mut S, tx| by_key(s, tx)));
        let keys = (!foot.is_empty()).then(|| row().flex_wrap().justify_end().gap(10.).px(18.).py(14.).border_sides([1., 0., 0., 0.], self.hair).children(foot));
        let most = page.1 - if narrow { 60. } else { 80. };
        let face = col().w(w).max_h(most).fill(self.plate).border(2., self.edge).child(head).child(col().min_h(0.).shrink().scroll(rune::ScrollSpec::default()).key(format!("{key}-body")).child(col().w(w - 4.).px(18.).pb(18.).gap(16.).child(body))).children(keys);
        let face = face.role("dialog").label(title.to_owned()).key(key.to_owned()).modal_tx(true, move |s: &mut S, tx| by_side(s, tx));
        let face = if self.still { face } else { face.transition(Transition::offset(0., if narrow { 40. } else { 10. }).combined(Transition::opacity())) };
        let over = col().absolute(0., 0.).size(page.0, page.1).items_center().fill(self.ground.alpha(0.76));
        if narrow { over.justify_end().child(face) } else { over.justify_center().child(face) }
    }
    /// The list a key opens, beside the element keyed `from`. `act` hears which; `close` when none is.
    pub fn menu<S: 'static>(&self, key: &str, from: &str, side: Side, wide: f32, entries: &[Entry], act: impl Fn(&mut S, usize, &mut Tx) + 'static, close: impl Fn(&mut S) + 'static) -> El {
        let act = Rc::new(act);
        let list = entries.iter().enumerate().map(|(i, e)| {
            let act = act.clone();
            let ink = if e.danger { self.stop } else if e.on { self.tone } else { self.ink };
            row()
                .key(format!("{key}-{i}"))
                .w(wide - 4.)
                .h(44.)
                .px(12.)
                .gap(10.)
                .items_center()
                .border_sides([if e.group { 1. } else { 0. }, 0., 0., 0.], self.hair)
                .hover(self.cap)
                .role("menuitem")
                .label(e.word.to_owned())
                .focusable(true)
                .focus_ring(2., -3., self.ink)
                .press_on_return()
                .on_press(move |s: &mut S, tx: &mut Tx| act(s, i, tx))
                .children((!e.icon.is_empty()).then(|| self.glyph(e.icon, 17., if e.danger { self.stop } else { self.soft })))
                .child(text(e.word.to_owned()).font(Self::read(15., 550.)).color(ink).truncate().grow(1.))
                .children((!e.aside.is_empty()).then(|| text(e.aside.to_owned()).font(Self::mono(12., 500.)).color(self.soft)))
        });
        col().key(key.to_owned()).role("menu").w(wide).fill(self.plate).border(2., self.edge).scroll(rune::ScrollSpec::default()).children(list).anchored_fit(from.to_owned(), side, Align::End, 6.).modal(true, close)
    }
    /// A word that is a chooser: it says what is chosen, and opens its list.
    pub fn chooser<S: 'static>(&self, key: &str, label: &str, says: &str, wide: f32, act: impl Fn(&mut S, &mut Tx) + 'static) -> El {
        row()
            .key(key.to_owned())
            .size(wide, 36.)
            .px(10.)
            .gap(8.)
            .items_center()
            .justify_between()
            .fill(self.well)
            .border(2., self.edge)
            .hover_border(self.awake)
            .role("button")
            .label(format!("{label}, {says}"))
            .focusable(true)
            .focus_ring(2., 3., self.ink)
            .press_on_return()
            .on_press(move |s: &mut S, tx: &mut Tx| act(s, tx))
            .child(text(says.to_owned()).font(Self::read(14., 550.)).color(self.ink).truncate().w(wide - 48.))
            .child(self.glyph("open", 14., self.soft))
    }
    /// A line across, between two things.
    pub fn rule(&self) -> El {
        el().h(1.).w_full().fill(self.hair)
    }
}
