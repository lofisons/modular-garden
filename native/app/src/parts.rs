// SPDX-License-Identifier: GPL-3.0-only
//! Kinu's machined parts (kit/audio) and its one way to choose from a list.
//! The parts are Kinu's own renders, written by native/kinu/art.py; the light
//! on them comes from above, as it does on every plane.
use crate::{app::*, controls::{self, Range}, kinu, kit::*};
use rune::{
    Align, Color, Cursor, El, Tx, Key, KeyEvent, Pixels, ScrollSpec, Shadow, Side,
    TextStyle, col, el, row, text,
};
use std::{cell::RefCell, collections::HashMap, rc::Rc};

fn source(name: &str) -> &'static [u8] {
    macro_rules! parts {
        ($($name:literal),*) => {
            match name { $($name => include_bytes!(concat!("../assets/kinu/", $name, ".png")),)*
                _ => panic!("no part called {name}") }
        };
    }
    parts!(
        "bolt", "bolt-turned", "cap-satin", "cap-metal", "cap-knurl", "fader-metal", "fader-lacquer", "fader-lead",
        "seat", "pad-mist", "pad-clay", "jack", "slider", "key-off", "key-on", "step", "pad", "natural", "sharp", "ivory", "ebony", "vu"
    )
}
pub fn art(name: &'static str) -> Pixels {
    thread_local! { static ART: RefCell<HashMap<&'static str, Pixels>> = RefCell::default(); }
    ART.with(|all| {
        all.borrow_mut()
            .entry(name)
            .or_insert_with(|| {
                let (w, h, rgba) = rune_image::png_rgba_bytes(source(name)).expect(name);
                Pixels::from_rgba(w, h, rgba)
            })
            .clone()
    })
}
pub fn part(name: &'static str, r: Rect) -> El {
    area(r).pixels(&art(name)).a11y_hidden()
}
pub fn drop(y: f32, blur: f32, a: f32) -> Shadow {
    Shadow { y, blur, color: Color::srgb(0).alpha(a), ..Shadow::default() }
}
pub fn sunk(y: f32, blur: f32, a: f32) -> Shadow {
    Shadow { inset: true, ..drop(y, blur, a) }
}
pub fn shine(y: f32, a: f32, inset: bool) -> Shadow {
    Shadow { y, color: white(a), inset, ..Shadow::default() }
}

// ---- one choice from a list -------------------------------------------------

#[derive(Clone, Default)]
pub struct Item {
    pub name: String,
    pub note: String,
    pub icon: &'static str,
    pub on: bool,
    pub off: bool,
    pub head: bool,
    pub dot: Option<Color>,
}
impl Item {
    pub fn new(name: impl Into<String>) -> Self {
        Self { name: name.into(), ..Self::default() }
    }
    pub fn head(name: impl Into<String>) -> Self {
        Self { name: name.into(), head: true, ..Self::default() }
    }
    pub fn note(mut self, note: impl Into<String>) -> Self {
        self.note = note.into();
        self
    }
    pub fn icon(mut self, icon: &'static str) -> Self {
        self.icon = icon;
        self
    }
    pub fn on(mut self, on: bool) -> Self {
        self.on = on;
        self
    }
    pub fn off(mut self, off: bool) -> Self {
        self.off = off;
        self
    }
    pub fn dot(mut self, c: Color) -> Self {
        self.dot = Some(c);
        self
    }
}
type Choose = Rc<dyn Fn(&mut Studio, &mut Tx, usize)>;
/// The list that is open. There is never more than one.
pub struct Menu {
    pub key: String,
    at: Option<[f32; 2]>,
    pub items: Vec<Item>,
    act: Choose,
    pick: usize,
    query: String,
    wide: f32,
}
impl Menu {
    pub fn new(
        key: impl Into<String>,
        items: Vec<Item>,
        act: impl Fn(&mut Studio, &mut Tx, usize) + 'static,
    ) -> Self {
        let pick = items
            .iter()
            .position(|i| i.on && !i.off)
            .or_else(|| items.iter().position(|i| !i.head && !i.off))
            .unwrap_or(0);
        Self { key: key.into(), at: None, items, act: Rc::new(act), pick, query: String::new(), wide: 0. }
    }
    /// Where the pointer is, in the window's points: a context menu.
    pub fn at(mut self, x: f32, y: f32) -> Self {
        self.at = Some([x, y]);
        self
    }
    pub fn wide(mut self, w: f32) -> Self {
        self.wide = w;
        self
    }
    fn seen(&self) -> Vec<usize> {
        let q = self.query.to_lowercase();
        (0..self.items.len())
            .filter(|&i| {
                let m = &self.items[i];
                q.is_empty() || !m.head && format!("{} {}", m.name, m.note).to_lowercase().contains(&q)
            })
            .collect()
    }
}
impl Studio {
    pub fn choose(&mut self, i: usize, tx: &mut Tx) {
        if let Some(m) = self.menu.take() {
            let key = m.key.clone();
            tx.focus(&key, false);
            (m.act)(self, tx, i)
        }
    }
    /// The open list takes every key: arrows, Enter, Escape and letters.
    pub fn menu_key(&mut self, ev: &KeyEvent, tx: &mut Tx) -> bool {
        let Some(m) = &mut self.menu else { return false };
        tx.instant();
        let seen: Vec<_> = m.seen().into_iter().filter(|&i| !m.items[i].head && !m.items[i].off).collect();
        let here = seen.iter().position(|&i| i == m.pick);
        let mut go = |to: usize| {
            if let Some(&i) = seen.get(to) {
                m.pick = i;
                tx.scroll_into_view(format!("menu-{i}"))
            }
        };
        match &ev.key {
            Key::Escape | Key::Tab => {
                let key = m.key.clone();
                self.menu = None;
                tx.focus(key, false)
            }
            Key::Down => go(here.map_or(0, |i| (i + 1) % seen.len().max(1))),
            Key::Up => go(here.map_or(0, |i| (i + seen.len().max(1) - 1) % seen.len().max(1))),
            Key::Home => go(0),
            Key::End => go(seen.len().saturating_sub(1)),
            Key::Enter => {
                if here.is_some() {
                    let i = m.pick;
                    self.choose(i, tx)
                }
            }
            Key::Text(t) if t == " " && m.query.is_empty() => {
                if here.is_some() {
                    let i = m.pick;
                    self.choose(i, tx)
                }
            }
            Key::Backspace => {
                m.query.pop();
            }
            Key::Text(t) if !ev.mods.cmd && !ev.mods.alt => {
                m.query.push_str(t);
                if let Some(i) = m.seen().into_iter().find(|&i| !m.items[i].head && !m.items[i].off) {
                    m.pick = i
                }
            }
            _ => (),
        }
        true
    }
}
pub fn menu(s: &Studio, k: Kit) -> Option<El> {
    let m = s.menu.as_ref()?;
    let seen = m.seen();
    let marks = m.items.iter().any(|i| i.on);
    let icons = m.items.iter().any(|i| !i.icon.is_empty() || i.dot.is_some());
    let mut b = col().px(5.).py(5.).w_full();
    let mut tall = 10f32;
    if !m.query.is_empty() {
        tall += 32.;
        b = b.child(
            row()
                .h(32.)
                .px(8.)
                .gap(7.)
                .items_center()
                .child(k.glyph("search", 14., k.muted))
                .child(words(m.query.clone(), 13., 450., k.ink)),
        )
    }
    for &i in &seen {
        let item = &m.items[i];
        if item.head {
            // A head without words is a line between groups.
            let bare = item.name.is_empty();
            tall += if bare { 9. } else { 26. };
            b = b.child(if bare {
                el().h(9.).w_full().px(6.).child(el().h(1.).w_full().fill(k.line))
            } else {
                row().h(26.).px(9.).items_center().child(words(item.name.clone(), 12., 480., k.muted))
            });
            continue;
        }
        tall += 30.;
        let ink = if item.off { k.muted } else { k.ink };
        let mut line = row()
            .key(format!("menu-{i}"))
            .role("menuitemradio")
            .label(item.name.clone())
            .checked(item.on)
            .h(30.)
            .w_full()
            .px(9.)
            .gap(9.)
            .radius(7.)
            .items_center()
            .fill(white(if m.pick == i && !item.off { 0.1 } else { 0. }));
        if item.off {
            line = line.opacity(0.45)
        } else {
            line = line
                .on_pointer_move_local(move |s: &mut Studio, _, tx| {
                    if let Some(m) = &mut s.menu
                        && m.pick != i
                    {
                        m.pick = i;
                        tx.instant()
                    }
                })
                .on_press(move |s: &mut Studio, tx: &mut Tx| {
                    tx.instant();
                    s.choose(i, tx)
                })
        }
        // One column says what it is; where there is nothing to say, a tick.
        let tick = || el().size(16., 16.).center().children(item.on.then(|| k.glyph("tick", 14., k.tone)));
        let bare = item.icon.is_empty() && item.dot.is_none();
        if marks && bare {
            line = line.child(tick())
        } else if icons {
            line = line.child(match item.dot {
                Some(c) => el().size(16., 16.).center().child(el().size(9., 9.).radius(4.5).fill(c)),
                None if item.icon.is_empty() => el().size(16., 16.),
                None => el().size(16., 16.).child(k.glyph(item.icon, 16., k.muted.blend(k.ink, 0.5))),
            })
        }
        line = line.child(words(item.name.clone(), 13., 460., ink).truncate().shrink().grow(1.));
        if !item.note.is_empty() {
            line = line.child(
                text(item.note.clone())
                    .font(TextStyle::new(11., 450.).family(FIGURES))
                    .color(k.muted)
                    .truncate(),
            )
        }
        if item.on && !bare {
            line = line.child(tick())
        }
        b = b.child(line)
    }
    if seen.is_empty() {
        tall += 34.;
        b = b.child(row().h(34.).px(9.).items_center().child(words("Nada con ese nombre", 13., 450., k.muted)))
    }
    let widest = m
        .items
        .iter()
        .map(|i| i.name.chars().count() as f32 * 6.9 + i.note.chars().count() as f32 * 6.8 + if i.note.is_empty() { 0. } else { 14. })
        .fold(0., f32::max);
    let wide = (widest + 40. + if marks || icons { 25. } else { 0. } + if marks && icons { 25. } else { 0. }).clamp(m.wide.max(150.), 380f32.max(m.wide));
    let most = 382f32;
    let list = k
        .plane(el().w(wide).h(tall.min(most)), Plane::Floating, kinu::RADIUS_GROUP)
        .key("menu")
        .role("menu")
        .label("Opciones")

        .child(
            col()
                .key("menu-list")
                .size(wide, tall.min(most))
                .scroll(ScrollSpec::default())
                .scroll_edge_fade(10.)
                .child(b.h(tall).min_h(tall)),
        );
    let e = el().modal_tx(true, |s: &mut Studio, tx: &mut Tx| {
        s.menu = None;
        tx.instant()
    })
    // The focus stays on what opened the list, so its keys are asked for here.
    .key_layer(|s: &mut Studio, ev, tx| s.menu_key(ev, tx));
    let e = match m.at {
        Some([x, y]) => e.anchored_rect([x, y, 1., 1.], Side::Bottom, Align::Start, 2.),
        None => e.anchored(m.key.clone(), Side::Bottom, Align::Start, 5.),
    };
    Some(e.key("menu-place").child(list))
}
pub fn words(v: impl Into<String>, size: f32, weight: f32, c: Color) -> El {
    text(v.into()).font(TextStyle::new(size, weight)).color(c)
}

impl Kit {
    /// Kinu's select: a dark well that says what is chosen, and opens a list.
    pub fn select(
        self,
        key: impl Into<String>,
        name: &str,
        value: impl Into<String>,
        r: Rect,
        items: impl Fn(&Studio) -> Vec<Item> + 'static,
        act: impl Fn(&mut Studio, &mut Tx, usize) + 'static,
    ) -> El {
        self.select_with(key, name, value, r, None, items, act)
    }
    pub fn select_with(
        self,
        key: impl Into<String>,
        name: &str,
        value: impl Into<String>,
        r: Rect,
        lead: Option<El>,
        items: impl Fn(&Studio) -> Vec<Item> + 'static,
        act: impl Fn(&mut Studio, &mut Tx, usize) + 'static,
    ) -> El {
        let (key, value) = (key.into(), value.into());
        let act = Rc::new(act);
        let anchor = key.clone();
        let wide = r[2];
        let e = self
            .pressable(area(r), key, format!("{name} · {value}"))
            .role("combobox")
            .on_press(move |s: &mut Studio, tx: &mut Tx| {
                tx.instant();
                let act = act.clone();
                let list = items(s);
                s.menu = Some(Menu::new(anchor.clone(), list, move |s, tx, i| act(s, tx, i)).wide(wide))
            });
        let small = r[3] < 32.;
        self.plane(e, Plane::Inset, corner(r[3]))
            .fill(self.screen)
            .border(1., if self.high { self.edge } else { white(0.1) })
            .hover(self.screen.blend(white(1.), 0.05))
            .child(
                row()
                    .size(r[2], r[3])
                    .pl(if r[2] < 84. { 7. } else if small { 8. } else { 10. })
                    .pr(if r[2] < 84. { 4. } else if small { 5. } else { 7. })
                    .gap(if r[2] < 84. { 2. } else { 6. })
                    .items_center()
                    .children(lead)
                    .child(
                        words(value, if small { 12. } else { 13. }, 480., self.ink)
                            .truncate()
                            .shrink()
                            .grow(1.),
                    )
                    .child(self.glyph("down", 13., self.muted)),
            )
    }
    /// A moulded key with a lamp in it: mute, solo, dim.
    pub fn hard(
        self,
        key: impl Into<String>,
        caption: &str,
        name: impl Into<String>,
        [x, y, w, _]: Rect,
        on: bool,
        light: Color,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        let name = name.into();
        let e = self
            .tap(key, name.clone(), [x, y, w, w], act)
            .help(name)
            .role("switch")
            .checked(on)
            .radius(w * 0.22)
            .pixels(&art(if on { "key-on" } else { "key-off" }));
        let e = if on {
            e.box_shadow(Shadow { blur: 8., color: light.alpha(0.25), ..Shadow::default() })
        } else {
            e
        };
        let inset = w * 0.09;
        let lamp = area([inset, inset, w - 2. * inset, w - 2. * inset]).radius(w * 0.13);
        let lamp = if on {
            lamp.fill(light)
                .gradient(white(0.13), white(0.))
                .opacity(0.94)
                .box_shadow(shine(1., 0.6, true))
        } else {
            lamp.fill(Color::srgb(0x0d0e13).alpha(0.38))
        };
        e.child(lamp)
            .children(on.then(|| {
                area([w * 0.38, w * 0.81, w * 0.24, 2.]).radius(1.).fill(Color::srgb(0x180c06).alpha(0.5))
            }))
            .child(
                area([0., 0., w, w]).center().child(words(
                    caption,
                    if caption.chars().count() > 2 { 11. } else { (w * 0.35).clamp(11., 13.) },
                    590.,
                    if on { Color::srgb(0x1a1511) } else { white(0.96) },
                )),
            )
    }
    /// A module of the rack: its face, its bolts and its name.
    pub fn rack(self, r: Rect, title: &str) -> El {
        let [_, _, w, h] = r;
        let e = area(r)
            .radius(14.)
            .clip_rounded(14.)
            .fill(self.face)
            .gradient(white(0.05), Color::srgb(0).alpha(0.05))
            .box_shadow(shine(1., 0.13, true))
            .box_shadow(Shadow { spread: 1., color: Color::srgb(0).alpha(0.6), ..Shadow::default() })
            .box_shadow(drop(1., 3., 0.5));
        let e = if self.high { e.border(1., self.line) } else { e };
        if title.is_empty() || h < 30. {
            return e;
        }
        e.child(self.bolt(13., 13.5, 0.))
            .child(self.bolt(w - 26., 13.5, 0.96))
            .child(label(title, [35., 6., w - 70., 28.], 14., 560., self.ink))
    }
    pub fn bolt(self, x: f32, y: f32, turn: f32) -> El {
        part(if turn == 0. { "bolt" } else { "bolt-turned" }, [x, y, 13., 13.])
    }
    /// Glass over a drawing: a curve, a roll, a meter.
    pub fn glass(self, r: Rect) -> El {
        let e = area(r)
            .radius(11.)
            .clip_rounded(11.)
            .fill(self.screen)
            .gradient(white(0.02), white(0.))
            .box_shadow(sunk(1., 4., 0.7))
            .box_shadow(shine(1., 0.09, false));
        if self.high { e.border(1., self.edge) } else { e }
    }
    /// A figure to press and type: its name over a dark box.
    pub fn figure_box(
        self,
        key: impl Into<String>,
        caption: &str,
        value: impl Into<String>,
        [x, y, w, h]: Rect,
        act: impl Fn(&mut Studio, &mut Tx) + 'static,
    ) -> El {
        let value = value.into();
        let named = !caption.is_empty();
        let top = if named { 18. } else { 0. };
        let r = [0., top, w, h - top];
        area([x, y, w, h])
            .children(named.then(|| self.cap(caption, [1., 0., w, 15.])))
            .child(
                self.plane(
                    self.tap(key, format!("{caption} {value}"), r, act),
                    Plane::Inset,
                    corner(r[3]),
                )
                .fill(self.screen)
                .border(1., if self.high { self.edge } else { white(0.1) })
                .hover(self.screen.blend(white(1.), 0.05))
                .child(figure(value, [9., 0., w - 12., r[3]], 12., self.ink)),
            )
    }
    /// Kinu's fader: a slot, a cast cap and its mark.
    pub fn fader(
        self,
        s: &Studio,
        id: &str,
        title: &str,
        [x, y, w, h]: Rect,
        a: Range,
        cap: &'static str,
        mark: Color,
    ) -> El {
        let held = s.held == id;
        let size = 42f32.min(w);
        let run = h - 2. * controls::FADER;
        let cy = controls::FADER + run * (1. - a.place(a.value));
        let slot = area([w / 2. - 4., 6., 8., h - 12.])
            .radius(4.)
            .fill(Color::srgb(0x131315))
            .box_shadow(sunk(2., 2., 1.))
            .box_shadow(shine(1., 0.22, false))
            .child(area([2.5, 5., 3., h - 22.]).radius(1.5).fill(Color::srgb(0x08080a)));
        controls::gestures(s, self, area([x, y, w, h]), id, title, a, controls::Travel::Up)
            .cursor(Cursor::ResizeNs)
            .child(slot)
            .child(
                part(cap, [(w - size) / 2., cy - size / 2., size, size])
                    .radius(6.)
                    .box_shadow(if held { drop(2., 3., 0.6) } else { drop(5., 7., 0.65) })
                    .child(
                        area([size * 0.15, size / 2. - 1., size * 0.7, 2.]).radius(1.).fill(mark),
                    ),
            )
    }
    /// The keytop of a step. `level` is what of it is lit.
    pub fn step_face(self, size: f32, on: bool, light: Color, soft: bool) -> El {
        let e = area([0., 0., size, size])
            .radius(size * 0.16)
            .fill(Color::srgb(0x0c0c0e))
            .box_shadow(sunk(2., 4., 0.95))
            .box_shadow(shine(1., 0.13, false))
            .child(part("step", [size * 0.016, size * 0.016, size * 0.968, size * 0.968]));
        if on {
            e.child(
                area([size * 0.31, size * 0.24, size * 0.38, (size * 0.085).max(3.)])
                    .radius(3.)
                    .fill(light)
                    .opacity(if soft { 0.5 } else { 1. })
                    .box_shadow(Shadow { blur: 5., color: light.alpha(0.85), ..Shadow::default() })
                    .box_shadow(Shadow { blur: 12., color: light.alpha(0.4), ..Shadow::default() }),
            )
        } else {
            e
        }
    }
}
