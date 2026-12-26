// SPDX-License-Identifier: GPL-3.0-only
//! Invernadero: the garden as an audience sees it, and what can be taken from
//! there. Al aire is the same room with its controls put away.
use crate::{
    app::*,
    film::{self, Clip},
    frame::{music_first, pick_in},
    kit::{Look as Face, *},
    library::millis,
    parts::{menu, words},
    prints::{self, Colours, ITS, MINE, OWN},
    screen::Screen,
    session::{aside, save_file},
    stage::{LAYOUTS, Look, SCENES, Scene},
};
use garden_core::project::title_of;
use rune::{Color, Drag, El, FileDialogOptions, Pixels, PixelsWrap, TextEdit, Tx, el, row};
use silk::Palette;
use silk_film::{
    Inks,
    paper::{TILE, paper_bytes},
    tint::Tint,
};
use std::{cell::RefCell, path::PathBuf};

/// What is on the sheet, and its shape. It outlives the room.
#[derive(Clone, Copy)]
pub struct Sight {
    pub layout: usize,
    pub light: bool,
    pub scene: Scene,
    pub camera: bool,
}
impl Default for Sight {
    fn default() -> Self {
        Self { layout: 0, light: false, scene: Scene::Garden, camera: true }
    }
}
pub struct Air {
    /// The controls are away, and only the picture is left.
    pub bare: bool,
    /// Opened for an audience: leaving it is leaving the room.
    live: bool,
    shelf: bool,
    dark: bool,
    /// Which of one's three colours is on the table: hue, saturation, value.
    colour: usize,
    hsv: [f32; 3],
    pub hex: TextEdit,
    agreed: String,
    pub clip: Option<Clip>,
    screen: Screen,
    /// The paper around the sheet, for as long as its inks are on.
    margin: RefCell<Option<([u32; 2], Pixels)>>,
    began: u64,
}
fn hsv(c: u32) -> [f32; 3] {
    let [r, g, b] = [16, 8, 0].map(|b| (c >> b & 255) as f32 / 255.);
    let (hi, lo) = (r.max(g).max(b), r.min(g).min(b));
    let d = hi - lo;
    let h = if d == 0. {
        0.
    } else if hi == r {
        ((g - b) / d).rem_euclid(6.)
    } else if hi == g {
        (b - r) / d + 2.
    } else {
        (r - g) / d + 4.
    };
    [h / 6., if hi > 0. { d / hi } else { 0. }, hi]
}
fn rgb([h, s, v]: [f32; 3]) -> u32 {
    [5f32, 3., 1.].iter().fold(0, |c, n| {
        let k = (n + h * 6.).rem_euclid(6.);
        let x = v - v * s * k.min(4. - k).clamp(0., 1.);
        c << 8 | (x * 255.).round() as u32
    })
}
impl Air {
    fn new(live: bool, screen: Screen, c: &Colours) -> Self {
        let mut a = Self {
            bare: live,
            live,
            shelf: false,
            dark: c.print().inks.dark,
            colour: 2,
            hsv: [0.; 3],
            hex: TextEdit::default(),
            agreed: String::new(),
            clip: None,
            screen,
            margin: RefCell::new(None),
            began: millis(),
        };
        a.table(c.mix);
        a
    }
    /// The same grain that the sheet has.
    fn grain(&self, i: &Inks) -> Pixels {
        let (n, key) = (TILE as u32, [i.ink, i.ground]);
        let mut kept = self.margin.borrow_mut();
        if kept.as_ref().is_none_or(|g| g.0 != key) {
            let mut tile = paper_bytes(TILE, i.ink, i.ground, i.dark);
            tile.iter_mut().skip(3).step_by(4).for_each(|a| *a /= 2);
            *kept = Some((key, Pixels::from_rgba(n, n, tile)))
        }
        kept.as_ref().unwrap().1.clone()
    }
    /// Puts one of the three colours on the table.
    fn table(&mut self, mix: Tint) {
        let c = [mix.paper, mix.ink, mix.tone][self.colour];
        if rgb(self.hsv) != c {
            self.hsv = hsv(c)
        }
        self.agreed = format!("#{c:06x}");
        self.hex = TextEdit::new(self.agreed.clone())
    }
}
fn look(s: &Studio, still: bool) -> Look {
    let Sight { layout, light, scene, camera } = s.sight;
    Look { print: s.g.colours.print(), layout: LAYOUTS[layout].1, light, scene, camera, still }
}
fn enter(s: &mut Studio, tx: &mut Tx, live: bool) {
    s.quiet();
    s.menu = None;
    s.air = Some(Air::new(live, Screen::new(&s.shared), &s.g.colours));
    // A show lasts longer than the patience of a screen.
    tx.set_keep_awake(true)
}
pub fn open(s: &mut Studio, tx: &mut Tx) {
    enter(s, tx, false)
}
pub fn live(s: &mut Studio, tx: &mut Tx) {
    enter(s, tx, true)
}
pub fn close(s: &mut Studio, tx: &mut Tx) {
    if s.air.as_ref().is_some_and(|a| a.clip.is_some()) {
        record(s, tx)
    }
    s.menu = None;
    s.air = None;
    tx.set_keep_awake(false);
    tx.set_full_screen(false)
}
/// Esc undoes one thing at a time.
pub fn back(s: &mut Studio, tx: &mut Tx) {
    let Some(a) = &mut s.air else { return };
    if a.shelf && !a.bare {
        a.shelf = false
    } else if a.bare && (!a.live || a.clip.is_some()) {
        a.bare = false;
        tx.set_full_screen(false)
    } else {
        close(s, tx)
    }
}
/// A film that broke on the way leaves the button as it was.
pub fn film(s: &mut Studio) {
    if let Some(a) = &mut s.air
        && a.clip.as_ref().is_some_and(|c| !c.runs())
    {
        a.clip = None
    }
}
fn movie(s: &Studio, what: &str) -> FileDialogOptions {
    let name = format!("{}{what}.mp4", title_of(&s.g.book.title));
    FileDialogOptions { file_name: Some(name), ..Default::default() }.filter("Vídeo MP4", &["mp4"])
}
fn ending(mut path: PathBuf) -> PathBuf {
    if path.extension().is_none_or(|e| !e.eq_ignore_ascii_case("mp4")) {
        let mut name = path.file_name().unwrap_or_default().to_owned();
        name.push(".mp4");
        path.set_file_name(name)
    }
    path
}
pub fn record(s: &mut Studio, tx: &mut Tx) {
    if let Some(clip) = s.air.as_mut().and_then(|a| a.clip.take()) {
        clip.cut();
        let options = movie(s, "-vivo");
        tx.save_file(options, move |s: &mut Studio, answer, tx| {
            tx.instant();
            clip.end(answer.ok().flatten().map(ending));
            s.with(|_| ())
        });
        return;
    }
    if !s.g.filming.is_empty() {
        return;
    }
    match Clip::new(&s.shared, look(s, false)) {
        Ok(clip) => {
            s.air.as_mut().unwrap().clip = Some(clip);
            if !s.g.running {
                s.with(|g| g.play())
            }
        }
        Err(e) => s.say(e),
    }
}
/// The song from its first scene, or the bars that are chosen to export.
fn song(s: &mut Studio, tx: &mut Tx) {
    let book = (*s.g.book).clone();
    let bars = book.scenes.is_empty().then_some(s.g.bars);
    let look = look(s, false);
    let library = library(s);
    let options = movie(s, "");
    tx.save_file(options, move |s: &mut Studio, answer, tx| {
        tx.instant();
        if let Ok(Some(path)) = answer
            && s.g.filming.is_empty()
        {
            film::song(&s.shared, library, book, bars, look, ending(path));
            s.with(|_| ())
        }
    })
}
fn library(s: &Studio) -> crate::library::Library {
    crate::session::lock(&s.shared).library.clone()
}
fn photo(s: &mut Studio, tx: &mut Tx) {
    let look = look(s, true);
    let rgba = s.air.as_ref().unwrap().screen.still(look);
    let name = format!("{}.png", title_of(&s.g.book.title));
    s.pick_path(tx, name, "Imagen PNG", "png", move |s, path| {
        aside(&s.shared, "Guardando la imagen…", move |_| {
            let ((w, h), rgba) = (look.size(), rgba.recv().unwrap_or_default());
            if rgba.is_empty() {
                return Err("Aún no hay nada que guardar.".into());
            }
            save_file(&path, &rune::encode_png_rgba8(w, h, &rgba).map_err(|e| format!("{e:?}"))?)?;
            Ok("Imagen guardada".into())
        })
    })
}
fn dye(s: &mut Studio, f: impl FnOnce(&mut Colours)) {
    s.with(|g| {
        f(&mut g.colours);
        g.version += 1
    })
}
/// Another palette. The accent stays, if that palette has it.
pub fn paint(s: &mut Studio, id: &str) {
    dye(s, |c| {
        c.palette = id.into();
        let all = c.accents();
        if id == OWN {
            c.accent = ITS.into()
        } else if !all.iter().any(|a| a.0 == c.accent) {
            c.accent = all[0].0.into()
        }
    });
    s.keep()
}
fn blend(s: &mut Studio, c: u32) {
    let Some(a) = &mut s.air else { return };
    let mut mix = s.g.colours.mix;
    *[&mut mix.paper, &mut mix.ink, &mut mix.tone][a.colour] = c;
    a.table(mix);
    let own = a.colour == 2;
    dye(s, |c| {
        (c.mix, c.palette) = (mix, OWN.into());
        if own {
            c.accent = ITS.into()
        }
    })
}
/// What is written in the box becomes the colour, once it is one.
pub fn agree(s: &mut Studio) {
    let Some(a) = &mut s.air else { return };
    if a.hex.text == a.agreed {
        return;
    }
    a.agreed = a.hex.text.clone();
    if let Some(c) = prints::unhex(&a.agreed) {
        let typed = a.hex.clone();
        blend(s, c);
        let a = s.air.as_mut().unwrap();
        a.agreed = typed.text.clone();
        a.hex = typed;
        s.keep()
    }
}

