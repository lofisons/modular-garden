// SPDX-License-Identifier: GPL-3.0-only
//! Kinu in Rune. Only this file turns Kinu's tokens (kinu.rs) into planes,
//! controls and type; the views name what a thing is, never its pigment.
//! Light comes from above: raised planes catch it on their top edge, inset
//! ones fall into shade. Everything is in logical pixels.
use crate::{app::Studio, icons, kinu};
use rune::{
    Align, Anim, Color, El, Tx, Curve, Easing, Family, Shadow, Shape, Spring, TextEdit, TextStyle,
    canvas, el, text, text_input,
};
pub type Rect = [f32; 4];
pub const FIGURES: Family = Family::Named("Geist Mono");

#[derive(Copy, Clone)]
pub struct Kit {
    tracks: [Color; 9],
    pub high: bool,
    pub motion: bool,
    warm: bool,
    grain: f32,
    shine: f32,
    shade: f32,
    /// The bottom of the window, behind every panel.
    pub base: Color,
    /// The face of a panel.
    pub face: Color,
    pub raised: Color,
    pub inset: Color,
    /// The glass a drawing is on, and the well of a field.
    pub screen: Color,
    pub floating: Color,
    pub ink: Color,
    pub muted: Color,
    pub light: Color,
    /// A line between things that belong together.
    pub line: Color,
    /// The edge of a control that has nothing else to show where it ends.
    pub edge: Color,
    /// The palette's own signal: focus, the playhead, what is lit.
    pub tone: Color,
    pub accent: Color,
    pub on_accent: Color,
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
fn black(a: f32) -> Color {
    Color::srgb(0).alpha(a)
}
pub fn white(a: f32) -> Color {
    Color::srgb(0xffffff).alpha(a)
}
fn cast(y: f32, blur: f32, color: Color, inset: bool) -> Shadow {
    Shadow {
        y,
        blur,
        color,
        inset,
        ..Shadow::default()
    }
}
fn ring(spread: f32, color: Color, inset: bool) -> Shadow {
    Shadow {
        spread,
        color,
        inset,
        ..Shadow::default()
    }
}
/// Kinu mixes in sRGB, as CSS does. Rune's own `mix` is linear, which would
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
    /// `high` and `still` are what the system asks for; the person's own
    /// choice can add to them, never take them away.
    pub fn new(finish: &str, high: bool, still: bool) -> Self {
        let all = kinu::palettes();
        let p = all.iter().find(|p| finish == p.id).unwrap_or(&all[0]);
        let (mint, lilac, amber) = (kinu::signal_mint(), kinu::signal_lilac(), kinu::signal_amber());
        let (peach, ice) = (kinu::signal_peach(), kinu::signal_ice());
        Self {
            // Five signals over nine strips. Alert is kept for what went wrong.
            tracks: [
                peach,
                ice,
                lilac,
                mint,
                amber,
                peach.blend(lilac, 0.5),
                mint.blend(ice, 0.5),
                amber.blend(mint, 0.5),
                ice.blend(lilac, 0.5),
            ],
            high,
            motion: !still,
            warm: p.id == "warm",
            grain: if high {
                kinu::HIGH_GRAIN
            } else {
                p.grain
            },
            shine: p.shine,
            shade: p.shade * kinu::SHADOW,
            base: p.base,
            face: p.face,
            raised: p.face.blend(p.light, kinu::RAISED),
            inset: p.face.blend(black(1.), kinu::INSET),
            screen: p.screen,
            floating: p.face.blend(p.light, kinu::FLOATING),
            ink: if high { kinu::high_ink() } else { p.ink },
            muted: if high { kinu::high_mute() } else { p.mute },
            light: p.light,
            line: if high {
                kinu::high_divider()
            } else {
                kinu::feedback_divider()
            },
            edge: if high {
                kinu::high_edge()
            } else {
                kinu::feedback_edge()
            },
            tone: p.tone,
            accent: p.accent,
            on_accent: kinu::feedback_on_accent(),
            alert: kinu::feedback_critical(),
            caution: kinu::feedback_caution(),
        }
    }
    /// Orchid is a warm finish: its pads are of clay.
    pub fn is_warm(self) -> bool {
        self.warm
    }
    pub fn band(self, i: usize) -> Color {
        self.tracks[i % 9]
    }
    pub fn ease(self, seconds: f32) -> Anim {
        if self.motion {
            let [a, b, c, d] = kinu::EASE_FEEDBACK;
            Curve::Tween {
                duration: seconds,
                easing: Easing::cubic(a, b, c, d),
            }
            .into()
        } else {
            Anim::INSTANT
        }
    }
    /// Kinu's three planes over a face: `raised`, `inset` and `floating`.
    pub fn plane(self, e: El, plane: Plane, radius: f32) -> El {
        let (rim, drop) = (self.light.alpha(self.shine), black(self.shade));
        let e = e.radius(radius);
        let e = match plane {
            Plane::Inset => e
                .fill(self.inset)
                .box_shadow(cast(1., 3., drop, true))
                .box_shadow(cast(0.5, 0., rim, false)),
            _ => {
                let [low, high] = if plane == Plane::Raised {
                    [kinu::ELEVATION[0], kinu::ELEVATION[1]]
                } else {
                    [kinu::ELEVATION[2], kinu::ELEVATION[3]]
                };
                e.fill(if plane == Plane::Raised {
                    self.raised
                } else {
                    self.floating
                })
                .box_shadow(cast(1., 0., rim, true))
                .box_shadow(ring(0.5, white(0.078), false))
                .box_shadow(cast(low.0, low.1, drop, false))
                .box_shadow(cast(high.0, high.1, drop, false))
            }
        };
        if self.high {
            e.border(1., self.edge)
        } else {
            e
        }
    }
    pub fn label(self, v: impl Into<String>, r: Rect) -> El {
        label(v, r, kinu::TEXT_LABEL, 450., self.ink)
    }
    pub fn cap(self, v: impl Into<String>, r: Rect) -> El {
        label(v, r, kinu::TEXT_CAPTION, 450., self.muted)
    }
    pub fn loud(self, v: impl Into<String>, [x, y, w, h]: Rect, size: f32) -> El {
        text(v.into())
            .font(TextStyle::new(size, kinu::WEIGHT_TITLE).tracking(-0.025 * size))
            .color(self.ink)
            .truncate()
            .size(w, h)
            .align_y(Align::Center)
            .absolute(x, y)
    }
    pub fn glyph(self, name: &str, size: f32, color: Color) -> El {
        rune::icon(icons::find(name), size).color(color)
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
            .label(name.into())
            .role("button")
            .focusable(true)
            .focus_ring(kinu::STROKE_FOCUS, 1., self.tone)
            .radius(kinu::RADIUS_FIELD)
            .hover_motion(self.ease(kinu::MOTION_EDGE), self.ease(kinu::MOTION_FILL))
            .press_motion(self.ease(kinu::MOTION_PRESS), self.ease(kinu::MOTION_RELEASE));
        if self.motion {
            e.press_scale(0.98).press_offset(0., 1.)
        } else {
            e
        }
    }
    pub fn face(self, e: El, fill: Color, h: f32) -> El {
        self.plane(e, Plane::Raised, corner(h))
            .fill(fill)
            .gradient(white(0.035), white(0.))
            .hover(fill.blend(white(1.), 0.09))
            .press_fill(fill.blend(black(1.), 0.18))
            .center()
    }
    /// A raised button. `on` says that what it switches is on: it stays down
    /// and lit, so colour is never the only sign.
    pub fn button(
        self,
        key: impl Into<String>,
        name: impl Into<String>,
        r: Rect,
        on: bool,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        let caption = name.into();
        let (fg, b) = if on {
            let e = self
                .plane(
                    self.tap(key, spoken(&caption), r, act),
                    Plane::Inset,
                    corner(r[3]),
                )
                .fill(self.inset.blend(self.tone, 0.16))
                .hover(self.inset.blend(self.tone, 0.23))
                .box_shadow(ring(1., self.tone.alpha(0.55), true))
                .a11y_selected(true)
                .center();
            (self.tone.blend(self.ink, 0.35), e)
        } else {
            let e = self.tap(key, spoken(&caption), r, act);
            (self.ink, self.face(e, self.raised, r[3]))
        };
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
        self.face(self.tap(key, spoken(&caption), r, act), self.accent, r[3])
            .child(self.caption(&caption, r, self.on_accent))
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
        let b = if on {
            self.face(b, self.raised, r[3])
        } else {
            b.radius(corner(r[3])).hover(white(0.05)).center()
        };
        b.child(self.caption(&caption, r, if on { self.ink } else { self.muted }))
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
        let h = kinu::COMPACT_HEIGHT;
        let e = rune::row().h(h).gap(6.).center();
        let e = if caption.is_empty() { e.w(h) } else { e.px(11.) };
        let e = self.pressable(e, key, caption);
        let (e, fg) = match look {
            Look::Plain => (self.face(e, self.raised, h), self.ink),
            Look::Primary => (self.face(e, self.accent, h), self.on_accent),
            Look::Quiet => (
                e.hover(white(0.07)).press_fill(white(0.03)),
                self.muted.blend(self.ink, 0.45),
            ),
            Look::Lit => (
                self.plane(e, Plane::Inset, corner(h))
                    .fill(self.inset.blend(self.tone, 0.16))
                    .box_shadow(ring(1., self.tone.alpha(0.55), true))
                    .a11y_selected(true),
                self.tone.blend(self.ink, 0.35),
            ),
        };
        let e = e
            .children((!icon.is_empty()).then(|| self.glyph(icon, kinu::COMPACT_ICON, fg)))
            .children((!caption.is_empty()).then(|| {
                text(caption.to_owned())
                    .color(fg)
                    .font(TextStyle::new(kinu::COMPACT_TEXT, kinu::WEIGHT_LABEL))
                    .truncate()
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
        let e = if on {
            self.face(e, self.raised, 26.)
        } else {
            e.radius(6.).hover(white(0.05))
        };
        e.child(
            text(caption.to_owned())
                .color(if on { self.ink } else { self.muted })
                .font(TextStyle::new(kinu::TEXT_CAPTION, kinu::WEIGHT_LABEL)),
        )
    }
    /// A switch, 46 by 26. The thumb moves; its place says the state.
    pub fn switch(
        self,
        key: impl Into<String>,
        name: impl Into<String>,
        [x, y]: [f32; 2],
        on: bool,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        let track = self
            .plane(area([x, y, 46., 26.]), Plane::Inset, 13.)
            .key(key.into())
            .label(name.into())
            .role("switch")
            .checked(on)
            .focusable(true)
            .focus_ring(kinu::STROKE_FOCUS, 2., self.tone)
            .motion_of(self)
            .on_press(move |s: &mut Studio, tx: &mut Tx| act(s, tx));
        let track = if on {
            track.fill(self.accent).hover(self.accent.blend(white(1.), 0.1))
        } else {
            track.hover(self.inset.blend(white(1.), 0.06))
        };
        track.child(
            self.plane(
                area([if on { 23. } else { 3. }, 3., 20., 20.]).key("thumb"),
                Plane::Raised,
                10.,
            )
            .fill(if on { self.on_accent } else { self.muted }),
        )
    }
    fn caption(self, name: &str, r: Rect, fg: Color) -> El {
        let size = if r[3] < 28. {
            kinu::TEXT_CAPTION
        } else {
            kinu::COMPACT_TEXT
        };
        let glyph = match name {
            "<" => "left",
            ">" => "right",
            "X" => "close",
            _ => "",
        };
        if !glyph.is_empty() {
            return self.glyph(glyph, kinu::COMPACT_ICON, fg);
        }
        let line = |v: &str| {
            text(v.to_owned())
                .color(fg)
                .font(TextStyle::new(size, kinu::WEIGHT_LABEL))
                .truncate()
        };
        if let Some(rest) = name.strip_prefix("+ ") {
            rune::row()
                .gap(5.)
                .items_center()
                .child(self.glyph("add", size + 1., fg))
                .child(line(rest))
        } else {
            line(name)
        }
    }
    /// Paragraphs for a box: they wrap, and keep Kinu's reading height.
    pub fn story(self, v: impl Into<String>, [x, y, w, h]: Rect, size: f32) -> El {
        area([x, y, w, h]).clip_rounded(0.).child(
            text(v.into())
                .font(TextStyle::new(size, kinu::WEIGHT_BODY).lh(size * kinu::LEADING_BODY))
                .color(self.muted)
                .wrap()
                .w(w),
        )
    }
    /// A meter's well and how much of it is lit, on one clock with the rest.
    pub fn meter(self, r: Rect, amount: f32, upright: bool, key: String) -> El {
        let amount = amount.clamp(0., 1.);
        let lit = if amount >= 0.9999 { self.alert } else { self.tone };
        let [_, _, w, h] = r;
        area(r)
            .radius(w.min(h) / 2.)
            .clip_rounded(w.min(h) / 2.)
            .fill(black(0.55))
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
        let input = text_input(edit, TextStyle::new(kinu::COMPACT_TEXT, 450.))
            .key(key)
            .label(hint.to_owned())
            .single_line()
            .px(10.)
            .align_y(Align::Center)
            .color(self.ink)
            .placeholder(hint.to_owned(), self.muted)
            .on_edit(get)
            .size(r[2], r[3]);
        self.plane(input, Plane::Inset, corner(r[3]))
            .border(1., if self.high { self.edge } else { white(0.09) })
            .focus_border(self.tone)
            .focus_ring(1., 0., self.tone)
            .absolute(r[0], r[1])
    }
}
trait Moving {
    fn motion_of(self, k: Kit) -> Self;
}
impl Moving for El {
    fn motion_of(self, k: Kit) -> El {
        if k.motion {
            self.motion(Spring::from_omega_zeta(
                kinu::SPRING_OMEGA,
                kinu::SPRING_ZETA,
            ))
        } else {
            self
        }
    }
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
pub fn corner(h: f32) -> f32 {
    if h < 28. {
        6.
    } else if h < kinu::NORMAL_HEIGHT {
        kinu::COMPACT_RADIUS
    } else {
        kinu::NORMAL_RADIUS
    }
}
pub fn area([x, y, w, h]: Rect) -> El {
    el().size(w.max(0.), h.max(0.)).absolute(x, y)
}
pub fn label(v: impl Into<String>, r: Rect, size: f32, weight: f32, c: Color) -> El {
    text(v.into())
        .font(TextStyle::new(
            size.max(kinu::TEXT_SCALE),
            weight.clamp(kinu::WEIGHT_BODY, kinu::WEIGHT_CONTROL),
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

/// Kinu's grain: a neutral, still tooth over every plane.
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
    (k.grain > 0.).then(|| {
        TOOTH.with(|tile| {
            area([0., 0., w, h])
                .key("grain")
                .a11y_hidden()
                .pixels_wrap(tile, [0., 0., 256., 256.], rune::PixelsWrap::Repeat)
                .opacity(k.grain * 0.3)
        })
    })
}
