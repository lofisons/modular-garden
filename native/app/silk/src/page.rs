//! What a page is made of: a field to write in, a row of a list, a slider that
//! lies, and the colours to choose.
use crate::{Card, FEEL, PALETTES, Range, Silk, clock, follow, hand::{self, Gesture, Travel}};
use rune::{Color, El, Shape, TextEdit, Tx, col, el, row, text, text_input};

/// A song in a list. Nothing here is kept.
#[derive(Copy, Clone, Default)]
pub struct Row<'a> {
    pub number: usize,
    pub name: &'a str,
    pub aside: &'a str,
    pub seconds: f32,
    /// The one that is on, and whether it sounds now.
    pub current: bool,
    pub playing: bool,
}
impl Silk {
    /// One line to write in, `width` wide. `edit` gives the host's own text.
    pub fn field<S: 'static>(&self, key: &str, label: &str, hint: &str, icon: &str, width: f32, now: &TextEdit, edit: impl Fn(&mut S) -> &mut TextEdit + 'static) -> El {
        let sign = !icon.is_empty();
        let room = width - if sign { 46. } else { 24. };
        row()
            .size(width, 36.)
            .items_center()
            .gap(8.)
            .px(10.)
            .fill(self.well)
            .border(2., self.edge)
            .hover_border(self.awake)
            .children(sign.then(|| self.glyph(icon, 16., self.soft)))
            .child(text_input(now, Self::read(14., 500.)).key(key.to_owned()).label(label.to_owned()).single_line().w(room).color(self.ink).placeholder(hint, self.soft).on_edit(edit))
    }
    /// A song: its number, its name and who it is by, how long, and its keys.
    /// Pressed, it does `act`. The one that is on is printed in negative.
    pub fn song<S: 'static>(&self, key: &str, width: f32, r: Row, keys: Vec<El>, act: impl Fn(&mut S, &mut Tx) + 'static) -> El {
        let (fg, soft) = if r.current { (self.ground, self.ground.alpha(0.75)) } else { (self.ink, self.soft) };
        let sign = if r.current { self.glyph(if r.playing { "sound" } else { "pause" }, 18., fg) } else { text(format!("{:02}", r.number)).font(Self::mono(12., 500.)).color(soft) };
        let room = width - 38. - 58. - keys.len() as f32 * 34. - 10.;
        let name = col().w(room).gap(2.).child(text(r.name.to_owned()).font(Self::read(15., 600.)).color(fg).truncate()).children((!r.aside.is_empty()).then(|| text(r.aside.to_owned()).font(Self::read(13., 400.)).color(soft).truncate()));
        let e = row()
            .key(key.to_owned())
            .size(width, 52.)
            .items_center()
            .child(row().w(38.).justify_center().child(sign))
            .child(name)
            .child(row().w(58.).justify_center().child(text(clock(r.seconds)).font(Self::mono(12., 500.)).color(soft)))
            .children(keys)
            .role("button")
            .label(format!("{}, {}", r.name, r.aside))
            .on_press(move |s: &mut S, tx: &mut Tx| act(s, tx));
        if r.current { e.fill(self.ink) } else { e.border_sides([0., 0., 1., 0.], self.hair).hover(self.cap) }
    }
    /// A key in a row: only its sign, `on` a row in negative or not.
    pub fn sign<S: 'static>(&self, key: &str, icon: &str, label: &str, on: bool, act: impl Fn(&mut S, &mut Tx) + 'static) -> El {
        el().key(key.to_owned())
            .size(34., 40.)
            .center()
            .press_group()
            .child(self.sinks(self.glyph(icon, 15., if on { self.ground } else { self.soft }), 2.))
            .role("button")
            .label(label.to_owned())
            .help(label)
            .on_press(move |s: &mut S, tx: &mut Tx| act(s, tx))
    }
    /// A slider that lies: its cap stands over its groove as a fader's does.
    pub fn slide<S: 'static>(&self, key: &str, label: &str, width: f32, r: Range, act: impl Fn(&mut S, Gesture, &mut Tx) + 'static) -> El {
        const CAP: f32 = 22.;
        const TALL: f32 = 32.;
        let k = *self;
        let held = hand::held(key);
        let (way, line, share) = (width - CAP, if held { k.awake } else { k.edge }, r.share(r.value));
        let slow = (!k.still).then_some(FEEL.register);
        let quick = (!k.still && !held).then_some(FEEL.travel);
        let full = || el().absolute(0., 0.).size(width, TALL + 4.);
        let groove = Shape::new().rect([CAP / 2., 14., way, 8.], k.edge).rect([CAP / 2. + 1., 15., way - 2., 6.], k.well);
        let run = follow(full(), share, slow, move |p, s| s.rect([CAP / 2. + 1., 17., way * p, 2.], k.tone));
        let block = move |p: f32, s: Shape, fill: Color, up: f32| s.rect([way * p, 4. - up, CAP, TALL], line).rect([way * p + 2., 6. - up, CAP - 4., TALL - 4.], fill);
        let ghost = follow(full(), share, slow, move |p, s| s.rect([way * p, 0., 4., TALL], k.tone));
        let foot = follow(full(), share, quick, move |p, s| block(p, s, k.side, 0.));
        let cap = follow(self.sinks(full(), 3.), share, quick, move |p, s| {
            let mut s = block(p, s, k.cap, 4.);
            for x in [4., 6., 15., 17.] {
                s = s.rect([way * p + x, 2., 1., TALL - 4.], k.edge)
            }
            s.rect([way * p + CAP / 2. - 1.5, 2., 3., TALL - 4.], k.ink)
        });
        hand::on(el().size(width, TALL + 4.).press_group().hover_group().shape(groove).child(run).child(ghost).child(foot).child(cap), key, label, &r, Travel::Across(CAP / 2.), act).focus_ring(2., 2., self.ink)
    }
    /// Every palette, each printed in its own inks, and the accents of the one
    /// there is. `says` are the words over the accents and over the palettes;
    /// `act` hears the ids of both.
    pub fn colours<S: 'static>(&self, says: (&str, &str), width: f32, palette: &str, accent: &str, act: impl Fn(&mut S, &'static str, &'static str, &mut Tx) + 'static) -> El {
        let act = std::rc::Rc::new(act);
        let now = PALETTES.iter().find(|p| p.id == palette).unwrap_or(&PALETTES[0]);
        let mine = now.accents.iter().find(|a| a.id == accent).unwrap_or(&now.accents[0]);
        let (by_tone, a) = (act.clone(), mine.id);
        let tones: Vec<_> = now.accents.iter().map(|a| (a.id, crate::said(a.name), Some(a.tone))).collect();
        let accents = self.tones("accent", says.0, &tones, now.accents.iter().position(|x| x.id == a).unwrap_or(0), move |s: &mut S, i, tx| by_tone(s, now.id, now.accents[i].id, tx));
        let all: Vec<_> = PALETTES.iter().map(|p| Card { id: p.id, name: crate::said(p.name), ground: p.ground, ink: p.ink, edge: p.edge, tones: p.accents.iter().take(1).map(|a| a.tone).chain(p.channels).collect() }).collect();
        // an accent this palette has not is its first
        let cards = self.cards("palette", says.1, width, &all, now.id, move |s: &mut S, i, tx| act(s, PALETTES[i].id, a, tx));
        col().w(width).gap(10.).child(self.legend(says.0)).child(accents).child(el().h(8.)).child(self.legend(says.1)).child(cards)
    }
}
