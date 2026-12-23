// SPDX-License-Identifier: GPL-3.0-only
//! Invernadero: the garden as an audience sees it, and what can be taken from
//! there. Al aire is the same room with its controls put away.
use crate::{
    app::*,
    film::{self, Clip, Look},
    frame::{music_first, pick_in},
    kit::{Look as Face, *},
    library::millis,
    parts::{menu, words},
    prints::{self, Mix, OWN, PRINTS, Print},
    riso::{self, Caption, LAYOUTS, Moment},
    session::{aside, save_file},
    shelf::Desk,
};
use garden_agents::deck::Entry;
use garden_core::project::title_of;
use rune::{Color, Drag, El, FileDialogOptions, Pixels, TextEdit, Tx, el, row};
use std::{cell::RefCell, path::PathBuf};

/// Reads the log out loud, one line at a time, as if it were being typed.
pub struct Teller {
    seen: u64,
    line: Option<(i64, String)>,
    began: u64,
}
const LETTER: u64 = 34;
const HOLD: u64 = 2400;
impl Teller {
    pub fn new() -> Self {
        Self { seen: millis(), line: None, began: 0 }
    }
    pub fn caption(&mut self, desk: &Desk, still: bool) -> Option<Caption> {
        let who = desk.who.clone()?;
        let line = self.next(&desk.log, millis(), still);
        Some(Caption { who, line: line.map(|(bar, said, typing)| (format!("{:03}  {said}", bar + 1), typing)) })
    }
    fn next(&mut self, log: &[Entry], now: u64, still: bool) -> Option<(i64, String, bool)> {
        let typing = self.line.as_ref().map_or(0, |l| l.1.chars().count() as u64 * LETTER);
        if (self.line.is_none() || now.saturating_sub(self.began) > typing + HOLD / 2)
            && let Some(next) = log.iter().find(|e| e.at > self.seen && !e.failed)
        {
            // Orders that land together share a line.
            let mut said: Vec<&str> = vec![];
            for e in log.iter().filter(|e| e.at == next.at && !e.failed) {
                if !said.contains(&&*e.say) {
                    said.push(&e.say)
                }
            }
            self.line = Some((next.bar, said.join("  /  ")));
            self.seen = next.at;
            self.began = now
        }
        let (bar, all) = self.line.as_ref()?;
        let typed = if still { usize::MAX } else { (now.saturating_sub(self.began) / LETTER) as usize };
        Some((*bar, all.chars().take(typed).collect(), typed < all.chars().count()))
    }
}
pub struct Air {
    /// The controls are away, and only the picture is left.
    pub bare: bool,
    /// Opened for an audience: leaving it is leaving the room.
    live: bool,
    pub layout: usize,
    pub light: bool,
    shelf: bool,
    dark: bool,
    /// Which of one's three colours is on the table: hue, saturation, value.
    colour: usize,
    hsv: [f32; 3],
    pub hex: TextEdit,
    agreed: String,
    pub clip: Option<Clip>,
    teller: RefCell<Teller>,
    grain: RefCell<Option<([u32; 2], Pixels)>>,
    began: u64,
}
fn hsv(c: u32) -> [f32; 3] {
    let [r, g, b] = prints::parts(c).map(|v| v as f32 / 255.);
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
    fn new(live: bool, print: &Print) -> Self {
        let now = millis();
        let mut a = Self {
            bare: live,
            live,
            layout: 0,
            light: false,
            shelf: false,
            dark: print.dark,
            colour: 2,
            hsv: [0.; 3],
            hex: TextEdit::default(),
            agreed: String::new(),
            clip: None,
            teller: RefCell::new(Teller::new()),
            grain: RefCell::new(None),
            began: now,
        };
        a.table(Mix::default());
        a
    }
    /// Puts one of the three colours on the table.
    fn table(&mut self, mix: Mix) {
        let c = [mix.paper, mix.ink, mix.accent][self.colour];
        if rgb(self.hsv) != c {
            self.hsv = hsv(c)
        }
        self.agreed = format!("#{c:06x}");
        self.hex = TextEdit::new(self.agreed.clone())
    }
}
pub fn now(s: &Studio, still: bool) -> Moment {
    Moment::new(&s.g, s.meters, &s.flora, s.air.as_ref().and_then(|a| a.teller.borrow_mut().caption(&s.g.desk, still)))
}
fn look(s: &Studio) -> Look {
    let (layout, light) = s.air.as_ref().map_or((0, false), |a| (a.layout, a.light));
    Look { print: prints::find(&s.g.palette, s.g.mix), layout: &LAYOUTS[layout], light }
}
fn enter(s: &mut Studio, tx: &mut Tx, live: bool) {
    s.quiet();
    s.menu = None;
    let mut a = Air::new(live, &look(s).print);
    a.table(s.g.mix);
    s.air = Some(a);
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
    match Clip::new(&s.shared, look(s)) {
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
    let look = look(s);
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
    let (m, look) = (now(s, true), look(s));
    let name = format!("{}.png", title_of(&s.g.book.title));
    s.pick_path(tx, name, "Imagen PNG", "png", move |s, path| {
        aside(&s.shared, "Guardando la imagen…", move |_| {
            save_file(&path, &film::still(m, look)?)?;
            Ok("Imagen guardada".into())
        })
    })
}
pub fn paint(s: &mut Studio, name: &str) {
    s.with(|g| {
        g.palette = name.into();
        g.version += 1
    });
    s.keep()
}
fn blend(s: &mut Studio, c: u32) {
    let Some(a) = &mut s.air else { return };
    let mut mix = s.g.mix;
    *[&mut mix.paper, &mut mix.ink, &mut mix.accent][a.colour] = c;
    a.table(mix);
    s.with(|g| {
        g.mix = mix;
        g.palette = OWN.into();
        g.version += 1
    })
}
/// What is written in the box becomes the colour, once it is one.
pub fn agree(s: &mut Studio) {
    let Some(a) = &mut s.air else { return };
    if a.hex.text == a.agreed {
        return;
    }
    a.agreed = a.hex.text.clone();
    if let Some(c) = prints::hex(&a.agreed) {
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
    let print = look(s).print;
    let l = &LAYOUTS[a.layout];
    let shelf = if a.bare { None } else { a.shelf.then(|| shelf(s, a, k, (w - 40.).min(1160.))) };
    let below = if a.bare { 0. } else { BAR + 20. + shelf.as_ref().map_or(0., |s| s.1 + 10.) };
    let high = (h - below).max(120.);
    let edge = [print.colors[1], print.colors[0]];
    let mut kept = a.grain.borrow_mut();
    if kept.as_ref().is_none_or(|g| g.0 != edge) {
        *kept = Some((edge, riso::grain(edge[0], edge[1])))
    }
    let tile = 384. * (w / l.w).min(high / l.h);
    let picture = area([0., 0., w, high]).child(riso::picture(&now(s, still), &print, l, [w, high], still));
    let name = if a.bare { "Mostrar controles" } else { "Ocultar controles" };
    let screen = el()
        .size(w, high)
        .key("screen")
        .role("button")
        .label(format!("El jardín, dibujado en lofisounds · {name}"))
        .on_press(|s: &mut Studio, tx: &mut Tx| {
            tx.instant();
            s.air.as_mut().unwrap().bare ^= true
        });
    let mut b = riso::sheet(picture, &print, &kept.as_ref().unwrap().1, [w, h], tile).child(screen);
    if !a.bare {
        let wide = (w - 40.).min(1160.);
        let left = ((w - wide) / 2.).round();
        b = b.child(bar(s, a, k, wide).absolute(left, h - BAR - 14.));
        if let Some((e, tall)) = shelf {
            b = b.child(e.absolute(left, h - BAR - 24. - tall))
        }
    } else if a.live && millis() - a.began < 4500 {
        let ink = Color::srgb(print.colors[1]);
        b = b.child(row().size(w - 24., 20.).justify_end().child(words("F11 pantalla completa · Esc volver", 13., 500., ink)).absolute(0., h - 26.).inert())
    }
    music_first(b.children(menu(s, k)).key("root").on_key_up(key_up))
}
fn bar(s: &Studio, a: &Air, k: Kit, w: f32) -> El {
    let clip = a.clip.as_ref();
    let busy = clip.is_some() || !s.g.filming.is_empty();
    let l = &LAYOUTS[a.layout];
    let said = |light: bool| {
        let (w, h) = Look { print: PRINTS[0], layout: l, light }.size();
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
        .child(pick_in(k, "air-layout", "", "Formato de imagen", l.name, 70., LAYOUTS.iter().map(|l| l.name.into()).collect(), busy, |s, i| s.air.as_mut().unwrap().layout = i))
        .child(pick_in(k, "air-size", "", "Tamaño de imagen y vídeo", &said(a.light), 164., vec![said(false), said(true)], busy, |s, i| s.air.as_mut().unwrap().light = i == 1))
        .child(k.push("air-shelf", "", "Paletas", if a.shelf { Face::Lit } else { Face::Plain }, false, |s, _| s.air.as_mut().unwrap().shelf ^= true))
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
fn card(s: &Studio, k: Kit, p: Print, [x, y, w]: [f32; 3]) -> El {
    let on = s.g.palette == p.name;
    let c = p.colors.map(Color::srgb);
    let mut e = k
        .tap(format!("print-{}", p.name), p.label, [x, y, w, 46.], move |s, _| paint(s, p.name))
        .role("radio")
        .checked(on)
        .radius(8.)
        .fill(c[0])
        .border(if on { 2. } else { 1. }, if on { k.tone } else { white(0.12) })
        .child(label(p.label, [10., 5., w - 16., 18.], 12., 560., c[1]));
    for i in 0..5 {
        e = e.child(area([10. + 15. * i as f32, 27., 11., 11.]).radius(5.5).fill(c[2 + i]))
    }
    e
}
fn shelf(s: &Studio, a: &Air, k: Kit, w: f32) -> (El, f32) {
    let mine = s.g.palette == OWN;
    let table = if mine { 330. } else { 0. };
    let room = w - 28. - table;
    let across = (room / 158.).floor().max(1.);
    let wide = (room + 8.) / across - 8.;
    let cards: Vec<Print> = PRINTS.iter().filter(|p| p.dark == a.dark).copied().collect();
    let rows = cards.len().div_ceil(across as usize) as f32;
    let h = (56. + rows * 54. + 6.).max(if mine { 232. } else { 0. });
    let light = |dark: bool| move |s: &mut Studio, _: &mut Tx| s.air.as_mut().unwrap().dark = dark;
    let tabs = row().h(34.).px(3.).py(3.).gap(2.).child(k.pick("prints-light", "Claras", !a.dark, light(false))).child(k.pick("prints-dark", "Oscuras", a.dark, light(true)));
    let head = row()
        .size(w - 28., 36.)
        .gap(12.)
        .items_center()
        .child(k.plane(tabs, Plane::Inset, 10.))
        .child(el().grow(1.))
        .child(k.push("mix", "", if s.g.mix == Mix::default() { "Mezclar la tuya" } else { "Tu mezcla" }, if mine { Face::Lit } else { Face::Plain }, false, |s, _| paint(s, OWN)));
    let mut b = k.plane(el().size(w, h), Plane::Floating, 14.).role("radiogroup").label("Paletas de lofisounds").child(head.absolute(14., 11.));
    for (i, p) in cards.into_iter().enumerate() {
        let (x, y) = ((i % across as usize) as f32, (i / across as usize) as f32);
        b = b.child(card(s, k, p, [14. + x * (wide + 8.), 56. + y * 54., wide]))
    }
    if mine {
        b = b.child(table_of(s, a, k).absolute(w - table, 56.))
    }
    (b, h)
}
/// The three colours, and the one on the table.
fn table_of(s: &Studio, a: &Air, k: Kit) -> El {
    let mix = s.g.mix;
    let mut e = area([0., 0., 316., 170.]);
    for (i, (name, c)) in [("Papel", mix.paper), ("Tinta", mix.ink), ("Acento", mix.accent)].into_iter().enumerate() {
        let on = a.colour == i;
        let swatch = k
            .tap(format!("mix-{i}"), name, [0., 36. * i as f32, 98., 32.], move |s, _| {
                let mix = s.g.mix;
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
    let said = if mix.reads() { "Se lee bien" } else { "Separa más el papel y la tinta para leer." };
    e.child(words(said, 12., 460., if mix.reads() { k.muted } else { k.caution }).wrap().w(106.).absolute(212., if mix.reads() { 145. } else { 132. }))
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
