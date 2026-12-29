// SPDX-License-Identifier: GPL-3.0-only
//! The whole window without a screen: hands that press it, and pictures of it.
use crate::{
    app::{self, Page, Studio},
    audio,
    library::Library,
    prints::Colours,
    session::{Session, lock},
    stage::{LAYOUTS, Look, Scene},
};
use garden_core::examples::examples;
use serde_json::json;
use rune::{Env, Key, KeyEvent, Runtime, render::cpu_boot};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

pub struct Hand {
    pub rt: Runtime<Studio>,
    size: (u32, u32),
    root: PathBuf,
}
impl Drop for Hand {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.root);
    }
}
impl Hand {
    pub fn new(name: &str, w: u32, h: u32) -> Self {
        let root = std::env::temp_dir().join(format!("garden-hand-{name}-{}", std::process::id()));
        let shared = Arc::new(Mutex::new(Session::new(audio::open(true), Library::at(root.clone()))));
        let env = Env { scale: 1., system_dark: false };
        let mut rt = crate::spec().with_init(move || Studio::new(shared)).headless_runtime((w as f32, h as f32), env);
        rt.frame(0.016);
        Self { rt, size: (w, h), root }
    }
    pub fn spin(&mut self, ms: u64) {
        let end = Instant::now() + Duration::from_millis(ms);
        while Instant::now() < end {
            std::thread::sleep(Duration::from_millis(12));
            self.rt.frame(0.016);
        }
    }
    fn land(&mut self) {
        for _ in 0..40 {
            self.rt.frame(0.016);
        }
    }
    pub fn click(&mut self, key: &str) {
        self.land();
        let (x, y) = self.rt.find(key).unwrap_or_else(|| panic!("Missing {key}"));
        self.rt.pointer_down(x, y);
        self.rt.frame(0.016);
        self.rt.pointer_up(x, y);
        self.rt.frame(0.016);
    }
    pub fn drag(&mut self, key: &str, a: [f32; 2], b: [f32; 2]) {
        self.land();
        let [x, y, w, h] = self.rt.presented(key).unwrap_or_else(|| panic!("Missing {key}")).0;
        let at = |t: f32| (x + w * (a[0] + (b[0] - a[0]) * t), y + h * (a[1] + (b[1] - a[1]) * t));
        self.rt.pointer_down(at(0.).0, at(0.).1);
        for i in 0..=6 {
            self.rt.pointer_move(at(i as f32 / 6.).0, at(i as f32 / 6.).1);
            self.rt.frame(0.016);
        }
        self.rt.pointer_up(at(1.).0, at(1.).1);
        self.rt.frame(0.016);
    }
    pub fn key(&mut self, name: &str, down: bool) {
        let key = match name {
            "enter" => Key::Enter,
            "esc" => Key::Escape,
            "up" => Key::Up,
            "down" => Key::Down,
            c => Key::Text(c.into()),
        };
        let ev = KeyEvent { key, mods: Default::default() };
        if down {
            self.rt.key(ev);
        } else {
            self.rt.key_up(ev);
        }
        self.rt.frame(0.016);
    }
    pub fn press(&mut self, name: &str) {
        self.key(name, true);
        self.key(name, false)
    }
    pub fn go(&mut self, page: Page) {
        self.click(&format!("page-{}", page as usize));
        assert!(self.rt.state.page == page)
    }
    pub fn picture(&mut self, name: &str) {
        let Some(dir) = std::env::var_os("GARDEN_PICTURES").map(PathBuf::from) else { return };
        self.land();
        let (w, h) = self.size;
        let rt = &mut self.rt;
        let scene = cpu_boot::Scene::new(&rt.instances, &rt.text.atlas, &rt.images, (w, h), [0.; 4])
            .fade_stops(rt.fade_stops())
            .backdrop_filters(rt.backdrop_filters())
            .spatial_nodes(rt.spatial_nodes());
        let mut pixels = vec![0u8; (w * h * 4) as usize];
        cpu_boot::paint(&scene, &mut cpu_boot::Target::new(&mut pixels, w, h), 2).expect("paint");
        for px in pixels.chunks_exact_mut(4) {
            px.swap(0, 2)
        }
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(format!("{name}.png")), rune::encode_png_rgba8(w, h, &pixels).unwrap()).unwrap();
    }
}
fn look(palette: &str, shape: usize, light: bool) -> Look {
    let print = Colours { palette: palette.into(), ..Default::default() }.print();
    Look { print, layout: LAYOUTS[shape].1, light, scene: Scene::Garden, camera: true, still: false }
}
/// Every page draws, in several palettes, with music in it.
#[test]
fn shows_every_page() {
    let mut h = Hand::new("pages", 1440, 1640);
    let shared = h.rt.state.shared.clone();
    lock(&shared).open(examples()[0].clone());
    h.spin(120);
    for page in Page::ALL {
        h.go(page);
        h.picture(&format!("{}", page as usize))
    }
    for look in ["orchid", "lofisons-light"] {
        h.rt.update(|s, _| s.finish = look.into());
        for page in [Page::Bloom, Page::Garden, Page::Drums, Page::Sound] {
            h.go(page);
            h.picture(&format!("{look}-{}", page as usize))
        }
    }
    h.press(" ");
    h.spin(900);
    assert!(h.rt.state.g.running && h.rt.state.g.tick >= 0);
    h.go(Page::Drums);
    h.picture("playing");
    h.press("esc");
    h.spin(60);
    assert!(!h.rt.state.g.running)
}
#[test]
fn goes_on_air() {
    let mut h = Hand::new("air", 1920, 1080);
    let shared = h.rt.state.shared.clone();
    lock(&shared).open(examples()[1].clone());
    h.spin(80);
    h.press(" ");
    h.click("air");
    h.spin(2200);
    assert!(h.rt.state.air.is_some());
    let began = Instant::now();
    for _ in 0..60 {
        h.rt.update(|s, tx| { app::poll(s, f64::MAX, tx); });
        h.rt.frame(0.033);
    }
    println!("one frame on air: {:.2} ms", began.elapsed().as_secs_f64() * 1000. / 60.);
    h.picture("air");
    for p in ["lofisons-dark", "catppuccin-dark", "ume"] {
        lock(&shared).colours.palette = p.into();
        lock(&shared).version += 1;
        h.spin(60);
        h.picture(&format!("air-{p}"))
    }
    h.press("esc");
    h.spin(40);
    assert!(h.rt.state.air.is_none());
    assert!(h.rt.state.g.running, "leaving the air does not stop the music")
}
/// A whole song on film, in the three shapes: `GARDEN_PICTURES` keeps them.
#[test]
fn films_a_song() {
    use crate::film;
    let mut h = Hand::new("film", 1440, 900);
    let shared = h.rt.state.shared.clone();
    let mut book = examples()[0].clone();
    book.scenes.truncate(2);
    for s in &mut book.scenes {
        s.bars = 1;
        s.repeats = 1
    }
    let dir = std::env::var_os("GARDEN_PICTURES").map_or_else(|| h.root.clone(), PathBuf::from);
    let _ = std::fs::create_dir_all(&dir);
    let library = lock(&shared).library.clone();
    let long = crate::export::seconds(&book.scenes) + 1.6;
    for (i, (name, light)) in [("plata", true), ("lofisons-light", true), ("propia", true)].into_iter().enumerate() {
        let look = look(name, i, light);
        let path = dir.join(format!("film-{i}.mp4"));
        let began = Instant::now();
        film::song(&shared, library.clone(), book.clone(), None, look, path.clone());
        while !lock(&shared).filming.is_empty() {
            h.spin(50)
        }
        println!("{:.1} s of film in {:.1} s · {}", long, began.elapsed().as_secs_f64(), lock(&shared).status);
        assert!(lock(&shared).status.starts_with("Vídeo guardado"));
        assert!(std::fs::metadata(&path).unwrap().len() > 100_000)
    }
}
#[test]
fn reads_the_manual() {
    let raw = include_str!("../../../src/lessons.json");
    for (from, _) in crate::manual::HERE {
        assert_eq!(raw.matches(from).count(), 1, "The lessons changed: {from}")
    }
    let raw = include_str!("../../../src/lessons.en.json");
    for [from, _] in serde_json::from_str::<Vec<[String; 2]>>(crate::manual::HERE_EN).unwrap() {
        assert_eq!(raw.matches(&from).count(), 1, "The lessons changed: {from}")
    }
    let mut h = Hand::new("manual", 1440, 940);
    h.key("?", true);
    let all = crate::manual::lessons();
    assert_eq!(h.rt.state.lesson, Some(0));
    for i in 0..all.len() {
        h.click(&format!("lesson-{i}"));
        h.picture(&format!("manual-{i}"))
    }
    h.click("lesson-3");
    h.click("lesson-go");
    assert!(h.rt.state.page == Page::Bloom && h.rt.state.exercise == Some((3, 0)) && h.rt.state.lesson.is_none());
    h.picture("exercise");
    for _ in 1..all[3].steps.len() {
        h.click("exercise-next")
    }
    h.click("exercise-next");
    assert!(h.rt.state.exercise.is_none());
    h.click("manual");
    h.press("esc");
    assert!(h.rt.state.lesson.is_none())
}
#[test]
fn shares_a_garden() {
    use crate::links;
    let book = examples()[0].clone();
    let link = links::share(&book).unwrap();
    assert!(link.starts_with("https://lofisons.com/modular-garden/app/#garden="));
    assert!(*links::open(&format!("mira {link} \n")).as_ref().unwrap() == book);
    assert!(links::open("https://lofisons.com/modular-garden/app/#seed=cafe").is_ok());
    assert!(links::open(&link[..link.len() - 40]).is_err() && links::open("hola").is_err());
    let mut h = Hand::new("links", 1440, 940);
    h.go(Page::Seeds);
    h.click("open-link");
    h.rt.update(|s, _| s.field = rune::TextEdit::new(link));
    h.press("enter");
    assert_eq!(h.rt.state.g.book.title, book.title);
    h.picture("links")
}
#[test]
fn keeps_its_own_colours() {
    let mut h = Hand::new("colours", 1440, 940);
    let shared = h.rt.state.shared.clone();
    lock(&shared).open(examples()[0].clone());
    h.click("page-air");
    h.spin(200);
    h.picture("house");
    h.click("air-shelf");
    h.picture("house-shelf");
    h.click("mix");
    h.click("mix-0");
    h.drag("mix-plane", [0.5, 0.5], [0.2, 0.9]);
    h.drag("mix-hue", [0.1, 0.5], [0.5, 0.5]);
    let c = &h.rt.state.g.colours;
    assert!(c.palette == "propia" && c.mix != Colours::default().mix);
    h.rt.update(|s, tx| {
        s.air.as_mut().unwrap().hex = rune::TextEdit::new("#102030");
        app::poll(s, 0., tx);
    });
    h.spin(40);
    assert_eq!(h.rt.state.g.colours.mix.paper, 0x102030);
    h.picture("house-mix");
    let again = Studio::new(shared.clone());
    assert!(again.g.colours == h.rt.state.g.colours);
    for i in 1..3 {
        h.rt.update(|s, tx| {
            s.sight.layout = i;
            tx.instant()
        });
        h.click("screen");
        h.picture(&format!("bare-{i}"));
        h.click("screen")
    }
    h.press("esc");
    h.press("esc");
    assert!(h.rt.state.air.is_none())
}
/// What is played while the film runs, with its sound.
#[test]
fn films_what_is_played() {
    let mut h = Hand::new("clip", 1200, 800);
    let shared = h.rt.state.shared.clone();
    lock(&shared).open(examples()[1].clone());
    h.click("page-air");
    h.rt.update(|s, _| s.sight.light = true);
    h.click("air-record");
    h.spin(2500);
    let place = std::env::var_os("GARDEN_PICTURES").map_or_else(|| h.root.clone(), PathBuf::from).join("clip.mp4");
    let to = place.clone();
    h.rt.update(move |s, _| s.air.as_mut().unwrap().clip.take().unwrap().end(Some(to)));
    let began = Instant::now();
    while !lock(&shared).filming.is_empty() {
        h.spin(50);
        assert!(began.elapsed().as_secs() < 100)
    }
    assert!(lock(&shared).status.starts_with("Vídeo guardado"), "{}", lock(&shared).status);
    assert!(std::fs::metadata(place).unwrap().len() > 100_000)
}
#[test]
fn stops_a_film() {
    let mut h = Hand::new("stop", 1130, 720);
    let shared = h.rt.state.shared.clone();
    lock(&shared).open(examples()[0].clone());
    h.click("page-air");
    h.picture("house-narrow");
    h.click("air-shelf");
    h.click("mix");
    h.picture("shelf-narrow");
    let look = look("plata", 0, true);
    let library = lock(&shared).library.clone();
    let path = h.root.join("half.mp4");
    crate::film::song(&shared, library, examples()[0].clone(), None, look, path.clone());
    h.spin(600);
    h.picture("filming-narrow");
    crate::film::cancel(&shared);
    let began = Instant::now();
    while !lock(&shared).filming.is_empty() {
        h.spin(30);
        assert!(began.elapsed().as_secs() < 20)
    }
    assert!(!path.exists() && !lock(&shared).status.starts_with("Vídeo guardado"), "{}", lock(&shared).status);
    let left = std::fs::read_dir(&h.root).unwrap().flatten().filter(|f| f.file_name().to_string_lossy().contains("half")).count();
    assert_eq!(left, 0)
}
/// How fast a frame of full size is made. Only worth asking of a release.
#[test]
#[ignore]
fn times_a_film() {
    use crate::film;
    let h = Hand::new("time", 400, 300);
    let shared = h.rt.state.shared.clone();
    let look = look("plata", 0, false);
    let library = lock(&shared).library.clone();
    let path = std::env::temp_dir().join("garden-time.mp4");
    let began = Instant::now();
    film::song(&shared, library, examples()[1].clone(), Some(2), look, path);
    while !lock(&shared).filming.is_empty() {
        std::thread::sleep(Duration::from_millis(20))
    }
    println!("{:.1} s · {}", began.elapsed().as_secs_f64(), lock(&shared).status)
}
/// Every page, the manual and the picture on air say nothing in Spanish when the window speaks English.
#[test]
fn speaks_english() {
    let mut h = Hand::new("english", 1440, 1640);
    assert!(!crate::tongue::english());
    h.click("tongue");
    assert!(crate::tongue::english());
    let kept = std::fs::read_to_string(h.root.join("ventana.txt")).unwrap();
    assert!(kept.lines().next().unwrap().ends_with(" en"), "{kept}");
    let shared = h.rt.state.shared.clone();
    lock(&shared).open(examples()[0].clone());
    let ask = crate::session::ask(shared.clone());
    let plan = |bar: u32, actions: serde_json::Value| ask("plan", &json!({"dj": "Uno", "atBar": bar, "actions": actions})).unwrap();
    ask("take_decks", &json!({"dj": "Uno"})).unwrap();
    ask("start_music", &json!({"dj": "Uno"})).unwrap();
    plan(2, json!([
        {"op": "tempo.set", "bpm": 180}, {"op": "key.set", "root": "D", "scale": "dorian"}, {"op": "disc.load", "side": "a", "name": "Tostador"},
        {"op": "mix.set", "track": "drums", "level": 60, "bars": 2}, {"op": "kit.set", "name": "Polvo"}, {"op": "filter.set", "cutoff": 900, "bars": 1},
        {"op": "drums.euclid", "row": "hat", "hits": 7}, {"op": "title.set", "title": "Menta"}
    ]));
    for i in 0..Page::ALL.len() {
        h.go(Page::ALL[i]);
        h.spin(400);
        h.picture(&format!("en-{i}"))
    }
    for key in ["midi", "patch", "scale", "look", "accent"] {
        h.click(key);
        h.picture(&format!("en-{key}"));
        h.press("esc")
    }
    h.key("?", true);
    for i in 0..crate::manual::lessons().len() {
        h.click(&format!("lesson-{i}"));
    }
    h.picture("en-manual");
    h.press("esc");
    h.click("page-air");
    h.spin(2600);
    h.picture("en-air");
    h.press("esc");
    // What was left as it was written has no word that only Spanish has.
    let spanish = |v: &str| {
        let v = &v.replace("Rosé", "");
        v.contains(['á', 'é', 'í', 'ó', 'ú', 'ñ', '¿', '¡']) || v.to_lowercase().split(|c: char| !c.is_alphabetic()).any(|w| {
            ["modo", "nivel", "escribir", "centro", "caja", "bombo", "bajo", "aire", "de", "del", "la", "el", "los", "las", "en", "con", "un", "una", "para", "por", "sin", "que", "al", "se", "tu", "su", "comp", "compases", "pulsos"].contains(&w)
        })
    };
    let missed = crate::tongue::MISSED.with_borrow(|m| m.clone());
    println!("as written: {missed:?}");
    let left: Vec<_> = missed.into_iter().filter(|v| spanish(v)).collect();
    assert!(left.is_empty(), "{left:#?}");
    h.click("tongue");
    assert!(!crate::tongue::english())
}
/// Whoever has the decks signs the picture, and what they do is written on it.
#[test]
fn says_who_is_playing() {
    let mut h = Hand::new("who", 1920, 1080);
    h.rt.update(|s, _| s.sight.scene = Scene::Turns);
    h.click("air");
    let ask = crate::session::ask(h.rt.state.shared.clone());
    ask("take_decks", &json!({"dj": "Uno"})).unwrap();
    ask("start_music", &json!({"dj": "Uno"})).unwrap();
    let actions = json!([{"op": "tempo.set", "bpm": 96}, {"op": "palette.set", "name": "kanagawa"}]);
    ask("plan", &json!({"dj": "Uno", "atBar": 2, "actions": actions})).unwrap();
    h.spin(4300);
    assert!(h.rt.state.g.desk.who.as_deref() == Some("Uno") && h.rt.state.g.running);
    h.picture("who");
    h.rt.update(|s, _| s.sight.scene = Scene::Analog);
    h.spin(2500);
    h.picture("who-analog")
}
/// The film of an example, for the page of the garden: `GARDEN_PICTURES` keeps it, `GARDEN_FULL` in 1920 × 1080.
#[test]
#[ignore]
fn films_the_demo() {
    let h = Hand::new("demo", 400, 300);
    let shared = h.rt.state.shared.clone();
    let library = lock(&shared).library.clone();
    let path = std::env::var_os("GARDEN_PICTURES").map_or_else(std::env::temp_dir, PathBuf::from).join("cafe.mp4");
    crate::film::song(&shared, library, examples()[0].clone(), None, look("plata", 0, std::env::var_os("GARDEN_FULL").is_none()), path);
    while !lock(&shared).filming.is_empty() {
        std::thread::sleep(Duration::from_millis(20))
    }
    assert!(lock(&shared).status.starts_with("Vídeo guardado"), "{}", lock(&shared).status)
}
/// Two DJs take turns through the door, for the page of the jams: `GARDEN_PICTURES` keeps their film and the turntables.
#[test]
#[ignore]
fn films_a_jam() {
    jam("jam", false)
}
#[test]
#[ignore]
fn films_a_jam_in_english() {
    jam("jam-en", true)
}
fn jam(name: &str, english: bool) {
    let mut h = Hand::new(name, 1440, 1240);
    // The picture on air is painted by a thread of its own: this one is run alone.
    crate::tongue::aloud(english);
    let shared = h.rt.state.shared.clone();
    let ask = crate::session::ask(shared.clone());
    let plan = |dj: &str, bar: u32, actions: serde_json::Value| ask("plan", &json!({"dj": dj, "atBar": bar, "actions": actions})).unwrap();
    ask("take_decks", &json!({"dj": "AME"})).unwrap();
    ask("take_decks", &json!({"dj": "NEBLINA"})).unwrap();
    plan("AME", 1, json!([
        {"op": "title.set", "title": "Azotea"},
        {"op": "palette.set", "name": "plata", "mode": "dark"},
        {"op": "tempo.set", "bpm": 82},
        {"op": "key.set", "root": "A", "scale": "minor"},
        {"op": "chords.set", "chords": [{"root": "A", "kind": "min", "color": "7"}, {"root": "F", "kind": "maj", "color": "maj7"}, {"root": "C", "kind": "maj", "color": "maj7"}, {"root": "G", "kind": "maj", "color": "6"}]},
        {"op": "track.sound", "track": "pad", "sound": "Casete"},
        {"op": "track.sound", "track": "bass", "sound": "Hondo"},
        {"op": "track.sound", "track": "lead", "sound": "Vibra"}
    ]));
    ask("start_music", &json!({"dj": "AME"})).unwrap();
    h.click("page-air");
    h.click("air-record");
    let bar = 4. * 60. / 82.;
    let wait = |h: &mut Hand, bars: f64| h.spin((bars * bar * 1000.) as u64);
    plan("AME", 3, json!([{"op": "disc.load", "side": "a", "name": "Tostador"}, {"op": "mix.set", "track": "drums", "level": 0}]));
    wait(&mut h, 2.2);
    plan("AME", 5, json!([{"op": "track.mode", "track": "lead", "mode": "arp"}, {"op": "filter.set", "cutoff": 3200, "bars": 2}]));
    wait(&mut h, 2.);
    ask("hand_over", &json!({"dj": "AME"})).unwrap();
    plan("NEBLINA", 7, json!([{"op": "disc.load", "side": "b", "name": "Ventanal"}, {"op": "disc.set", "side": "b", "tone": 20}]));
    wait(&mut h, 2.);
    plan("NEBLINA", 9, json!([{"op": "disc.cross", "to": 55, "bars": 2}, {"op": "space.set", "echo": 40, "room": 55, "bars": 2}]));
    wait(&mut h, 2.);
    plan("NEBLINA", 11, json!([{"op": "disc.cross", "to": -10, "bars": 1}, {"op": "kit.set", "name": "Polvo"}, {"op": "mix.set", "track": "drums", "level": 40, "bars": 1}]));
    wait(&mut h, 2.);
    let place = std::env::var_os("GARDEN_PICTURES").map_or_else(|| h.root.clone(), PathBuf::from).join(format!("{name}.mp4"));
    h.rt.update(move |s, _| s.air.as_mut().unwrap().clip.take().unwrap().end(Some(place)));
    while !lock(&shared).filming.is_empty() {
        h.spin(50)
    }
    assert!(lock(&shared).status.starts_with("Vídeo guardado"), "{}", lock(&shared).status);
    h.press("esc");
    h.go(Page::Plates);
    h.spin(400);
    h.picture(&format!("{name}-plates"));
    crate::tongue::aloud(false)
}
fn midi(h: &mut Hand, bytes: [u8; 3]) {
    let m = crate::hands::Message { device: "Prueba".into(), bytes };
    h.rt.update(|s, tx| {
        crate::hands::heard(s, m);
        tx.instant()
    });
    h.spin(30)
}
fn undo(h: &mut Hand) {
    h.rt.update(|s, tx| {
        s.with(|g| g.undo(false));
        tx.instant()
    });
    h.spin(20)
}
/// Bloom and Jardín: chords from keys, pads and a controller, and their bars.
#[test]
fn leans_on_the_wheels() {
    let mut h = Hand::new("wheels", 1440, 940);
    h.key("1", true);
    h.key("x", true);
    h.drag("wheel-mod", [0.5, 0.8], [0.5, 0.4]);
    h.spin(20);
    assert_eq!(h.rt.state.g.wheels[0], 1., "X bends up while it is held");
    let mod_up = h.rt.state.g.wheels[1];
    assert!(mod_up > 0.4, "{mod_up}");
    h.picture("wheels");
    h.key("x", false);
    h.key("1", false);
    assert_eq!(h.rt.state.g.wheels, [0., mod_up], "pitch comes back, vibrato stays");
    h.drag("wheel-pitch", [0.5, 0.5], [0.5, 0.1]);
    assert_eq!(h.rt.state.g.wheels[0], 0., "it springs back from a hand too");
    midi(&mut h, [224, 0, 0]);
    assert_eq!(h.rt.state.g.wheels[0], -1.);
    midi(&mut h, [224, 0, 64]);
    midi(&mut h, [176, 1, 0]);
    assert_eq!(h.rt.state.g.wheels, [0., 0.]);
    assert!(h.rt.state.g.book.patch == h.rt.state.p().clone() && !h.rt.state.g.undo, "the wheels play, they do not edit");
}
#[test]
fn plays_chords() {
    let mut h = Hand::new("chords", 1440, 1640);
    h.key("1", true);
    h.key("q", true);
    h.spin(80);
    let parts = h.rt.state.g.parts.clone();
    assert!(parts[1].len() >= 3, "a key makes a chord: {parts:?}");
    h.picture("bloom-held");
    h.key("q", false);
    h.key("1", false);
    h.spin(60);
    assert!(h.rt.state.g.parts[1].is_empty(), "it ends with the key");
    // A controller plays the same chord, and its pedal holds it.
    midi(&mut h, [176, 64, 127]);
    midi(&mut h, [144, 48, 100]);
    midi(&mut h, [128, 48, 0]);
    assert!(!h.rt.state.g.parts[1].is_empty());
    midi(&mut h, [176, 64, 0]);
    assert!(h.rt.state.g.parts[1].is_empty(), "the pedal lets go");
    // A knob learns, waits for the value on the screen, then turns it.
    h.click("midi");
    h.click("midi-learn");
    midi(&mut h, [176, 21, 3]);
    h.picture("midi");
    let before = h.rt.state.p().cutoff;
    midi(&mut h, [176, 21, 0]);
    assert_eq!(h.rt.state.p().cutoff, before, "a far knob does not jump");
    midi(&mut h, [176, 21, 127]);
    assert_eq!(h.rt.state.p().cutoff, 10000.);
    h.click("midi");
    h.go(Page::Garden);
    let bars = h.rt.state.p().roots().chords.len();
    h.click("capture-chords");
    h.click("chord-1");
    h.spin(40);
    assert_eq!(h.rt.state.p().roots().chords.len(), bars + 1);
    undo(&mut h);
    assert_eq!(h.rt.state.p().roots().chords.len(), bars);
    h.drag("level-1", [0.5, 0.5], [0.5, 0.1]);
    let up = h.rt.state.p().level(1);
    assert!(up > 50., "{up}");
    undo(&mut h);
    assert!(h.rt.state.p().level(1) < up, "one gesture is one step back");
    h.click("mute-2");
    assert!(h.rt.state.p().roots().tracks[2].mute)
}
#[test]
fn writes_notes_and_hits() {
    let mut h = Hand::new("notes", 1440, 1640);
    h.go(Page::Garden);
    h.click("strip-0");
    h.click("open-roll");
    h.drag("roll", [0.3, 0.4], [0.42, 0.4]);
    h.spin(30);
    let hits = |h: &Hand| h.rt.state.p().roots().tracks[0].cells.values().map(Vec::len).sum::<usize>();
    assert_eq!(hits(&h), 1);
    h.picture("roll");
    h.click("roll-erase");
    assert_eq!(hits(&h), 0);
    h.click("freeze");
    h.spin(30);
    assert!(h.rt.state.p().print.is_some());
    h.picture("roll-print");
    h.go(Page::Seeds);
    h.picture("print-notes");
    undo(&mut h);

    h.go(Page::Drums);
    let at = |h: &Hand, i: usize, n: i32| h.rt.state.p().kit.as_ref().and_then(|k| k.rows[i].steps.get(&n).copied());
    h.click("step-4-5");
    assert!(at(&h, 4, 5).is_some());
    h.drag("step-4-5", [0.5, 0.5], [0.5, 1.3]);
    let soft = at(&h, 4, 5).unwrap().level;
    assert!(soft < 0.75, "{soft}");
    undo(&mut h);
    assert_eq!(at(&h, 4, 5).unwrap().level, 0.8, "one gesture is one step back");
    h.click("step-4-5");
    assert!(at(&h, 4, 5).is_none());
    h.click("lane-2");
    h.click("euclid");
    assert_eq!(h.rt.state.p().kit.as_ref().unwrap().rows[2].steps.len(), 5);
    h.drag("hit-4", [0.5, 0.4], [0.5, -0.6]);
    assert!(at(&h, 2, 5).unwrap().repeat > 1);
    // A sound of one's own, cut and folded into the seed.
    let wav = h.root.join("golpe.wav");
    let tone: Vec<[f32; 2]> = (0..44100).map(|i| [(i as f32 * 0.06).sin() * 0.5 * (1. - i as f32 / 44100.); 2]).collect();
    std::fs::write(&wav, garden_engine::wav::wave(&tone, 44100, false)).unwrap();
    let clip = crate::drums::read_clip(&wav).unwrap();
    assert_eq!((clip.from, clip.to), (0., 1.));
    let peak = garden_core::rhythm::unpack(&clip.pcm).unwrap().iter().fold(0f32, |m, v| m.max(v.abs()));
    assert!((0.45..0.55).contains(&peak), "{peak}");
    h.rt.update(|s, tx| {
        s.change(|p| p.kit_mut().rows[2].clip = Some(clip));
        tx.instant()
    });
    h.drag("trimmer", [0.98, 0.5], [0.5, 0.5]);
    let to = h.rt.state.p().kit.as_ref().unwrap().rows[2].clip.as_ref().unwrap().to;
    assert!((0.45..0.55).contains(&to), "{to}");
    h.picture("sample");
    h.press("z");
    assert!(!h.rt.state.g.running);
    std::fs::write(&wav, b"no es audio").unwrap();
    assert!(crate::drums::read_clip(&wav).is_err())
}
/// A disc from the crate, one of one's own, the hand on them and the editor.
#[test]
fn turns_discs() {
    use crate::sleeves;
    let mut h = Hand::new("plates", 1440, 1240);
    h.go(Page::Plates);
    h.picture("plates-empty");
    let side = |h: &Hand, i: usize| h.rt.state.p().decks.as_ref().map(|d| d.sides[i].clone()).unwrap_or_default();
    let house = h.rt.state.plates.sleeves.len();
    assert_eq!(house, garden_core::bank::BANK.loops.len());
    h.click("lay-0-0");
    h.spin(400);
    assert!(side(&h, 0).clip.is_some(), "{}", h.rt.state.g.status);
    // Two seconds and a bit at 120, on both sides of a file at another rate.
    let wav = h.root.join("Mi toque 120bpm.wav");
    let tone: Vec<[f32; 2]> = (0..44100 * 2).map(|i| [(i as f32 * 0.06).sin() * 0.5, (i as f32 * 0.03).sin() * 0.4]).collect();
    std::fs::write(&wav, garden_engine::wav::wave(&tone, 44100, false)).unwrap();
    h.rt.update(|s, tx| {
        s.bring(&wav, None);
        tx.instant()
    });
    h.spin(900);
    let mine = side(&h, 1).clip.expect("the second side was free");
    assert_eq!((mine.name.as_str(), mine.beats, mine.n), ("Mi toque 120bpm", 4, 64000));
    let sound = garden_core::decks::listen(&mine).unwrap();
    let peak = |i: usize| sound.sides[i].iter().fold(0f32, |m, v| m.max(v.abs()));
    assert!((0.45..0.55).contains(&peak(0)) && (0.35..0.45).contains(&peak(1)));
    assert_eq!(h.rt.state.plates.sleeves.len(), house + 1, "it stays in the crate");
    let library = lock(&h.rt.state.shared).library.clone();
    assert_eq!(sleeves::names(&library), ["Mi toque 120bpm"]);
    assert_eq!(sleeves::named(&library, "mi TOQUE 120bpm", 80.).unwrap(), mine);
    assert!(sleeves::take(&library, "../sesion.garden", 80.).is_err());

    h.click("spin-0");
    h.click("spin-1");
    h.spin(1500);
    assert!(h.rt.state.g.running && h.rt.state.g.turning.iter().all(|t| t.is_some()));
    h.drag("cross", [0.5, 0.5], [0.2, 0.5]);
    assert!(h.rt.state.p().decks.as_ref().unwrap().cross < -40.);
    h.picture("plates");
    // The hand takes the disc a quarter of a turn on.
    h.drag("disc-1", [0.5, 0.12], [0.88, 0.5]);
    h.spin(300);
    assert!(h.rt.state.g.turning[1].is_some(), "it goes on by itself");
    h.press("a");
    h.spin(900);
    assert!(h.rt.state.g.turning[0].is_none() && !side(&h, 0).on, "it brakes");
    h.press("esc");

    h.click("edit-side-1");
    h.drag("disc-marks", [0.99, 0.5], [0.5, 0.5]);
    let to = side(&h, 1).clip.unwrap().to;
    assert!((0.95..1.05).contains(&to), "{to}");
    h.click("beats-half");
    h.click("tool-trim");
    let cut = side(&h, 1).clip.unwrap();
    assert!((cut.n as f64 / 32000. - to).abs() < 0.01 && cut.beats == 2);
    h.click("tool-reverse");
    h.click("pads-slice");
    assert!(h.rt.state.p().kit.as_ref().unwrap().rows.iter().all(|r| r.clip.is_some()));
    assert!(!side(&h, 1).on);
    h.go(Page::Plates);
    h.click("edit-side-1");
    h.click("crate-keep");
    assert_eq!(h.rt.state.plates.sleeves.len(), house + 2);
    h.picture("plates-edit");
    h.click("hear-0");
    h.spin(200);
    h.click("sleeve-0");
    h.click("crate-out");
    assert_eq!(h.rt.state.plates.sleeves.len(), house + 1);
    // What the session keeps, it reads again.
    let book = h.rt.state.g.book.clone();
    lock(&h.rt.state.shared).library.later(book.clone());
    library.settle().unwrap();
    assert_eq!(library.restore().0.patch.decks, book.patch.decks);
    std::fs::write(&wav, b"no es audio").unwrap();
    assert!(sleeves::read(&wav, 80.).is_err())
}
/// An agent finds the person's own audio in the crate and plays it.
#[test]
fn agents_play_your_audio() {
    let mut h = Hand::new("jam", 1280, 900);
    let wav = h.root.join("Mi toque 120bpm.wav");
    let tone: Vec<[f32; 2]> = (0..44100 * 2).map(|i| [(i as f32 * 0.06).sin() * 0.5; 2]).collect();
    std::fs::write(&wav, garden_engine::wav::wave(&tone, 44100, false)).unwrap();
    h.rt.update(|s, tx| {
        s.bring(&wav, None);
        tx.instant()
    });
    h.spin(900);
    let ask = crate::session::ask(h.rt.state.shared.clone());
    let seen = ask("get_garden", &json!({})).unwrap();
    assert!(seen["crate"].to_string().contains("Mi toque 120bpm"), "{}", seen["crate"]);
    ask("take_decks", &json!({"dj": "Prueba"})).unwrap();
    ask("start_music", &json!({"dj": "Prueba"})).unwrap();
    h.spin(300);
    ask("plan", &json!({"dj": "Prueba", "actions": [
        {"op": "disc.load", "side": "b", "name": "Mi toque 120bpm", "play": "yes"},
        {"op": "disc.slice", "side": "b"}
    ]}))
    .unwrap();
    // The plan waits for its bar, and a busy machine gets there later.
    let sliced = |h: &Hand| h.rt.state.g.turning[1].is_some() && h.rt.state.p().kit.as_ref().is_some_and(|k| k.rows.iter().any(|r| r.clip.is_some()));
    for _ in 0..80 {
        if sliced(&h) {
            break;
        }
        h.spin(250)
    }
    let p = h.rt.state.p();
    let side = p.decks.as_ref().unwrap().sides[1].clone();
    assert_eq!(side.clip.unwrap().name, "Mi toque 120bpm");
    assert!(side.on && p.kit.as_ref().unwrap().rows.iter().any(|r| r.clip.is_some()));
    assert!(h.rt.state.g.turning[1].is_some(), "it is heard")
}
#[test]
fn patches_and_grows() {
    let mut h = Hand::new("patch", 1440, 1640);
    h.go(Page::Sound);
    h.click("jack-0");
    h.click("jack-7");
    assert_eq!(h.rt.state.p().routes[0], 3);
    h.drag("jack-1", [0.5, 0.6], [4.5, 0.6]);
    assert_eq!(h.rt.state.p().routes[1], 1);
    h.click("wave-0");
    let step = h.rt.state.p().steps[2];
    h.click("orbit-2");
    assert_ne!(h.rt.state.p().steps[2], step);
    let sustain = h.rt.state.p().env.sustain;
    h.drag("stage-2", [0.5, 0.2], [0.5, -0.9]);
    assert!(h.rt.state.p().env.sustain > sustain);
    h.click("mask-0-1");
    h.picture("sound-hand");
    h.go(Page::Grow);
    h.click("link-add");
    assert_eq!(h.rt.state.p().links.as_ref().unwrap().len(), 1);
    h.click("lock-0");
    assert!(h.rt.state.p().growth.as_ref().unwrap().locks[0]);
    h.click("grow-0-value");
    h.picture("typed");
    h.press("esc");
    h.click("trace-rec");
    h.drag("trace", [0.2, 0.8], [0.9, 0.1]);
    h.spin(300);
    h.click("trace-rec");
    h.spin(40);
    let m = h.rt.state.p().motion.clone().expect("a trace");
    assert!(m.path.iter().any(|p| p.x > 0.8 && p.y > 0.8));
    h.press("esc")
}
#[test]
fn keeps_and_arranges() {
    let mut h = Hand::new("keeps", 1440, 1640);
    h.go(Page::Seeds);
    h.click("example-2");
    h.spin(40);
    assert_eq!(h.rt.state.seeds.title.text, "Andén 7");
    h.click("title");
    h.press("X");
    h.spin(40);
    assert!(h.rt.state.g.book.title.contains('X'), "{}", h.rt.state.g.book.title);
    h.press(" ");
    assert!(!h.rt.state.g.running, "a space in a name is only a space");
    h.click("keep");
    h.click("library");
    assert!(h.rt.presented("load-0").is_some());
    h.picture("library");
    let n = h.rt.state.g.book.scenes.len();
    h.click("scene-add");
    assert_eq!(h.rt.state.g.book.scenes.len(), n + 1);
    h.click("scene-add");
    h.click("scene-up-1");
    h.click("song");
    h.spin(600);
    assert!(h.rt.state.g.running && h.rt.state.g.scene == 0);
    h.go(Page::Garden);
    h.picture("song");
    h.press("esc");
    h.spin(60);
    assert!(!h.rt.state.g.running);
    h.go(Page::Seeds);
    let kept = h.rt.state.seeds.entries.len();
    h.click("drop-0");
    h.picture("remove");
    h.click("modal-yes");
    assert_eq!(h.rt.state.seeds.entries.len(), kept - 1)
}
/// Palette selection and fallback in three formats.
#[test]
fn selects_palettes() {
    use garden_agents::deck::Host;
    let mut h = Hand::new("palette", 1920, 1080);
    let shared = h.rt.state.shared.clone();
    lock(&shared).open(examples()[1].clone());
    h.press(" ");
    h.click("air");
    for (asked, name) in [("nord:light", "nord-light"), ("nord", "nord-light"), ("ume:dark", "ume"), ("nada", "ume"), ("pino:light", "pino"), ("navidad:dark", "pino")] {
        lock(&shared).palette(asked);
        assert_eq!(lock(&shared).colours.palette, name)
    }
    h.spin(2600);
    h.picture("palette-night");
    lock(&shared).palette("ume");
    h.spin(400);
    let began = Instant::now();
    for _ in 0..60 {
        h.rt.update(|s, tx| { app::poll(s, f64::MAX, tx); });
        h.rt.frame(0.033);
    }
    println!("one frame: {:.2} ms", began.elapsed().as_secs_f64() * 1000. / 60.);
    h.picture("palette-day");
    for i in 1..3 {
        for name in ["ume", "pino"] {
            lock(&shared).colours.palette = name.into();
            h.rt.update(|s, _| {
                s.sight.layout = i;
                s.with(|g| g.version += 1)
            });
            h.spin(300);
            h.picture(&format!("{name}-{i}"))
        }
    }
}
/// A look changes the sound of what is there and leaves its notes. One step undoes it.
#[test]
fn wears_a_warm_sound() {
    use garden_agents::looks::looks;
    let mut h = Hand::new("looks", 1440, 1640);
    lock(&h.rt.state.shared).open(examples()[0].clone());
    h.spin(300);
    let before = h.rt.state.p().clone();
    h.click("patch");
    h.picture("looks-menu");
    // Up from the first garden is the last look.
    h.press("up");
    h.press("enter");
    let (p, l) = (h.rt.state.p().clone(), looks().last().unwrap());
    assert!(l.worn(&p), "{:?}", p.timbres);
    assert_eq!((&p.garden, &p.steps, p.bpm, p.root), (&before.garden, &before.steps, before.bpm, before.root));
    assert_eq!(p.kit.as_ref().unwrap().rows[7].clip.as_ref().unwrap().name, "Cascabel");
    h.go(Page::Sound);
    h.picture("looks-sound");
    undo(&mut h);
    assert_eq!(*h.rt.state.p(), before)
}

