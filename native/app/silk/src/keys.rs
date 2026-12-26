//! What is pressed: a key, one of a few, and what is on or off. A block's foot
//! stays on the plate and its face stands over it; what is on rests lower.
use crate::{FEEL, Silk, follow, hand};
use rune::{Color, El, Shape, Tx, el, row, text};

/// `Primary` one to a view, `Neutral` the usual one, `Outline` beside another,
/// `Quiet` to leave or skip, `Danger` deletes or records.
#[derive(Copy, Clone, PartialEq, Default)]
pub enum Voice {
    Primary,
    #[default]
    Neutral,
    Outline,
    Quiet,
    Danger,
}
#[derive(Copy, Clone, PartialEq, Default)]
pub enum Size {
    Compact,
    #[default]
    Normal,
    Roomy,
}
impl Size {
    pub fn px(self) -> f32 {
        match self {
            Size::Compact => 28.,
            Size::Normal => 36.,
            Size::Roomy => 44.,
        }
    }
}
/// A key and how it is. Nothing here is kept.
#[derive(Copy, Clone, Default)]
pub struct Key<'a> {
    pub word: &'a str,
    pub icon: &'a str,
    pub voice: Voice,
    pub size: Size,
    /// It stays down while it is on.
    pub on: bool,
    pub off: bool,
    /// As wide as it is given, not as its words.
    pub wide: bool,
}
impl Silk {
    /// `name` is what a screen reader says, and the hint of one with no word.
    pub fn key<S: 'static>(&self, key: &str, name: &str, a: Key, act: impl Fn(&mut S, &mut Tx) + 'static) -> El {
        let h = a.size.px();
        let solid = a.voice == Voice::Primary || a.on && a.voice != Voice::Danger;
        let fg = if solid || a.on { self.ground } else if a.voice == Voice::Danger { self.stop } else if a.voice == Voice::Quiet { self.soft } else { self.ink };
        let fill = if a.on && a.voice == Voice::Danger { self.stop } else if solid { self.ink } else { self.cap };
        let small = a.size == Size::Compact;
        let words = row()
            .items_center()
            .justify_center()
            .gap(8.)
            .h(h)
            .px(if a.word.is_empty() { 0. } else if small { 10. } else { 12. })
            .children((!a.icon.is_empty()).then(|| self.glyph(a.icon, 17., fg)))
            .children((!a.word.is_empty()).then(|| text(a.word.to_uppercase()).font(Self::mono(if small { 11. } else { 12. }, 600.).tracking(0.72)).color(fg).truncate()));
        let words = if a.wide { words.w_full() } else if a.word.is_empty() { words.w(h) } else { words };
        let e = if a.voice == Voice::Quiet && !a.on {
            el().child(self.sinks(words, 1.)).hover(self.cap)
        } else {
            self.block(words, h, if small { 3. } else { 4. }, a.on, fill, if solid { self.ink } else { self.edge })
        };
        let e = if a.wide { e.w_full() } else { e };
        let e = e.key(key.to_owned()).role("button").label(name.to_owned()).focusable(true).focus_ring(2., 5., self.ink);
        let e = if a.word.is_empty() { e.help(name) } else { e };
        if a.off { e.disabled(true).opacity(0.45) } else { e.a11y_selected(a.on).press_on_return().on_press(move |s: &mut S, tx: &mut Tx| act(s, tx)) }
    }
    /// A face `stands` over its foot; on, it rests a pixel over it. Whatever it
    /// is on moves with it.
    pub fn block(&self, face: El, h: f32, stands: f32, on: bool, fill: Color, line: Color) -> El {
        let z = if on { 1. } else { stands };
        let foot = el().absolute(0., 0.).w_full().h(h).fill(self.side).border(2., self.edge).group_border(self.awake);
        let face = face.fill(fill).border(2., line).group_border(self.awake);
        el().press_group().hover_group().h(h).child(foot).child(self.sinks(face.offset(0., -z).offset_motion(self.go(FEEL.release)), z))
    }
    /// Up to four choices seen at once: one block that slides to the chosen.
    pub fn segment<S: 'static>(&self, key: &str, label: &str, words: &[&str], chosen: usize, each: f32, act: impl Fn(&mut S, usize, &mut Tx) + 'static) -> El {
        let k = *self;
        let (w, h, n) = (each * words.len() as f32, 36., words.len());
        let act = std::rc::Rc::new(act);
        let place = move |p: f32| p * each;
        let slip = follow(el().absolute(0., 0.).size(w, h), chosen as f32, (!k.still).then_some(FEEL.register), move |p, s| s.rect([place(p), 0., each, h], k.tone));
        let thumb = follow(el().absolute(0., 0.).size(w, h), chosen as f32, (!k.still).then_some(FEEL.travel), move |p, s| {
            s.rect([place(p), 0., each, h], k.edge).rect([place(p) + 2., 2., each - 4., h - 4.], k.side).rect([place(p), -3., each, h], k.ink)
        });
        let choices = words.iter().enumerate().map(|(i, word)| {
            let (on, act) = (i == chosen, act.clone());
            let color = if on { k.ground } else { k.soft };
            el().key(format!("{key}-{i}"))
                .role("radio")
                .label((*word).to_owned())
                .checked(on)
                .focusable(on || (chosen >= n && i == 0))
                .focus_ring(2., 3., k.ink)
                .hover_group()
                .absolute(place(i as f32), if on { -3. } else { 0. })
                .size(each, h)
                .center()
                .on_press(move |s: &mut S, tx: &mut Tx| act(s, i, tx))
                .child(text(word.to_uppercase()).font(Self::mono(12., 600.).tracking(0.72)).color(color).group_color(if on { k.ground } else { k.ink }))
        });
        let turn = act.clone();
        el().key(key.to_owned()).role("radiogroup").label(label.to_owned()).size(w, h).fill(self.well).border(2., self.edge).children((chosen < n).then_some([slip, thumb]).into_iter().flatten()).children(choices).on_key(move |s: &mut S, ev: &rune::KeyEvent, tx: &mut Tx| {
            let to = match ev.key {
                rune::Key::Right | rune::Key::Down => if chosen < n { (chosen + 1) % n } else { 0 },
                rune::Key::Left | rune::Key::Up => (chosen.min(n) + n - 1) % n,
                _ => return false,
            };
            turn(s, to, tx);
            true
        })
    }
    /// What is on or off, with its word. Its place says it, not only its colour.
    pub fn toggle<S: 'static>(&self, key: &str, label: &str, on: bool, act: impl Fn(&mut S, bool, &mut Tx) + 'static) -> El {
        let k = *self;
        let way = el().size(48., 24.).fill(k.well).border(2., k.edge).group_border(k.awake);
        let ink = follow(el().absolute(0., 0.).size(48., 24.), f32::from(on), (!k.still).then_some(FEEL.register), move |p, s| s.rect([2., 2., (22. * p).max(0.), 20.], k.live));
        let cap = follow(self.sinks(el().absolute(0., 0.).size(48., 24.), 2.), f32::from(on), (!k.still).then_some(FEEL.travel), move |p, s| {
            let x = 24. * p;
            let mut s: Shape = s.rect([x, 0., 24., 24.], k.edge).rect([x + 2., 2., 20., 20.], k.side).rect([x, -3., 24., 24.], k.edge).rect([x + 2., -1., 20., 20.], k.cap);
            for i in 0..3 {
                s = s.rect([x + 8. + i as f32 * 4., 4., 1., 10.], k.edge)
            }
            s
        });
        row()
            .key(key.to_owned())
            .role("switch")
            .label(label.to_owned())
            .checked(on)
            .focusable(true)
            .focus_ring(2., 3., k.ink)
            .press_group()
            .hover_group()
            .items_center()
            .gap(10.)
            .min_h(40.)
            .press_on_return()
            .on_press(move |s: &mut S, tx: &mut Tx| act(s, !on, tx))
            .child(way.child(ink).child(cap))
            .child(text(label.to_owned()).font(Self::mono(12., 600.)).color(k.ink))
    }
    /// A square pad. Its lamp is as long as the hit was hard, from 0 to 1.
    pub fn pad<S: 'static>(&self, key: &str, name: &str, letter: &str, side: f32, hit: f32, chosen: bool, act: impl Fn(&mut S, f32, &mut Tx) + 'static) -> El {
        let lamp = el().absolute(10., 10.).size(20., 5.).fill(self.well).border(1., if chosen { self.ink } else { self.edge }).shape(Shape::new().rect([0., 0., 20. * hit.clamp(0., 1.), 5.], self.tone));
        let face = el()
            .size(side, side)
            .child(lamp)
            .child(text(letter.to_owned()).font(Self::mono(11., 500.)).color(self.soft).absolute(side - 20., 7.))
            .child(text(name.to_owned()).font(Self::mono(14., 600.)).color(self.ink).truncate().w(side - 20.).absolute(10., side - 28.));
        let own = key.to_owned();
        self.block(face, side, 4., false, self.cap, if chosen { self.ink } else { self.edge })
            .size(side, side)
            .key(key.to_owned())
            .role("button")
            .label(name.to_owned())
            .focusable(true)
            .focus_ring(2., 5., self.ink)
            .on_drag(move |s: &mut S, d: &mut rune::Drag, tx: &mut Tx| {
                // struck where it is lower, it is struck harder
                if matches!(d.phase, rune::Phase::Down) {
                    tx.focus(&own, false);
                    act(s, (0.45 + 0.55 * d.y / d.h.max(1.)).clamp(0., 1.), tx)
                }
            })
    }
    /// Whether a part is under a hand now, for a host that draws its own.
    pub fn held(&self, key: &str) -> bool {
        hand::held(key)
    }
}
