// SPDX-License-Identifier: GPL-3.0-only
//! The manual, and the exercise of a page tucked into the instrument. The
//! lessons are those of the web; `HERE` puts them in the words of this window.
use crate::{
    app::*,
    kit::*,
    parts::words,
    pieces::is_black,
    pen::{DELA, MONO, Pen, dial},
};
use garden_core::music::note;
use crate::tongue::{Told, english, text};
use rune::{Align, Color, El, Key, KeyEvent, ScrollSpec, Span, TextStyle, Tx, canvas, el, row};
use serde_json::Value;
use std::sync::OnceLock;

pub struct Lesson {
    pub title: String,
    pub panel: String,
    key: String,
    intro: String,
    items: Vec<[String; 2]>,
    pub steps: Vec<String>,
    tip: String,
}
/// What only a browser has, and what it is called here.
pub const HERE: &[(&str, &str)] = &[
    (
        "Elige un audio y pulsa **Al plato A** o **Al plato B**. **Cargar audio** trae los tuyos, hasta noventa segundos cada uno. Se quedan en la caja de este equipo y también viajan en tu semilla.",
        "Pulsa **A** o **B** junto a un audio para ponerlo en ese plato. **Cargar audio** trae los tuyos, hasta noventa segundos cada uno, o suéltalos aquí. Se quedan en la caja, donde también los encuentran los agentes, y viajan en tu semilla.",
    ),
    ("solo necesitas un navegador y algo de volumen", "solo necesitas algo de volumen"),
    (
        "Para cambiar la tinta pulsa la muestra de color al pie. **Seguir a lofisons** recupera el tema del sitio.",
        "Al pie eliges la paleta de la ventana, su acento y el grano de **Papel**.",
    ),
    ("Pulsa **Enfocar** para reunir las teclas, los acordes y **Grabar**. Desliza el dedo", "Desliza la mano"),
    (
        "El deslizador cambia el nivel. La columna a su lado mide la señal. **Pan** la mueve entre izquierda y derecha.",
        "El fader cambia el nivel. La columna a su lado mide la señal. La perilla de arriba la mueve entre izquierda y derecha.",
    ),
    (
        "Toca un espacio para escribir. Arrastra una nota para moverla o su borde derecho para alargarla. La barra inferior ajusta la fuerza. Supr elimina la elegida.",
        "Con **Escribir**, toca un espacio y arrastra para darle duración a la nota. Muévela o alarga su borde derecho. En **VEL** ajustas la fuerza. **Borrar** o Supr elimina la elegida.",
    ),
    ("**↓ .garden** descarga tu proyecto.", "**↓ .garden** guarda tu proyecto donde tú digas."),
    (
        "Desde la web, Copiar enlace comparte semillas pequeñas sin muestras. Quien recibe el enlace decide si abre la copia.",
        "**Copiar enlace** comparte semillas pequeñas sin muestras, y se abren en la web sin instalar nada. **Abrir enlace** trae las de otra persona.",
    ),
    ("Conecta el dispositivo y pulsa **MIDI**. Acepta el permiso del navegador.", "Conecta el dispositivo y pulsa **MIDI**. Puedes conectarlo con la ventana abierta."),
    ("La asignación se guarda en este navegador", "La asignación se guarda en este equipo"),
    ("En **Mapear**, elige", "En la lista de destinos elige"),
    (
        "Para Web MIDI, usa un navegador compatible como Chrome o Edge en HTTPS o localhost. Si una nota",
        "Si tu controlador no aparece, cierra los otros programas que lo estén usando. Si una nota",
    ),
    (
        "**Grabar vídeo** captura desde ahora. **Guardar vídeo** termina el clip. Con escenas, **Vídeo de canción** empieza en la primera y termina al apagarse el eco. El sonido sale directamente del instrumento.",
        "**Grabar vídeo** captura lo que tocas desde ahora y **Guardar vídeo** termina el clip. **Vídeo de la canción** la filma aparte, de la primera escena al último eco, sin que tengas que esperarla ni oírla.",
    ),
    ("Pulsa **Vídeo de canción**. Deja visible la pestaña.", "Pulsa **Vídeo de la canción** y di dónde guardarlo."),
    ("Busca el archivo en tus descargas. Prueba después", "Mientras se hace puedes seguir tocando. Prueba después"),
    (
        "El navegador decide si puede grabar WebM o MP4. El clip se cierra al llegar a unos 240 MB. Para una sesión larga usa la pantalla con OBS.",
        "Los vídeos son MP4, listos para subir. Para transmitir en directo usa **Al aire** y captura la ventana con OBS.",
    ),
];
/// The same for the English lessons, that tell the web as it is.
pub const HERE_EN: &str = include_str!("here.en.json");
pub fn lessons() -> &'static [Lesson] {
    static ALL: [OnceLock<Vec<Lesson>>; 2] = [const { OnceLock::new() }; 2];
    let english = english();
    ALL[english as usize].get_or_init(|| {
        let mut raw = if english { include_str!("../../../src/lessons.en.json") } else { include_str!("../../../src/lessons.json") }.to_owned();
        if english {
            for [from, to] in serde_json::from_str::<Vec<[String; 2]>>(HERE_EN).expect("the words of the window") {
                raw = raw.replace(&from, &to)
            }
        } else {
            for (from, to) in HERE {
                raw = raw.replace(from, to)
            }
        }
        let all: Vec<Value> = serde_json::from_str(&raw).expect("lessons");
        let word = |v: &Value| v.as_str().unwrap_or_default().to_owned();
        let list = |v: &Value| v.as_array().cloned().unwrap_or_default();
        all.iter()
            .map(|l| Lesson {
                title: word(&l["title"]),
                panel: word(&l["panel"]),
                key: word(&l["key"]),
                intro: word(&l["intro"]),
                items: list(&l["items"]).iter().map(|i| [word(&i[0]), word(&i[1])]).collect(),
                steps: list(&l["steps"]).iter().map(word).collect(),
                tip: word(&l["tip"]),
            })
            .collect()
    })
}
pub fn open(s: &mut Studio, tx: &mut Tx) {
    s.quiet();
    s.menu = None;
    let here = lessons().iter().position(|l| l.panel == s.page.name() && s.page != Page::Bloom);
    s.lesson = Some(s.exercise.map_or(here.unwrap_or(0), |e| e.0));
    tx.instant()
}
/// Goes where the lesson happens, and leaves its steps in sight. It never
/// changes a patch, starts the sound or records a note.
fn visit(s: &mut Studio, tx: &mut Tx) {
    let Some(i) = s.lesson.take() else { return };
    let panel = &lessons()[i].panel;
    match Page::ALL.into_iter().find(|p| p.name() == panel) {
        Some(page) => {
            s.exercise = Some((i, 0));
            s.go(page)
        }
        None => {
            s.exercise = None;
            crate::air::open(s, tx)
        }
    }
}
/// A text with its strong words.
fn said(k: Kit, v: &str, size: f32, w: f32, c: Color) -> El {
    let (mut plain, mut strong) = (String::new(), vec![]);
    for (i, part) in v.split("**").enumerate() {
        let from = plain.len();
        plain.push_str(part);
        if i % 2 == 1 {
            strong.push(Span::new(from, plain.len()).bold().color(k.ink))
        }
    }
    rune::text(plain).font(TextStyle::new(size, 430.).lh(size * 1.5)).color(c).spans(strong).wrap().w(w)
}
fn page(k: Kit, i: usize, w: f32) -> El {
    let l = &lessons()[i];
    let title = rune::text(l.title.clone()).font(TextStyle::new(26., 400.).family(DELA).lh(34.)).color(k.ink);
    let mut e = rune::col()
        .w(w)
        .gap(14.)
        .child(words(format!("{:02} / {}", i + 1, l.panel), 12.5, 520., k.tone))
        .child(title)
        .child(said(k, &l.intro, 15., w, k.muted.blend(k.ink, 0.5)))
        .child(k.plane(el().size(w, w * 122. / 600. + 24.), Plane::Inset, 0.).child(diagram(&l.key, k, w - 24.).absolute(12., 12.)));
    let half = (w - 28.) / 3.;
    let mut three = row().w(w).gap(14.).items_start();
    for [name, v] in &l.items {
        three = three.child(rune::col().w(half).gap(5.).child(words(name.clone(), 14., 600., k.ink)).child(said(k, v, 13.5, half, k.muted)))
    }
    let mut steps = rune::col().w(w - 40.).gap(10.).child(words("Pruébalo", 15., 600., k.ink));
    for (n, step) in l.steps.iter().enumerate() {
        let number = text(format!("{}", n + 1)).font(TextStyle::new(13., 560.).family(FIGURES)).color(k.tone).w(18.).pt(2.);
        steps = steps.child(row().w(w - 40.).items_start().child(number).child(said(k, step, 14., w - 58., k.muted.blend(k.ink, 0.6))))
    }
    e = e.child(three).child(k.plane(el().w(w).px(20.).py(16.), Plane::Inset, 0.).child(steps));
    e.child(said(k, &l.tip, 13.5, w, k.muted)).child(el().h(8.))
}
pub fn view(s: &Studio, k: Kit, w: f32, h: f32) -> Option<El> {
    let i = s.lesson?;
    let all = lessons();
    let shut = |s: &mut Studio, tx: &mut Tx| {
        s.lesson = None;
        tx.instant()
    };
    let (bw, bh) = ((w - 60.).min(1040.), (h - 40.).min(860.));
    let side = 238.;
    let mut list = rune::col().w(side - 20.).gap(2.).role("tablist").named("Temas del manual");
    for (n, l) in all.iter().enumerate() {
        let on = n == i;
        let e = k
            .pressable(row().size(side - 20., 34.).px(10.).gap(10.).items_center(), format!("lesson-{n}"), &*l.title)
            .role("tab")
            .a11y_selected(on)
            .on_press(move |s: &mut Studio, tx: &mut Tx| {
                s.lesson = Some(n);
                tx.instant()
            });
        let e = if on { e.fill(k.raised) } else { e.hover(veil(0.06)) };
        let number = text(format!("{:02}", n + 1)).font(TextStyle::new(11., 500.).family(FIGURES)).color(if on { k.tone } else { k.muted });
        list = list.child(e.child(number).child(words(l.title.clone(), 13., 500., if on { k.ink } else { k.muted }).truncate()))
    }
    let turn = move |by: i32| {
        move |s: &mut Studio, tx: &mut Tx| {
            s.lesson = Some((i as i32 + by).clamp(0, lessons().len() as i32 - 1) as usize);
            tx.instant()
        }
    };
    let foot = row()
        .size(bw - side - 48., 36.)
        .gap(10.)
        .items_center()
        .child(k.push("lesson-back", "left", "", Look::Plain, i == 0, turn(-1)).named("Tema anterior"))
        .child(text(format!("{:02} / {}", i + 1, all.len())).font(TextStyle::new(13., 520.).family(FIGURES)).color(k.ink))
        .child(k.push("lesson-next", "right", "", Look::Plain, i + 1 == all.len(), turn(1)).named("Tema siguiente"))
        .child(el().grow(1.))
        .child(k.push("lesson-go", "", &format!("Ir a {}", all[i].panel), Look::Primary, false, visit));
    let room = bw - side - 48.;
    let b = k
        .plane(area([(w - bw) / 2., (h - bh) / 2., bw, bh]), Plane::Floating, 0.)
        .role("dialog")
        .named("Manual de Modular Garden")
        .child(k.loud("Manual", [24., 18., 150., 28.], 19.))
        .child(list.absolute(14., 62.))
        .child(area([side, 0., 1., bh]).fill(k.line))
        .child(
            area([side + 8., 0., bw - side - 8., bh - 62.]).child(
                el().key(format!("lesson-page-{i}"))
                    .size(bw - side - 8., bh - 62.)
                    .scroll(ScrollSpec::default())
                    .scroll_edge_fade(12.)
                    .child(el().w(bw - side - 8.).px(16.).pt(26.).child(page(k, i, room))),
            ),
        )
        .child(foot.absolute(side + 24., bh - 50.))
        .child(k.push("lesson-close", "close", "", Look::Quiet, false, shut).named("Cerrar manual").absolute(bw - 46., 12.));
    let keys = move |s: &mut Studio, ev: &KeyEvent, tx: &mut Tx| {
        match ev.key {
            Key::Escape => shut(s, tx),
            Key::Left | Key::PageUp => turn(-1)(s, tx),
            Key::Right | Key::PageDown => turn(1)(s, tx),
            _ => return false,
        }
        true
    };
    Some(area([0., 0., w, h]).fill(Color::srgb(0).alpha(0.55)).modal_tx(true, shut).key_layer(keys).child(b))
}
/// The step at hand, over the instrument.
pub fn exercise(s: &Studio, k: Kit, w: f32) -> Option<El> {
    let (i, step) = s.exercise?;
    let l = &lessons()[i];
    let done = step + 1 == l.steps.len();
    let to = move |step: usize| move |s: &mut Studio, _: &mut Tx| s.exercise = Some((i, step));
    let close = |s: &mut Studio, _: &mut Tx| s.exercise = None;
    let title = k.push("exercise-title", "", &format!("{:02} / {}", i + 1, l.title), Look::Quiet, false, open).hint("Abrir esta página del manual");
    let count = text(format!("{}/{}", step + 1, l.steps.len())).font(TextStyle::new(12.5, 560.).family(FIGURES)).color(k.tone);
    let next = if done {
        k.push("exercise-next", "", "Listo", Look::Primary, false, close)
    } else {
        k.push("exercise-next", "right", "", Look::Plain, false, to(step + 1)).named("Paso siguiente")
    };
    let line = row()
        .size(w, 58.)
        .px(12.)
        .gap(10.)
        .items_center()
        .child(title)
        .child(count)
        .child(said(k, &l.steps[step], 13.5, w - 460., k.muted.blend(k.ink, 0.5)).align_y(Align::Center).key("exercise-step"))
        .child(el().grow(1.))
        .child(k.push("exercise-back", "left", "", Look::Plain, step == 0, to(step.saturating_sub(1))).named("Paso anterior"))
        .child(next)
        .child(k.push("exercise-close", "close", "", Look::Quiet, false, close).named("Cerrar ejercicio"));
    Some(k.plane(el().size(w, 58.), Plane::Inset, 0.).role("region").named("Ejercicio del manual").child(line))
}

