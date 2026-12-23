// SPDX-License-Identifier: GPL-3.0-only
//! The whole window without a screen: hands that press it, and pictures of it.
use crate::{
    app::{self, Page, Studio},
    audio,
    library::Library,
    session::{Session, lock},
};
use garden_core::examples::examples;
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
/// Every page draws, in every finish, with music in it.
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
    for look in ["warm", "cool"] {
        h.click(&format!("look-{look}"));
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
    for p in ["lofisons:dark", "catppuccin:dark", "ume"] {
        lock(&shared).palette = p.into();
        lock(&shared).version += 1;
        h.spin(60);
        h.picture(&format!("air-{}", p.replace(':', "-")))
    }
    h.press("esc");
    h.spin(40);
    assert!(h.rt.state.air.is_none());
    assert!(h.rt.state.g.running, "leaving the air does not stop the music")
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