// ---- The room ----

const BAR: f32 = 88.;
pub fn view(s: &Studio, w: f32, h: f32, k: Kit, still: bool) -> El {
    let a = s.air.as_ref().unwrap();
    let look = look(s, still);
    let shelf = if a.bare { None } else { a.shelf.then(|| shelf(s, a, k, (w - 40.).min(1160.))) };
    let below = if a.bare { 0. } else { BAR + 20. + shelf.as_ref().map_or(0., |s| s.1 + 10.) };
    let high = (h - below).max(120.);
    let fit = |(a, b): (u32, u32)| (w / a as f32).min(high / b as f32);
    // As many pixels as the window has, and no more than twice a film's.
    let (lw, lh) = look.layout.size();
    let k2 = (fit((lw, lh)) * s.scale).min(2.);
    let size = [lw, lh].map(|v| ((v as f32 * k2).round() as u32).max(2));
    let name = if a.bare { "Mostrar controles" } else { "Ocultar controles" };
    let ground = Color::srgb(look.print.inks.ground);
    let mut b = area([0., 0., w, h]).fill(ground);
    if let Some((size, pixels)) = a.screen.show(look, (size[0], size[1])) {
        let k = fit(size);
        let (pw, ph) = (size.0 as f32 * k, size.1 as f32 * k);
        let (x, y) = (((w - pw) / 2.).round(), ((high - ph) / 2.).round());
        if look.print.paper && (x > 0. || h > ph) {
            let tile = TILE as f32 * k * size.0 as f32 / look.layout.sheet().w as f32;
            b = b.child(area([0., 0., w, h]).pixels_wrap(&a.grain(&look.print.inks), [x, y, tile, tile], PixelsWrap::Repeat).inert())
        }
        b = b.child(area([x, y, pw, ph]).pixels(&pixels).inert())
    }
    let screen = el()
        .size(w, high)
        .key("screen")
        .role("button")
        .label(format!("El jardín, dibujado para el público · {name}"))
        .on_press(|s: &mut Studio, tx: &mut Tx| {
            tx.instant();
            s.air.as_mut().unwrap().bare ^= true
        });
    b = b.child(screen);
    if !a.bare {
        let wide = (w - 40.).min(1160.);
        let left = ((w - wide) / 2.).round();
        b = b.child(bar(s, a, k, wide).absolute(left, h - BAR - 14.));
        if let Some((e, tall)) = shelf {
            b = b.child(e.absolute(left, h - BAR - 24. - tall))
        }
    } else if a.live && millis() - a.began < 4500 {
        let ink = Color::srgb(look.print.inks.ink);
        b = b.child(row().size(w - 24., 20.).justify_end().child(words("F11 pantalla completa · Esc volver", 13., 500., ink)).absolute(0., h - 26.).inert())
    }
    music_first(b.children(menu(s, k)).key("root").on_key_up(key_up))
}
fn bar(s: &Studio, a: &Air, k: Kit, w: f32) -> El {
    let clip = a.clip.as_ref();
    let busy = clip.is_some() || !s.g.filming.is_empty();
    let l = &LAYOUTS[s.sight.layout];
    let said = |light: bool| {
        let (w, h) = Look { light, ..look(s, false) }.size();
        format!("{w} × {h}{}", if light { " · Ligero" } else { "" })
    };
    let scenes = !s.g.book.scenes.is_empty();
    let on = s.g.scene >= 0;
    let mut line = row()
        .size(w - 28., 36.)
        .gap(8.)
        .items_center()
        .child(k.push("air-back", "left", "Volver", Face::Quiet, false, close))
        .child(k.push("air-play", "", if s.g.running { "■ Detener" } else { "▶ Tocar" }, Face::Primary, false, |s, _| s.with(|g| g.toggle())));
    if scenes {
        line = line.child(k.push("air-song", "", if on { "Parar canción" } else { "Tocar canción" }, if on { Face::Lit } else { Face::Plain }, false, |s, _| s.with(|g| g.arrange(false))))
    }
    line = line
        .child(pick_in(k, "air-layout", "", "Formato de imagen", l.0, 70., LAYOUTS.iter().map(|l| l.0.into()).collect(), busy, |s, i| s.sight.layout = i))
        .child(pick_in(k, "air-size", "", "Tamaño de imagen y vídeo", &said(s.sight.light), 164., vec![said(false), said(true)], busy, |s, i| s.sight.light = i == 1))
        .child(k.push("air-shelf", "", "Vista y color", if a.shelf { Face::Lit } else { Face::Plain }, false, |s, _| s.air.as_mut().unwrap().shelf ^= true))
        .child(el().grow(1.))
        .child(k.push("air-png", "", "↓ PNG", Face::Plain, !s.g.busy.is_empty(), photo));
    let rec = if clip.is_some() { "■ Guardar vídeo" } else { "● Grabar vídeo" };
    line = line.child(k.push("air-record", "", rec, if clip.is_some() { Face::Lit } else { Face::Plain }, clip.is_none() && busy, record));
    let whole = if scenes { "Vídeo de la canción".to_owned() } else { format!("Vídeo de {} comp.", s.g.bars) };
    line = if clip.is_none() && busy && !s.g.filming.starts_with("Terminando") {
        line.child(k.push("air-cancel", "", "Cancelar vídeo", Face::Plain, false, |s, _| film::cancel(&s.shared)))
    } else {
        line.child(k.push("air-film", "", &whole, Face::Plain, busy, song).help("Se hace aparte, sin tener que tocarla. Puedes seguir trabajando."))
    };
    line = line.child(k.push("air-full", "", "F11", Face::Quiet, false, |s, tx| {
        s.air.as_mut().unwrap().bare = true;
        tx.toggle_full_screen()
    }).label("Pantalla completa").help("Pantalla completa · F11"));
    let word = if let Some(c) = clip {
        let t = c.seconds() as i64;
        format!("● Grabando {}:{:02} · el máster y la imagen, sin controles", t / 60, t % 60)
    } else if !s.g.filming.is_empty() {
        s.g.filming.clone()
    } else if !s.g.busy.is_empty() {
        s.g.busy.clone()
    } else if !s.g.status.is_empty() {
        s.g.status.clone()
    } else {
        "Pulsa la ilustración para esconder los controles. Vuelve a tocarla para mostrarlos.".into()
    };
    k.plane(el().size(w, BAR), Plane::Floating, 14.)
        .child(line.absolute(14., 11.))
        .child(row().size(w - 32., 20.).child(words(word, 12.5, 440., if clip.is_some() { k.band(0) } else { k.muted }).truncate().key("air-status")).absolute(18., 56.))
}
fn card(s: &Studio, k: Kit, p: &'static Palette, [x, y, w]: [f32; 3]) -> El {
    let on = s.g.colours.palette == p.id;
    let mut e = k
        .tap(format!("print-{}", p.id), p.name, [x, y, w, 46.], move |s, _| paint(s, p.id))
        .role("radio")
        .checked(on)
        .radius(8.)
        .fill(Color::srgb(p.ground))
        .border(if on { 2. } else { 1. }, if on { k.tone } else { white(0.12) })
        .child(label(p.name, [10., 5., w - 16., 18.], 12., 560., Color::srgb(p.ink)));
    for (i, c) in p.channels.iter().take(6).enumerate() {
        e = e.child(area([10. + 15. * i as f32, 27., 11., 11.]).radius(5.5).fill(Color::srgb(*c)))
    }
    e
}
/// The accents of the palette that is on, as ink in its colour.
fn accents(s: &Studio, k: Kit) -> El {
    let c = &s.g.colours;
    let mut e = row().h(30.).gap(6.).items_center().role("radiogroup").label("Acento").child(words("Acento", 12.5, 480., k.muted));
    for (id, name) in c.accents() {
        let on = c.accent == id;
        let dot = k
            .tap(format!("accent-{id}"), name, [0., 0., 28., 28.], move |s, _| {
                dye(s, |c| c.accent = id.into());
                s.keep()
            })
            .role("radio")
            .checked(on)
            .radius(14.)
            .border(2., if on { k.ink } else { Color::TRANSPARENT })
            .child(area([5., 5., 18., 18.]).radius(9.).fill(Color::srgb(c.inks(id).tone)));
        e = e.child(el().size(28., 28.).child(dot))
    }
    e
}
fn shelf(s: &Studio, a: &Air, k: Kit, w: f32) -> (El, f32) {
    let c = &s.g.colours;
    let mine = c.palette == OWN;
    let table = if mine { 330. } else { 0. };
    let room = w - 28. - table;
    let across = (room / 140.).floor().max(1.);
    let wide = (room + 8.) / across - 8.;
    let cards: Vec<_> = prints::palettes().filter(|p| p.dark == a.dark).collect();
    let rows = cards.len().div_ceil(across as usize) as f32;
    const TOP: f32 = 96.;
    let h = (TOP + rows * 54. + 6.).max(if mine { TOP + 176. } else { 0. });
    let light = |dark: bool| move |s: &mut Studio, _: &mut Tx| s.air.as_mut().unwrap().dark = dark;
    let set = |parts: Vec<El>| k.plane(row().h(34.).px(3.).py(3.).gap(2.).children(parts), Plane::Inset, 10.);
    let scenes = SCENES.iter().enumerate().map(|(i, (name, scene))| k.pick(&format!("scene-{i}"), name, s.sight.scene == *scene, move |s: &mut Studio, _: &mut Tx| s.sight.scene = SCENES[i].1)).collect();
    let lit = |on: bool| if on { Face::Lit } else { Face::Plain };
    let line = || row().size(w - 28., 36.).gap(12.).items_center();
    let feast = c.print().feast;
    let head = line()
        .child(set(scenes))
        .child(k.push("air-camera", "", "Cámara", lit(s.sight.camera && !feast), feast, |s, _| s.sight.camera ^= true).help("Se acerca a lo que suena. Sin ella se ve siempre la hoja entera."))
        .child(k.push("air-paper", "", "Papel", lit(c.paper), false, |s, _| {
            dye(s, |c| c.paper ^= true);
            s.keep()
        }).help("El grano del papel"))
        .child(el().grow(1.))
        .child(accents(s, k));
    let second = line()
        .child(set(vec![k.pick("prints-light", "Claras", !a.dark, light(false)), k.pick("prints-dark", "Oscuras", a.dark, light(true))]))
        .child(el().grow(1.))
        .child(k.push("mix", "", if c.mix == MINE { "Mezclar la tuya" } else { "Tu mezcla" }, lit(mine), false, |s, _| paint(s, OWN)));
    let mut b = k.plane(el().size(w, h), Plane::Floating, 14.).role("radiogroup").label("Paletas de Silk").child(head.absolute(14., 11.)).child(second.absolute(14., 53.));
    for (i, p) in cards.into_iter().enumerate() {
        let (x, y) = ((i % across as usize) as f32, (i / across as usize) as f32);
        b = b.child(card(s, k, p, [14. + x * (wide + 8.), TOP + y * 54., wide]))
    }
    if mine {
        b = b.child(table_of(s, a, k).absolute(w - table, TOP))
    }
    (b, h)
}
/// The three colours, and the one on the table.
fn table_of(s: &Studio, a: &Air, k: Kit) -> El {
    let mix = s.g.colours.mix;
    let mut e = area([0., 0., 316., 170.]);
    for (i, (name, c)) in [("Papel", mix.paper), ("Tinta", mix.ink), ("Acento", mix.tone)].into_iter().enumerate() {
        let on = a.colour == i;
        let swatch = k
            .tap(format!("mix-{i}"), name, [0., 36. * i as f32, 98., 32.], move |s, _| {
                let mix = s.g.colours.mix;
                let a = s.air.as_mut().unwrap();
                a.colour = i;
                a.table(mix)
            })
            .role("radio")
            .checked(on)
            .radius(8.)
            .fill(if on { k.raised } else { white(0.03) })
            .child(area([7., 7., 18., 18.]).radius(5.).fill(Color::srgb(c)).border(1., white(0.25)))
            .child(label(name, [33., 7., 60., 18.], 12.5, 540., if on { k.ink } else { k.muted }));
        e = e.child(swatch)
    }
    let [hue, sat, val] = a.hsv;
    let (pw, ph) = (204., 104.);
    let columns = (0..51).map(|i| {
        let top = Color::srgb(rgb([hue, i as f32 / 50., 1.]));
        area([4. * i as f32, 0., 4.5, ph]).gradient(top, Color::BLACK).inert()
    });
    let plane = area([110., 0., pw, ph])
        .radius(8.)
        .clip_rounded(8.)
        .key("mix-plane")
        .role("slider")
        .label(format!("Saturación {} % · Brillo {} %", (sat * 100.).round(), (val * 100.).round()))
        .on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
            tx.instant();
            let at = [(d.x / d.w).clamp(0., 1.), 1. - (d.y / d.h).clamp(0., 1.)];
            turn(s, d, |c| [c[0], at[0], at[1]])
        })
        .children(columns)
        .child(area([sat * pw - 7., (1. - val) * ph - 7., 14., 14.]).radius(7.).border(2., Color::WHITE).box_shadow(rune::Shadow { blur: 3., color: Color::BLACK.alpha(0.7), ..Default::default() }).inert());
    let mut strip = area([110., 112., pw, 18.])
        .radius(9.)
        .clip_rounded(9.)
        .key("mix-hue")
        .role("slider")
        .label(format!("Tono {}°", (hue * 360.).round()))
        .on_drag(move |s: &mut Studio, d: &mut Drag, tx: &mut Tx| {
            tx.instant();
            let at = (d.x / d.w).clamp(0., 0.999);
            turn(s, d, |c| [at, c[1], c[2]])
        });
    for i in 0..68 {
        strip = strip.child(area([3. * i as f32, 0., 3.5, 18.]).fill(Color::srgb(rgb([i as f32 / 68., 1., 1.]))).inert())
    }
    strip = strip.child(area([(hue * pw - 3.).clamp(0., pw - 6.), 1., 6., 16.]).radius(3.).border(2., Color::WHITE).box_shadow(rune::Shadow { blur: 3., color: Color::BLACK.alpha(0.7), ..Default::default() }).inert());
    e = e.child(plane).child(strip).child(k.field("mix-hex", &a.hex, "#rrggbb", [110., 138., 92., 30.], |s| &mut s.air.as_mut().unwrap().hex));
    let reads = prints::reads(mix);
    let said = if reads { "Se lee bien" } else { "Separa más el papel y la tinta para leer." };
    e.child(words(said, 12., 460., if reads { k.muted } else { k.caution }).wrap().w(106.).absolute(212., if reads { 145. } else { 132. }))
}
fn turn(s: &mut Studio, d: &Drag, f: impl Fn([f32; 3]) -> [f32; 3]) {
    let Some(a) = &mut s.air else { return };
    // Grey has no hue of its own: the one that was chosen stays.
    a.hsv = f(a.hsv);
    let c = rgb(a.hsv);
    blend(s, c);
    if matches!(d.phase, rune::Phase::Up) || d.cancelled {
        s.keep()
    }
}