// ---- The drawings, on a sheet of 600 by 122 ----

fn diagram(id: &str, k: Kit, w: f32) -> El {
    let z = w / 600.;
    let mut pen = Pen::new(z);
    let g = &mut pen;
    let (ink, paper) = (k.ink.alpha(0.92), k.face);
    let [accent, pink, blue, green, amber] = [0, 1, 2, 3, 4].map(|i| k.band(i));
    let on = k.over(k.tone);
    let tag = |g: &mut Pen, x: f32, y: f32, v: &str, size: f32, c: Color| g.label(v, x, y, size, MONO, c);
    let boxed = |g: &mut Pen, x: f32, y: f32, w: f32, h: f32, fill: Color| {
        g.quad(x, y, w, h, fill);
        g.frame(x, y, w, h, 1.5, ink)
    };
    let arrow = |g: &mut Pen, x: f32, y: f32, c: Color| {
        g.line(x, y, x + 47., y, 2.4, c);
        g.stroke(&[[x + 38., y - 7.], [x + 47., y], [x + 38., y + 7.]], false, 2.4, c)
    };
    match id {
        "bloom" => {
            let whites: Vec<i32> = (48..72).filter(|n| !is_black(*n)).collect();
            for (i, n) in whites.iter().enumerate() {
                let x = 34. + 38. * i as f32;
                let lit = [48, 52, 55, 59, 62].contains(n);
                boxed(g, x, 9., 38., 104., if lit { amber } else { paper });
                tag(g, x + 19., 103., &note(*n), 13., if lit { on } else { ink })
            }
            for (i, n) in whites.iter().enumerate().skip(1) {
                if is_black(n - 1) {
                    g.quad(34. + 38. * i as f32 - 12., 9., 24., 59., ink)
                }
            }
        }
        "drums" => {
            let hits: [&[usize]; 3] = [&[0, 8], &[4, 12, 15], &[0, 4, 7, 10, 13]];
            for (i, name) in ["BD", "SD", "HH"].into_iter().enumerate() {
                let y = 29. + 32. * i as f32;
                tag(g, 29., y + 19., name, 15., ink);
                for j in 0..16 {
                    boxed(g, 52. + 33.5 * j as f32, y, 29.5, 24., if hits[i].contains(&j) { [accent, pink, blue][i] } else { paper })
                }
            }
            for j in 0..16 {
                tag(g, 67. + 33.5 * j as f32, 20., &(j + 1).to_string(), 13., ink)
            }
            g.line(565., 61., 565., 85., 2., on);
            g.line(573., 61., 573., 85., 2., on)
        }
        "plates" => {
            for (i, x) in [82f32, 518.].into_iter().enumerate() {
                let tone = [accent, blue][i];
                g.dot(x, 61., 54., Some(paper), Some((ink, 1.8)));
                for j in 0..56 {
                    let t = j as f32 / 56. * std::f32::consts::TAU;
                    let far = 40. + 10. * (t * 7. + i as f32).sin().abs();
                    let c = if j < [22, 39][i] { tone } else { ink.alpha(0.35) };
                    g.line(x + 38. * t.sin(), 61. - 38. * t.cos(), x + far * t.sin(), 61. - far * t.cos(), 1.8, c)
                }
                g.dot(x, 61., 20., None, Some((ink, 1.5)));
                g.dot(x, 61., 5., None, Some((ink, 1.5)));
                tag(g, [165., 435.][i], 68., ["A", "B"][i], 20., ink)
            }
            g.line(200., 61., 400., 61., 5., ink);
            for i in 0..5 {
                let x = 200. + 50. * i as f32;
                g.line(x, 80., x, if i % 2 == 0 { 90. } else { 86. }, 1.5, ink)
            }
            boxed(g, 246., 42., 26., 38., paper);
            g.line(259., 46., 259., 76., 2.5, accent)
        }
        "growth" | "midi" => {
            let all: &[(&str, f32)] = if id == "growth" {
                &[("DENS", 0.45), ("CAMBIO", 0.28), ("MEM", 0.8), ("DERIVA", 0.05), ("TENS", 0.25), ("PULSO", 0.18), ("CICLO", 0.11)]
            } else {
                &[("CC 20", 0.16), ("CC 38", 0.3), ("CC 66", 0.52), ("CC 88", 0.69)]
            };
            let each = 600. / all.len() as f32;
            for (i, (name, v)) in all.iter().enumerate() {
                let x = each * (i as f32 + 0.5);
                dial(g, x, 50., 71., *v, ink, paper, blue);
                tag(g, x, 107., name, 14., ink);
                if id == "midi" && i < 3 {
                    arrow(g, x + 49., 48., if i == 1 { accent } else { ink })
                }
                if id == "midi" && i == 2 {
                    g.dot(x, 50., 44., None, Some((accent, 2.8)))
                }
            }
        }
        "sound" => {
            let [a, d, s, r] = [0.88f32, 0.85, 0.5, 0.8];
            let mut at = 0.;
            let points = [(0., 0.), (a * 0.22, 1.), (d * 0.22, s), (0.3, s), (r * 0.26, 0.)].map(|(by, high)| {
                at += by;
                [at, high]
            });
            let line: Vec<_> = points.iter().map(|p| [45. + 535. * p[0] / at, 88. - p[1] * 78.]).collect();
            g.fill(line.clone(), amber.alpha(0.52));
            g.stroke(&line, true, 2.5, ink);
            for (i, [x, y]) in line.iter().enumerate().skip(1) {
                boxed(g, x - 6., y - 6., 12., 12., if i == 3 { ink } else { paper });
                tag(g, *x, 113., ["A", "D", "S", "R"][i - 1], 17., ink)
            }
        }
        "ensemble" => {
            g.quad(227., 5., 146., 34., ink);
            tag(g, 300., 28., "BLOOM · C", 18., paper);
            g.line(300., 39., 300., 56., 2., ink);
            g.line(71., 56., 529., 56., 2., ink);
            for (i, name) in ["PAD", "BAJO", "LEAD", "AIRE"].into_iter().enumerate() {
                let x = 10. + 152. * i as f32;
                g.line(x + 62., 56., x + 62., 74., 2., ink);
                g.frame(x, 74., 124., 39., 1.5, ink);
                g.dot(x + 18., 94., 7., Some([pink, green, blue, amber][i]), Some((ink, 1.5)));
                tag(g, x + 76., 99., name, 16., ink)
            }
        }
        "motion" => {
            g.frame(12., 7., 245., 106., 1.5, ink);
            let knots = [[12., 86.], [48., 91.], [91., 78.], [112., 47.], [139., 65.], [176., 60.], [210., 30.]];
            let curve: Vec<[f32; 2]> = (0..knots.len() - 1)
                .flat_map(|i| {
                    let p = move |j: i32| knots[(i as i32 + j).clamp(0, knots.len() as i32 - 1) as usize];
                    (0..10).map(move |s| {
                        let t = s as f32 / 10.;
                        [0, 1].map(|c| {
                            let (a, b, d, e) = (p(-1)[c], p(0)[c], p(1)[c], p(2)[c]);
                            b + 0.5 * t * (d - a + t * (2. * a - 5. * b + 4. * d - e + t * (3. * (b - d) + e - a)))
                        })
                    })
                })
                .chain([knots[6]])
                .collect();
            g.stroke(&curve, false, 2.8, accent);
            g.line(12., 30., 257., 30., 1.5, ink);
            g.line(210., 7., 210., 113., 1.5, ink);
            boxed(g, 203., 23., 14., 14., paper);
            arrow(g, 271., 60., ink);
            for (i, (name, v)) in [("CORTE", 0.8), ("ECO", 0.7)].into_iter().enumerate() {
                let x = 381. + 134. * i as f32;
                dial(g, x, 50., 71., v, ink, paper, blue);
                tag(g, x, 106., name, 15., ink)
            }
        }
        "watch" => {
            for (i, (x, w)) in [(14., 196.), (286., 108.), (476., 61.)].into_iter().enumerate() {
                g.frame(x, 7., w, 108., 1.5, ink);
                g.dot(x + w / 2., 48., 25., Some([blue, pink, green][i]), Some((ink, 1.5)));
                g.dot(x + w / 2., 48., 8., Some(paper), Some((ink, 1.5)));
                tag(g, x + w / 2., 99., ["16:9", "1:1", "9:16"][i], 15., ink)
            }
        }
        "harvest" => {
            for i in 0..110 {
                let t = i as f32;
                let a = 43. * (0.3 + 0.7 * (t * 0.7).cos().abs()) * (0.18 + 0.82 * (t * 0.135).sin().powi(2));
                g.line(18. + t * 5.15, 61. - a, 18. + t * 5.15, 61. + a, 3., if i > 63 { accent } else { ink })
            }
            g.frame(342., 8., 245., 106., 1.5, ink);
            g.fill(vec![[342., 8.], [355., 8.], [342., 21.]], ink);
            g.fill(vec![[587., 114.], [574., 114.], [587., 101.]], ink)
        }
        "roll" => {
            for i in 0..17 {
                let x = 13. + 35.8 * i as f32;
                g.line(x, 8., x, 112., 1.5, ink.alpha(if i % 4 > 0 { 0.28 } else { 1. }))
            }
            for i in 0..9 {
                let y = 8. + 13. * i as f32;
                g.line(13., y, 586., y, 1.5, ink.alpha(0.4))
            }
            for (i, v) in [0, 7, 0, 4, 5, 0, 2, 4, 0, 1, 0, 4, 3, 0, 6, 5].into_iter().enumerate() {
                if v > 0 {
                    boxed(g, 13. + 35.8 * i as f32, 8. + 13. * v as f32, if i % 3 > 0 { 35. } else { 70. }, 13., if v == 2 { ink } else { blue })
                }
            }
            g.line(228., 8., 228., 112., 3., accent)
        }
        "record" | "harmony" => {
            for i in 0..17 {
                let x = 17. + 35.3 * i as f32;
                g.line(x, 22., x, 104., 1.5, ink.alpha(if i % 4 > 0 { 0.23 } else { 1. }))
            }
            let four = id == "harmony";
            let names: &[&str] = if four { &["Am7", "Fmaj7", "Cmaj7", "G7"] } else { &["C", "F"] };
            for (i, name) in names.iter().enumerate() {
                let (x, w) = if four { (17. + 141.2 * i as f32, 141.) } else { (17. + 317.7 * i as f32, 211.) };
                boxed(g, x, 35., w, 55., [pink, blue, amber, green][i]);
                tag(g, x + w / 2., 70., name, 23., on);
                if four {
                    tag(g, x + 70., 18., ["VI", "IV", "I", "V"][i], 15., ink)
                }
            }
            if !four {
                tag(g, 281., 67., "PAUSA", 15., ink)
            }
        }
        _ => {
            for (i, (name, x, w)) in [("Luz", 0., 144.), ("Mesas", 144., 288.), ("La última taza", 432., 144.)].into_iter().enumerate() {
                boxed(g, 12. + x, 6., w, 32., [blue, pink, amber][i]);
                tag(g, 12. + x + w / 2., 28., name, 15., on)
            }
            for i in 0..8 {
                let x = 12. + 72. * i as f32;
                g.line(x, 38., x, 115., 1.5, ink.alpha(0.45))
            }
            for i in 0..32 {
                g.quad(12. + 18. * i as f32, 51. + [8., 0., 0., 16.][i / 4 % 4], 16., 11., blue)
            }
            for i in 0..16 {
                g.quad(156. + 18. * i as f32, 88. + (i % 2) as f32 * 10., 16., 10., accent)
            }
        }
    }
    let h = 122. * z;
    el().size(w, h).clip_rounded(0.).inert().child(canvas(pen.shape.view_box(w, h)).size(w, h).absolute(0., 0.)).children(pen.words)
}