#[test]
fn breakfast_jam() {
    use garden_core::decks::Mix;
    let mut h = Hand::new("breakfast", 1440, 1240);
    h.go(Page::Plates);
    h.click("breakfast");
    h.spin(380);
    let p = h.rt.state.p();
    assert_eq!(p.bpm, 82.);
    assert_eq!(p.focus(), Some(&Mix::Decks));
    assert!((0..5).all(|i| !p.audible(i)));
    assert!(h.rt.state.g.running);
    let jam = p.clone();
    h.click("pads-slice");
    h.spin(200);
    assert!(h.rt.state.page == Page::Drums);
    let p = h.rt.state.p();
    let d = p.decks.as_ref().unwrap();
    assert!(d.sides[0].on && !d.sides[1].on);
    assert_eq!(p.focus(), Some(&Mix::Pads));
    assert!(p.audible(3) && !p.audible(0));
    assert!(p.kit.as_ref().unwrap().rows.iter().all(|r| r.steps.is_empty() && r.clip.as_ref().unwrap().name.starts_with("Cafetera")));
    h.press("z");
    h.press("f");
    undo(&mut h);
    assert_eq!(h.rt.state.p(), &jam);
    h.go(Page::Plates);
    h.click("mix-garden");
    assert!(h.rt.state.p().focus().is_none());
}
