// SPDX-License-Identifier: GPL-3.0-only
//! Silk's inks for the instrument. Only this file and parts.rs turn a palette
//! into planes, controls and type; the views name what a thing is, never its
//! pigment. Things have an outline and stand on a foot: nothing is lit, nothing
//! is rounded, and what is on is printed whole. In logical pixels.
use crate::{app::Studio, icons};
use crate::tongue::{Told, text, tr};
use rune::{Align, Anim, Color, El, Tx, Family, Shadow, Shape, TextEdit, TextStyle, canvas, el, text_input};
use silk::{FEEL, GLYPHS, Silk};
use std::cell::Cell;
pub type Rect = [f32; 4];
pub const FIGURES: Family = Family::Named("Geist Mono");
/// How tall a button in a line is, and its words and sign.
pub const HEIGHT: f32 = 30.;
const WORD: f32 = 11.;
const SIGN: f32 = 16.;
thread_local! { static INK: Cell<Color> = const { Cell::new(Color::WHITE) }; }

#[derive(Copy, Clone)]
pub struct Kit {
    pub silk: Silk,
    tracks: [Color; 8],
    pub high: bool,
    pub motion: bool,
    /// The bottom of the window, behind every panel.
    pub base: Color,
    /// The face of a panel.
    pub face: Color,
    pub raised: Color,
    /// The glass a drawing is on, and the well of a field.
    pub screen: Color,
    pub ink: Color,
    pub muted: Color,
    /// A line between things that belong together.
    pub line: Color,
    /// The outline of what is pressed, turned or written in.
    pub edge: Color,
    /// The accent: what the hand sets, the playhead, where one is.
    pub tone: Color,
    pub alert: Color,
    pub caution: Color,
}
#[derive(Copy, Clone, PartialEq)]
pub enum Plane {
    Raised,
    Inset,
    Floating,
}
/// How much a button in a line asks to be seen. One `Primary` a group.
#[derive(Copy, Clone, PartialEq)]
pub enum Look {
    Plain,
    Primary,
    Quiet,
    Lit,
}
/// A little of the ink over whatever is under it, light or dark.
pub fn veil(a: f32) -> Color {
    INK.get().alpha(a)
}
/// What the foot of a standing thing shows: its side, and the line that ends it.
fn foot(side: Color, edge: Color) -> [Shadow; 2] {
    [(3., side), (4.5, edge)].map(|(y, color)| Shadow { y: -y, color, inset: true, ..Shadow::default() })
}
/// Silk mixes in sRGB, as CSS does. Rune's own `mix` is linear, which would
/// turn 5.9 per cent of light into a grey.
pub trait Blend {
    fn blend(self, other: Color, t: f32) -> Color;
}
impl Blend for Color {
    fn blend(self, other: Color, t: f32) -> Color {
        let code = |c: f32| {
            if c <= 0.0031308 {
                c * 12.92
            } else {
                1.055 * c.powf(1. / 2.4) - 0.055
            }
        };
        let mix = |a: f32, b: f32| {
            let (a, b) = (code(a), code(b));
            ((a + (b - a) * t).clamp(0., 1.) * 255.).round() as u8
        };
        Color::srgb_u8(
            mix(self.r, other.r),
            mix(self.g, other.g),
            mix(self.b, other.b),
        )
    }
}
impl Kit {
    /// `high` and `still` are what the system asks for.
    pub fn new(palette: &str, accent: &str, high: bool, still: bool) -> Self {
        let mut silk = Silk::new(palette, accent, still);
        if high {
            silk.edge = silk.ink;
            silk.soft = silk.ink
        }
        INK.set(silk.ink);
        Self {
            silk,
            tracks: silk.channels,
            high,
            motion: !still,
            base: silk.ground,
            face: silk.plate,
            raised: silk.cap,
            screen: silk.well,
            ink: silk.ink,
            muted: silk.soft,
            line: silk.hair,
            edge: silk.edge,
            tone: silk.tone,
            alert: silk.stop,
            caution: silk.channels[3],
        }
    }
    pub fn band(self, i: usize) -> Color {
        self.tracks[i % 8]
    }
    /// The ink that is read over a colour.
    pub fn over(self, c: Color) -> Color {
        let light = |c: Color| 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
        let far = |a: Color| {
            let (a, b) = (light(a) + 0.05, light(c) + 0.05);
            a.max(b) / a.min(b)
        };
        if far(self.base) >= far(self.ink) { self.base } else { self.ink }
    }
    /// `Raised` stands on its foot, `Inset` is a well and `Floating` a sheet.
    pub fn plane(self, e: El, plane: Plane, radius: f32) -> El {
        let e = e.radius(radius).border(2., self.edge);
        match plane {
            Plane::Inset => e.fill(self.screen),
            Plane::Floating => e.fill(self.face),
            Plane::Raised => {
                let [side, line] = foot(self.silk.side, self.edge);
                e.fill(self.raised).box_shadow(line).box_shadow(side)
            }
        }
    }
    pub fn label(self, v: impl Into<String>, r: Rect) -> El {
        label(v, r, 13., 450., self.ink)
    }
    pub fn cap(self, v: impl Into<String>, r: Rect) -> El {
        label(v, r, 12., 450., self.muted)
    }
    pub fn loud(self, v: impl Into<String>, [x, y, w, h]: Rect, size: f32) -> El {
        text(v.into())
            .font(TextStyle::new(size, 620.))
            .color(self.ink)
            .truncate()
            .size(w, h)
            .align_y(Align::Center)
            .absolute(x, y)
    }
    pub fn glyph(self, name: &str, size: f32, color: Color) -> El {
        // Silk's own sign, where it has one.
        let own = match name {
            "record" => "rec",
            "settings" => "gear",
            "left" => "back",
            "right" => "next",
            "down" => "open",
            "up" => "shut",
            "add" => "plus",
            "tick" => "check",
            "pencil" | "edit" => "pen",
            "headphones" => "phones",
            "scissors" => "cut",
            "download" => "out",
            name => name,
        };
        let sign = GLYPHS.iter().find(|g| g.name == own);
        rune::icon(sign.unwrap_or_else(|| icons::find(name)), size).color(color)
    }
    pub fn tap(
        self,
        key: impl Into<String>,
        name: impl Into<String>,
        r: Rect,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        self.live(area(r), key, name, act)
    }
    /// Makes any element a button: name, focus, the press and its release.
    /// What is pressed sinks; the area that takes the pointer stays put.
    pub fn live(
        self,
        e: El,
        key: impl Into<String>,
        name: impl Into<String>,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        self.pressable(e, key, name)
            .press_on_return()
            .on_press(move |s: &mut Studio, tx: &mut Tx| {
                tx.instant();
                act(s, tx)
            })
    }
    /// The look and the manners of a button, for one that says itself what
    /// a press does and whether it moves.
    pub fn pressable(self, e: El, key: impl Into<String>, name: impl Into<String>) -> El {
        let e = e
            .key(key.into())
            .named(name.into())
            .role("button")
            .focusable(true)
            .focus_ring(2., 2., self.ink)
            .hover_motion(Anim::INSTANT, Anim::INSTANT)
            .press_motion(self.silk.go(FEEL.press), self.silk.go(FEEL.release));
        if self.motion { e.press_offset(0., 2.) } else { e }
    }
    pub fn face(self, e: El, fill: Color) -> El {
        self.plane(e, Plane::Raised, 0.)
            .fill(fill)
            .hover_border(self.ink)
            .press_fill(fill.blend(self.ink, 0.12))
            .pb(3.)
            .center()
    }
    /// Printed whole, a pixel over its foot: what is on, and what a group is for.
    fn whole(self, e: El) -> El {
        e.radius(0.).fill(self.ink).border(2., self.ink).hover(self.ink.blend(self.base, 0.12)).center()
    }
    /// A button on its foot. `on` says that what it switches is on: it lies
    /// flat and is printed whole.
    pub fn button(
        self,
        key: impl Into<String>,
        name: impl Into<String>,
        r: Rect,
        on: bool,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        let caption = name.into();
        let e = self.tap(key, spoken(&caption), r, act);
        let (fg, b) = if on { (self.base, self.whole(e).a11y_selected(true)) } else { (self.ink, self.face(e, self.raised)) };
        b.child(self.caption(&caption, r, fg))
    }
    /// The one action a group is for.
    pub fn primary(
        self,
        key: impl Into<String>,
        name: impl Into<String>,
        r: Rect,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        let caption = name.into();
        self.whole(self.tap(key, spoken(&caption), r, act))
            .box_shadow(foot(self.muted.blend(self.base, 0.5), self.base)[0])
            .pb(3.)
            .child(self.caption(&caption, r, self.base))
    }
    /// One of several, on the well they share. The chosen one is raised.
    pub fn segment(
        self,
        key: impl Into<String>,
        name: impl Into<String>,
        r: Rect,
        on: bool,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        let caption = name.into();
        let b = self.tap(key, spoken(&caption), r, act).role("tab").a11y_selected(on);
        let b = if on { self.whole(b) } else { b.hover(veil(0.08)).center() };
        b.child(self.caption(&caption, r, if on { self.base } else { self.muted }))
    }
    /// A button in a line of its own words: as wide as they are.
    pub fn push(
        self,
        key: &str,
        icon: &str,
        caption: &str,
        look: Look,
        off: bool,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        let h = HEIGHT;
        let e = rune::row().h(h).gap(6.).center();
        let e = if caption.is_empty() { e.w(h) } else { e.px(11.) };
        let e = self.pressable(e, key, caption);
        let (e, fg) = match look {
            Look::Plain => (self.face(e, self.raised), self.ink),
            Look::Primary => (self.whole(e), self.base),
            Look::Quiet => (e.hover(veil(0.08)).press_fill(veil(0.04)), self.muted),
            Look::Lit => (self.whole(e).a11y_selected(true), self.base),
        };
        let e = e
            .children((!icon.is_empty()).then(|| self.glyph(icon, SIGN, fg)))
            .children((!caption.is_empty()).then(|| {
                word(caption, WORD, fg)
            }));
        if off {
            e.disabled(true).opacity(0.45)
        } else {
            e.on_press(move |s: &mut Studio, tx: &mut Tx| act(s, tx))
        }
    }
    /// One of a few in a well, as wide as its words.
    pub fn pick(
        self,
        key: &str,
        caption: &str,
        on: bool,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        let e = self
            .pressable(rune::row().h_full().px(12.).center(), key, caption)
            .role("tab")
            .a11y_selected(on)
            .on_press(move |s: &mut Studio, tx: &mut Tx| act(s, tx));
        let e = if on { self.whole(e) } else { e.hover(veil(0.08)) };
        e.child(word(caption, WORD, if on { self.base } else { self.muted }))
    }
    /// A switch, 46 by 26. The block moves; its place says the state.
    pub fn switch(
        self,
        key: impl Into<String>,
        name: impl Into<String>,
        [x, y]: [f32; 2],
        on: bool,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        let track = self
            .plane(area([x, y, 46., 26.]), Plane::Inset, 0.)
            .key(key.into())
            .named(name.into())
            .role("switch")
            .checked(on)
            .focusable(true)
            .focus_ring(2., 2., self.ink)
            .hover_border(self.ink)
            .on_press(move |s: &mut Studio, tx: &mut Tx| act(s, tx));
        let ribs = (0..3).fold(Shape::new(), |s, i| s.rect([8. + i as f32 * 4., 7., 1., 9.], self.edge));
        let thumb = self.plane(area([if on { 21. } else { 0. }, 0., 25., 26.]).key("thumb"), Plane::Raised, 0.);
        let thumb = if self.motion { thumb.motion(FEEL.travel) } else { thumb };
        track.children(on.then(|| area([2., 2., 22., 22.]).fill(self.silk.live))).child(thumb.child(page(ribs, [0., 0., 25., 26.])))
    }
    fn caption(self, name: &str, r: Rect, fg: Color) -> El {
        let glyph = match name {
            "<" => "left",
            ">" => "right",
            "X" => "close",
            _ => "",
        };
        if !glyph.is_empty() {
            return self.glyph(glyph, SIGN, fg);
        }
        // The sign that some words start with is Silk's, not a letter.
        let name = &*tr(name);
        let (sign, rest) = match name.split_once(' ') {
            Some(("+", rest)) => ("add", rest),
            Some(("▶", rest)) => ("play", rest),
            Some(("■", rest)) => ("stop", rest),
            Some(("●", rest)) => ("record", rest),
            Some(("↓", rest)) => ("download", rest),
            _ => ("", name),
        };
        let room = r[2] - 12. - if sign.is_empty() { 0. } else { SIGN + 5. };
        let size = (room / (rest.chars().count().max(1) as f32 * 0.645)).clamp(8.5, WORD);
        rune::row().gap(6.).items_center().children((!sign.is_empty()).then(|| self.glyph(sign, 14., fg))).child(word(rest, size, fg))
    }
    /// The word over a control.
    pub fn legend(self, v: &str, size: f32) -> El {
        rune::text(tr(v).to_uppercase()).font(Silk::mono(size, 600.).tracking(size * 0.06)).color(self.muted).truncate()
    }
    /// Paragraphs for a box: they wrap, and keep their reading height.
    pub fn story(self, v: impl Into<String>, [x, y, w, h]: Rect, size: f32) -> El {
        area([x, y, w, h]).clip_rounded(0.).child(
            text(v.into())
                .font(TextStyle::new(size, 420.).lh(size * 1.5))
                .color(self.muted)
                .wrap()
                .w(w),
        )
    }
    /// A meter's well and how much of it is lit, on one clock with the rest.
    pub fn meter(self, r: Rect, amount: f32, upright: bool, key: String) -> El {
        let amount = amount.clamp(0., 1.);
        let lit = if amount >= 0.9999 { self.alert } else { self.silk.live };
        let [_, _, w, h] = r;
        area(r)
            .fill(self.line)
            .child(
                if upright {
                    area([0., h * (1. - amount), w, h * amount])
                } else {
                    area([0., 0., w * amount, h])
                }
                .key(key)
                .fill(lit),
            )
    }
    pub fn field(
        self,
        key: &'static str,
        edit: &TextEdit,
        hint: &str,
        r: Rect,
        get: fn(&mut Studio) -> &mut TextEdit,
    ) -> El {
        let input = text_input(edit, TextStyle::new(13., 450.))
            .key(key)
            .named(hint.to_owned())
            .single_line()
            .px(10.)
            .align_y(Align::Center)
            .color(self.ink)
            .placeholder(tr(hint), self.muted)
            .on_edit(get)
            .size(r[2], r[3]);
        self.plane(input, Plane::Inset, 0.)
            .focus_border(self.tone)
            .absolute(r[0], r[1])
    }
}
/// A word on a key. Chords keep their letters: Dm7 is not DM7.
fn word(v: &str, size: f32, c: Color) -> El {
    let v = if is_chord(v) { v.to_owned() } else { tr(v).to_uppercase() };
    rune::text(v).font(Silk::mono(size, 600.).tracking(0.3)).color(c).truncate()
}
fn is_chord(v: &str) -> bool {
    let Some(rest) = v.strip_prefix(|c| ('A'..='G').contains(&c)) else { return false };
    let rest = rest.trim_start_matches(['♯', '♭', '#']);
    let rest = ["maj", "min", "dim", "sus", "add", "aug", "m"].iter().find_map(|k| rest.strip_prefix(k)).unwrap_or(rest);
    !rest.starts_with(|c: char| c.is_lowercase() || c == ' ')
}
/// Icons that stand for words keep the words for whoever listens.
fn spoken(caption: &str) -> String {
    match caption {
        "<" => "Anterior",
        ">" => "Siguiente",
        "X" => "Cerrar",
        _ => caption.strip_prefix("+ ").unwrap_or(caption),
    }
    .to_owned()
}
pub fn area([x, y, w, h]: Rect) -> El {
    el().size(w.max(0.), h.max(0.)).absolute(x, y)
}
pub fn label(v: impl Into<String>, r: Rect, size: f32, weight: f32, c: Color) -> El {
    text(v.into())
        .font(TextStyle::new(
            size.max(11.),
            weight.clamp(420., 640.),
        ))
        .color(c)
        .truncate()
        .size(r[2].max(0.), r[3])
        .align_y(Align::Center)
        .absolute(r[0], r[1])
}
pub fn figure(v: impl Into<String>, r: Rect, size: f32, c: Color) -> El {
    text(v.into())
        .font(TextStyle::new(size, 480.).family(FIGURES))
        .color(c)
        .truncate()
        .size(r[2].max(0.), r[3])
        .align_y(Align::Center)
        .absolute(r[0], r[1])
}
pub fn arc(x: f32, y: f32, r: f32, a: f32, b: f32, steps: usize) -> Vec<[f32; 2]> {
    (0..=steps)
        .map(|i| {
            let theta = (a + (b - a) * i as f32 / steps as f32).to_radians();
            [x + r * theta.cos(), y + r * theta.sin()]
        })
        .collect()
}
pub fn page(s: Shape, r: Rect) -> El {
    canvas(s.view_box(r[2], r[3]))
        .size(r[2], r[3])
        .absolute(r[0], r[1])
}

/// The grain of the paper, for who wants it: still, and over everything.
fn tooth() -> rune::Pixels {
    const N: usize = 256;
    let mut seed = 0xa26114c7u32;
    let mut tile = Vec::with_capacity(N * N * 4);
    for _ in 0..N * N {
        seed ^= seed << 13;
        seed ^= seed >> 17;
        seed ^= seed << 5;
        let v = (seed >> 9) as u8;
        tile.extend_from_slice(&[v, v, v, 255]);
    }
    rune::Pixels::from_rgba(N as u32, N as u32, tile)
}
thread_local! { static TOOTH: rune::Pixels = tooth(); }
pub fn grain(k: Kit, w: f32, h: f32) -> Option<El> {
    (!k.high).then(|| {
        TOOTH.with(|tile| {
            area([0., 0., w, h])
                .key("grain")
                .a11y_hidden()
                .pixels_wrap(tile, [0., 0., 256., 256.], rune::PixelsWrap::Repeat)
                .opacity(if k.silk.dark { 0.045 } else { 0.07 })
        })
    })
}
