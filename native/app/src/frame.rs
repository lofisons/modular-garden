// SPDX-License-Identifier: GPL-3.0-only
//! What is around every page: the title, the transport, notices and the foot.
use crate::{
    app::*,
    controls::{self, Range},
    drums, garden, grow,
    kit::*,
    live, manual,
    parts::{Item, menu, words},
    plates,
    seeds, shelf, sound,
};
use garden_agents::looks::looks;
use garden_core::{
    music::{NOTES, Scale, presets},
    project::RELEASE,
};
use silk::PALETTES;
use crate::tongue::{Told, english, own, speak, text};
use rune::{Align, Color, Cx, El, Family, Key, KeyEvent, ScrollSpec, TextStyle, Tx, el, row};

pub const DELA: Family = Family::Named("Dela Gothic One");
/// The room between racks.
pub const GAP: f32 = 13.;

pub fn view(s: &Studio, cx: &mut Cx<Studio>) -> El {
    silk::speak(crate::tongue::english());
    let (w, h) = cx.window_size();
    let k = Kit::new(&s.finish, &s.accent, cx.system_increased_contrast(), cx.system_reduced_motion());
    if s.air.is_some() {
        return crate::air::view(s, w, h, k, cx.system_reduced_motion());
    }
    let wide = (w - 48.).clamp(1080., 1440.);
    let left = ((w - wide) / 2.).max(0.).round();
    let mut b = area([0., 0., w, h]).fill(k.base).clip_rounded(0.);
    b = b.child(area([left, 12., wide, 48.]).children(header(s, k, wide)));
    b = b.child(area([0., 60., w, 2.]).fill(k.edge));
    let mut top = 74.;
    let (shelf, tall) = shelf::view(s, k, wide);
    b = b.child(shelf.absolute(left, top));
    top += tall + GAP;
    b = b.child(transport(s, k, wide).absolute(left, top));
    top += 58. + GAP;
    if let Some((panel, tall)) = crate::hands::panel(s, k, wide) {
        b = b.child(panel.absolute(left, top));
        top += tall + GAP
    }
    if let Some(e) = manual::exercise(s, k, wide) {
        b = b.child(e.absolute(left, top));
        top += 58. + 9.
    }
    for e in notices(s, k, wide) {
        b = b.child(e.absolute(left, top));
        top += 46. + 9.
    }
    let foot = 44.;
    let (page, long) = match s.page {
        Page::Bloom => live::view(s, k, wide),
        Page::Garden => garden::view(s, k, wide),
        Page::Drums => drums::view(s, k, wide),
        Page::Plates => plates::view(s, k, wide),
        Page::Sound => sound::view(s, k, wide),
        Page::Grow => grow::view(s, k, wide),
        Page::Seeds => seeds::view(s, k, wide),
    };
    let room = (h - top - foot).max(80.);
    // A song shows its panels, but nobody may turn them until it ends.
    let page = page.size(wide, long).absolute(left, 1.);
    let page = if s.locked() && s.page != Page::Seeds {
        page.opacity(0.72).child(area([0., 0., wide, long]).on_press(|_: &mut Studio, _: &mut Tx| ()))
    } else {
        page
    };
    b = b.child(
        area([0., top - 1., w, room]).child(
            el().key(format!("scroll-{}", s.page as usize))
                .size(w, room)
                .scroll(ScrollSpec::default())
                .scroll_edge_fade(10.)
                .child(el().size(w, long + 6.).child(page)),
        ),
    );
    b = b.child(footer(s, k, wide).absolute(left, h - foot + 4.));
    b = b.children(s.paper.then(|| grain(k, w, h)).flatten().map(|e| e.inert()));
    b = b.children(manual::view(s, k, w, h));
    b = b.children(modal(s, k, w, h));
    b = b.children(menu(s, k));
    music_first(b.key("root").on_key_up(key_up))
}
/// Space is for the music, whatever button was used last.
pub fn music_first(b: El) -> El {
    b.on_key_preview(|s: &mut Studio, ev: &KeyEvent, tx: &mut Tx| {
        let space = ev.key == Key::Text(" ".into()) && !tx.text_focused() && s.menu.is_none() && s.lesson.is_none() && s.modal == Modal::None;
        space && key(s, ev, tx)
    })
}
fn notices(s: &Studio, k: Kit, w: f32) -> Vec<El> {
    let mut all = vec![];
    if !s.g.heard && s.g.awake {
        let said = "No hay salida de sonido. El jardín sigue tocando y volverá a oírse cuando conectes una.";
        all.push(notice(k, w, said, vec![]))
    }
    if let Some(scene) = s.g.book.scenes.get(s.g.scene as usize) {
        let said = format!("CANCIÓN · {} · Detén la canción para volver a editar tu sesión.", own(&scene.title));
        all.push(notice(k, w, &said, vec![]))
    }
    if !s.locked() && s.page != Page::Plates && let Some(mix) = s.p().focus() {
        use garden_core::decks::Mix;
        let mut actions = vec![];
        if *mix == Mix::Decks && s.page == Page::Drums {
            actions.push(k.push("add-pads", "", "+ Pads", Look::Plain, false, |s, _| s.change(|p| p.decks.get_or_insert_default().mix = Some(Mix::Pads))));
        }
        actions.push(k.push("add-garden", "", "+ Jardín", Look::Plain, false, |s, _| s.change(|p| p.decks.get_or_insert_default().mix = Some(Mix::Garden))));
        all.push(notice(k, w, if *mix == Mix::Pads { "Platos + Pads" } else { "Solo platos" }, actions))
    }
    if let Some(print) = &s.p().print {
        let mut acts = vec![];
        if s.page != Page::Garden {
            acts.push(k.push("print-edit", "", "Editar en piano roll", Look::Plain, false, |s, _| {
                s.garden.roll = true;
                s.go(Page::Garden)
            }))
        }
        let back = |s: &mut Studio, _: &mut Tx| s.change(|p| p.print = None);
        acts.push(k.push("print-off", "", "Volver al patrón", Look::Plain, s.locked(), back));
        let said = format!("Cosecha · {} notas · el patrón queda en pausa", print.events.len());
        all.push(notice(k, w, &said, acts))
    }
    all
}
fn notice(k: Kit, w: f32, said: &str, acts: Vec<El>) -> El {
    k.plane(el().size(w, 46.), Plane::Inset, 0.).child(
        row()
            .size(w, 46.)
            .px(16.)
            .gap(9.)
            .items_center()
            .child(words(said.to_owned(), 13., 480., k.ink).truncate().shrink().grow(1.))
            .children(acts),
    )
}
fn header(s: &Studio, k: Kit, w: f32) -> Vec<El> {
    let dela = |v: &str, size: f32, c: Color| text(v.to_owned()).font(TextStyle::new(size, 400.).family(DELA)).color(c);
    let roomy = w > 1300.;
    let tab = |key: String, sign: &str, name: &str, on: bool| {
        let ink = if on { k.ink } else { k.muted };
        k.pressable(row().h(49.).px(if roomy { 11. } else { 9. }).gap(7.).items_center(), key, name)
            .role("tab")
            .a11y_selected(on)
            .hover(veil(0.06))
            .children(roomy.then(|| k.glyph(sign, 17., ink)))
            .child(words(name, 13.5, 580., ink))
            .children(on.then(|| el().absolute(0., 46.).w_full().h(3.).fill(k.tone)))
    };
    let mut tabs = row().h(49.).items_center();
    for (p, sign) in Page::ALL.into_iter().zip(["keys", "roll", "drum", "disc", "knob", "spark", "song"]) {
        let name = p.name().split(' ').next_back().filter(|n| *n == "sonido").map_or(p.name().split(' ').next().unwrap_or_default(), |_| "Sonido");
        tabs = tabs.child(tab(format!("page-{}", p as usize), sign, name, s.page == p).on_press(move |s: &mut Studio, tx: &mut Tx| {
            tx.instant();
            s.go(p)
        }))
    }
    tabs = tabs.child(tab("page-air".into(), "screen", "Invernadero", false).on_press(crate::air::open));
    let bars = s.g.bars;
    let list = move |_: &Studio| (1..=32).map(|n| Item::new(format!("{n} comp.")).on(n == bars)).collect();
    let busy = !s.g.busy.is_empty();
    let said = if busy { s.g.busy.clone() } else { "↓ WAV".into() };
    vec![
        dela("Modular Garden", 19., k.ink).absolute(0., 3.),
        dela("モジュラーガーデン", 9., k.muted).absolute(1., 29.),
        tabs.absolute(202., 0.),
        k.select("bars", "Compases para exportar", format!("{bars} comp."), [w - 246., 5., 104., 34.], list, |s, _, i| {
            s.with(|g| g.bars = i as i32 + 1)
        }),
        k.button("wav", said, [w - 134., 5., 134., 34.], busy, |s, tx| {
            if s.g.busy.is_empty() {
                s.save_wav(tx)
            }
        }),
    ]
}
/// A list inside a line of controls, with its word in front.
#[allow(clippy::too_many_arguments)]
pub fn pick_in(
    k: Kit,
    key: &str,
    word: &str,
    name: &str,
    value: &str,
    w: f32,
    items: Vec<String>,
    off: bool,
    act: impl Fn(&mut Studio, usize) + 'static,
) -> El {
    let on = items.iter().position(|i| i == value);
    let list = move |_: &Studio| items.iter().enumerate().map(|(i, n)| Item::new(n.clone()).on(on == Some(i))).collect();
    let e = el().size(w, 34.).child(k.select(key, name, value, [0., 0., w, 34.], list, move |s, _, i| act(s, i)));
    let e = if off { e.disabled(true).opacity(0.45) } else { e };
    let e = row().gap(8.).items_center().child(e);
    if word.is_empty() { e } else { row().gap(8.).items_center().child(k.legend(word, 11.)).child(e) }
}
fn transport(s: &Studio, k: Kit, w: f32) -> El {
    let p = s.p();
    let off = s.locked();
    let known = p.kit.is_none() && p.garden.is_none() && p.print.is_none();
    let preset = known.then(|| presets().into_iter().find(|x| x.1 == *p).map(|x| x.0)).flatten();
    let preset = preset.or_else(|| looks().iter().find(|l| l.worn(p)).map(|l| l.title.as_str()));
    let all = |v: &[&str]| v.iter().map(|n| n.to_string()).collect::<Vec<_>>();
    let tick = s.g.tick.max(0);
    let play = if s.g.running { "■ Detener" } else { "▶ Tocar" };
    let bpm = Range::patch(p.bpm, [48., 180.], 78., |p, v| p.bpm = v.round());
    let tempo = k.figure_box("bpm", "", format!("{}", p.bpm), [0., 0., 62., 34.], move |s, tx| {
        controls::typed(s, "Tempo", bpm.clone(), tx)
    });
    let tempo = el().size(62., 34.).child(tempo);
    // Whole gardens, and then the looks: they change the sound and leave the notes.
    let named = preset.map(str::to_owned);
    let list = move |_: &Studio| {
        let item = |n: &str| Item::new(n).on(named.as_deref() == Some(n));
        let gardens = presets().iter().map(|p| item(p.0)).collect::<Vec<_>>();
        [Item::head("Jardines")].into_iter().chain(gardens).chain([Item::head("Sonidos cálidos")]).chain(looks().iter().map(|l| item(&l.title))).collect()
    };
    let shown = preset.unwrap_or("Personalizado");
    let patches = k.select("patch", "Patch", shown, [0., 0., 160., 34.], list, |s, _, i| {
        if let Some(i) = i.checked_sub(presets().len() + 2) {
            let l = &looks()[i];
            s.change(|p| l.put_on(p));
            return s.with(|g| g.status = format!("{} Tus notas siguen igual.", l.about));
        }
        let patch = presets()[i - 1].1.clone();
        s.with(|g| {
            g.seal();
            g.change(|p| *p = patch)
        })
    });
    let patches = el().size(160., 34.).child(patches);
    let patches = if off { patches.disabled(true).opacity(0.45) } else { patches };
    let patches = row().gap(8.).items_center().child(k.legend("Patch", 11.)).child(patches);
    let roots = pick_in(k, "tonic", "Raíz", "Raíz", NOTES[p.root as usize % 12], 66., all(&NOTES), off, |s, i| {
        s.change(|p| p.root = i as i32)
    });
    let scales: Vec<_> = Scale::ALL.iter().map(|n| n.name().to_owned()).collect();
    let scales = pick_in(k, "scale", "Escala", "Escala", p.scale.name(), 124., scales, off, |s, i| {
        s.change(|p| p.scale = Scale::ALL[i])
    });
    let count = area([0., 0., 122., 36.]).child(
        k.glass([0., 0., 122., 36.]).child(
            text(format!("{:03}·{:02}", tick / 16 + 1, tick % 16 + 1))
                .font(silk::Silk::pixel(20.))
                .color(if s.g.running { k.tone } else { k.ink })
                .size(122., 36.)
                .align_y(Align::Center)
                .pl(16.)
                .key("count"),
        ),
    );
    let line = row()
        .size(w - 28. - 136., 58.)
        .gap(14.)
        .items_center()
        .child(el().size(104., 40.).child(k.primary("play", play, [0., 0., 104., 40.], |s, _| s.with(|g| g.toggle()))))
        .child(patches)
        .child(roots)
        .child(scales)
        .child(
            row()
                .gap(8.)
                .items_center()
                .child(k.legend("BPM", 11.))
                .child(if off { tempo.disabled(true).opacity(0.45) } else { tempo }),
        )
        .child(
            row()
                .gap(4.)
                .child(k.push("undo", "undo", "", Look::Quiet, !s.g.undo || off, |s, _| s.with(|g| g.undo(false))).hint("Deshacer · Ctrl Z"))
                .child(k.push("redo", "redo", "", Look::Quiet, !s.g.redo || off, |s, _| s.with(|g| g.undo(true))).hint("Rehacer · Ctrl Mayús Z")),
        )
        .child(crate::hands::button(s, k));
    k.rack([0., 0., w, 58.], "").child(line.absolute(14., 0.)).child(count.absolute(w - 136., 11.))
}
fn footer(s: &Studio, k: Kit, w: f32) -> El {
    let said = if !s.g.filming.is_empty() { s.g.filming.clone() } else if s.g.status.is_empty() { s.page.guide().to_owned() } else { s.g.status.clone() };
    let now = PALETTES.iter().find(|p| p.id == s.finish).unwrap_or(&PALETTES[0]);
    let accent = now.accents.iter().find(|a| a.id == s.accent).unwrap_or(&now.accents[0]);
    let all = |s: &Studio| PALETTES.iter().map(|p| Item::new(p.name).on(p.id == s.finish).dot(Color::srgb(p.accents[0].tone))).collect();
    let palettes = k.select("look", "Paleta de la ventana", now.name, [0., 0., 158., 30.], all, |s, _, i| {
        let p = &PALETTES[i];
        s.finish = p.id.into();
        // An accent this palette has not is its first.
        if !p.accents.iter().any(|a| a.id == s.accent) {
            s.accent = p.accents[0].id.into()
        }
        s.keep()
    });
    let tones = move |s: &Studio| now.accents.iter().map(|a| Item::new(a.name).on(a.id == s.accent).dot(Color::srgb(a.tone))).collect();
    let dot = el().size(10., 10.).fill(k.tone);
    let accents = k.select_with("accent", "Acento", accent.name, [0., 0., 132., 30.], Some(dot), tones, move |s, _, i| {
        s.accent = now.accents[i].id.into();
        s.keep()
    });
    let grain = k.push("paper", "", "Papel", if s.paper { Look::Lit } else { Look::Quiet }, false, |s, _| {
        s.paper ^= true;
        s.keep()
    });
    // Each language is called by its own name.
    let now = english();
    let tongue = k.push("tongue", "", if now { "ES" } else { "EN" }, Look::Quiet, false, move |s, _| {
        speak(!now);
        s.keep()
    });
    let tongue = tongue.label(if now { "Español" } else { "English" }).help(if now { "Español" } else { "English" });
    row()
        .size(w, 34.)
        .gap(14.)
        .items_center()
        .child(words(said, 12.5, 440., k.muted).truncate().shrink().grow(1.).key("status"))
        .child(k.push("manual", "", "Manual", Look::Quiet, false, manual::open).hint("Manual y ejercicios · ?"))
        .child(grain.hint("Grano de papel en la ventana"))
        .child(tongue)
        .child(el().size(158., 30.).child(palettes))
        .child(el().size(132., 30.).child(accents))
        .child(text(format!("RUNE / {RELEASE}")).font(TextStyle::new(11., 450.).family(FIGURES)).color(k.muted))
}
fn modal(s: &Studio, k: Kit, w: f32, h: f32) -> Option<El> {
    let shut = |s: &mut Studio, tx: &mut Tx| {
        s.modal = Modal::None;
        tx.instant()
    };
    let (title, hint) = match s.modal {
        Modal::None => return None,
        Modal::Value => {
            let (name, a) = s.typing.as_ref()?;
            (name.clone(), format!("Entre {} y {}", a.min, a.max))
        }
        Modal::Link => ("Abrir un enlace".into(), "Pega el enlace de un jardín".into()),
        Modal::Scene(_) => ("Nombre de la escena".into(), "Hasta 48 letras".into()),
        Modal::Remove(i) => {
            let name = s.seeds.entries.get(i)?.title.clone();
            ("Borrar copia".into(), format!("«{name}» se borra de este equipo. Esto no se puede deshacer."))
        }
    };
    let asks = matches!(s.modal, Modal::Remove(_));
    let mut b = k
        .plane(area([(w - 380.) / 2., (h - 190.) / 2., 380., 190.]), Plane::Floating, 0.)
        .role("dialog")
        .named(title.clone())
        .child(k.loud(title, [22., 16., 330., 26.], 17.));
    b = if asks {
        b.child(k.story(hint, [22., 54., 336., 60.], 13.))
    } else {
        b.child(k.field("field", &s.field, &hint, [22., 58., 336., 38.], |s| &mut s.field))
            .child(k.cap(hint, [24., 102., 330., 18.]))
    };
    let yes = match s.modal {
        Modal::Link => "Abrir",
        _ if asks => "Borrar",
        _ => "Aplicar",
    };
    b = b
        .child(k.button("modal-no", "Cancelar", [152., 138., 98., 34.], false, shut))
        .child(k.primary("modal-yes", yes, [260., 138., 98., 34.], |s, _| answer(s)));
    let keys = |s: &mut Studio, ev: &KeyEvent, tx: &mut Tx| {
        match ev.key {
            Key::Enter => answer(s),
            Key::Escape => s.modal = Modal::None,
            _ => return false,
        }
        tx.instant();
        true
    };
    Some(area([0., 0., w, h]).fill(Color::srgb(0).alpha(0.55)).modal_tx(true, shut).key_layer(keys).child(b))
}
