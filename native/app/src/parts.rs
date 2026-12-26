// SPDX-License-Identifier: GPL-3.0-only
//! The instrument's modules and moving parts, as Silk draws them, and its one
//! way to choose from a list.
use crate::{app::*, controls::{self, Range}, kit::*};
use crate::tongue::{Told, text, tr};
use rune::{Align, Color, Cursor, El, Tx, Key, KeyEvent, ScrollSpec, Side, TextStyle, col, el, row};
use silk::Silk;
use std::rc::Rc;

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
        mut items: Vec<Item>,
        act: impl Fn(&mut Studio, &mut Tx, usize) + 'static,
    ) -> Self {
        // Whoever types looks for the words that are on the list.
        for i in &mut items {
            i.name = tr(&*i.name);
            i.note = tr(&*i.note)
        }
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
            .named(item.name.clone())
            .checked(item.on)
            .h(30.)
            .w_full()
            .px(9.)
            .gap(9.)
            .items_center()
            .fill(veil(if m.pick == i && !item.off { 0.1 } else { 0. }));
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
        .plane(el().w(wide).h(tall.min(most)), Plane::Floating, 0.)
        .key("menu")
        .role("menu")
        .named("Opciones")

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
    /// A well that says what is chosen, and opens a list.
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
        self.plane(e, Plane::Inset, 0.)
            .hover_border(self.ink)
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
                    .child(self.glyph("down", 14., self.ink)),
            )
    }
    /// A small square key: mute, solo, dim. On, it is printed in its colour.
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
        let e = self.tap(key, name.clone(), [x, y, w, w], act).hint(name).role("switch").checked(on);
        let e = if on { e.fill(light).border(2., light).center() } else { self.face(e, self.raised) };
        e.child(rune::text(caption.to_owned()).font(Silk::mono(11., 600.)).color(if on { self.over(light) } else { self.ink }))
    }
    /// A module of the rack: its outline and its name.
    pub fn rack(self, r: Rect, title: &str) -> El {
        let [_, _, w, h] = r;
        let e = area(r).fill(self.face).border(2., self.edge);
        if title.is_empty() || h < 30. {
            return e;
        }
        e.child(self.legend(title, 11.).size(w - 32., 28.).align_y(Align::Center).absolute(16., 6.))
    }
    /// The window a drawing is seen through: a curve, a roll, a meter.
    pub fn glass(self, r: Rect) -> El {
        area(r).clip_rounded(0.).fill(self.screen).border(2., self.edge)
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
            .children(named.then(|| self.legend(caption, 10.5).size(w, 15.).absolute(1., 0.)))
            .child(
                self.plane(
                    self.tap(key, format!("{caption} {value}"), r, act),
                    Plane::Inset,
                    0.,
                )
                .hover_border(self.ink)
                .child(text(value).font(Silk::pixel(15.)).color(self.ink).truncate().size(w - 14., r[3]).align_y(Align::Center).absolute(10., 0.)),
            )
    }
    /// The fader: a rail, and a block whose mark is the value.
    pub fn fader(self, s: &Studio, id: &str, title: &str, [x, y, w, h]: Rect, a: Range, mark: Color) -> El {
        let mut ink = self.silk;
        ink.tone = mark;
        let run = ink.runner(h, a.place(a.value), s.held == id);
        controls::gestures(s, self, area([x, y, w, h]), id, title, a, controls::Travel::Up)
            .cursor(Cursor::ResizeNs)
            .press_group()
            .hover_group()
            .child(run.absolute((w - 36.) / 2., 0.))
    }
    /// The keytop of a step. `level`, from 0 to 1, is what of it is printed.
    pub fn step_face(self, size: f32, level: Option<f32>, light: Color, soft: bool) -> El {
        let e = area([0., 0., size, size]);
        let lamp = area([size / 2. - 6., 6., 12., 4.]);
        let Some(level) = level else {
            return self.plane(e, Plane::Raised, 0.).child(lamp.fill(self.screen).border(1., self.edge));
        };
        let room = size - 4.;
        let tall = (room * (0.35 + 0.65 * level.clamp(0., 1.))).round();
        e.fill(self.screen)
            .border(2., self.ink)
            .child(area([2., 2. + room - tall, room, tall]).fill(light.alpha(if soft { 0.55 } else { 1. })))
            .child(lamp.fill(self.base))
    }
}
