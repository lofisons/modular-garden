// SPDX-License-Identifier: GPL-3.0-only
//! The garden with nobody looking: a quiet clock in real time.
use crate::{
    audio, export::{self, Output}, library::{self, Library},
    session::{self, Shared, lock},
};
use garden_core::{examples::examples, project::{Book, Scene}};
use serde_json::json;
use std::{fs, sync::{Arc, Mutex}, thread, time::Duration};

pub fn garden(name: &str) -> (Shared, std::path::PathBuf) {
    let root = std::env::temp_dir().join(format!("garden-test-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&root);
    let s = session::Session::new(audio::open(true), Library::at(root.clone()));
    let s = Arc::new(Mutex::new(s));
    session::clock(s.clone(), || ());
    (s, root)
}
fn wait(ms: u64) {
    thread::sleep(Duration::from_millis(ms))
}
#[test]
fn plays_remembers_and_undoes() {
    let (s, root) = garden("play");
    lock(&s).open(examples()[0].clone());
    lock(&s).change(|p| p.bpm = 180.);
    lock(&s).toggle();
    wait(1600);
    {
        let s = lock(&s);
        assert!(s.running && (16..22).contains(&s.tick), "{}", s.tick);
        assert!((s.position() - s.tick as f64).abs() < 2.);
        assert!(s.audio.tape.latest(20000).iter().any(|f| f[0].abs() > 0.001), "nothing sounds");
        let cut = s.memory.last_bars(4).expect("a bar");
        assert_eq!(cut.bars, 1);
        assert!((cut.to - cut.from - 240. / 180.).abs() < 1e-6);
        let print = s.memory.print(1, 180., Some(&cut)).unwrap();
        assert!(print.events.iter().all(|e| e.at >= 0. && e.at < 16.));
        let book = garden_core::project::Book { title: "x".into(), patch: garden_core::music::Patch { print: Some(print), ..s.book.patch.clone() }, scenes: vec![], repeat: false };
        garden_core::project::decode(&garden_core::project::encode(&book).unwrap()).unwrap();
        let heard = s.memory.audio(8., Some(&cut)).unwrap();
        assert!((heard.len() as f64 / 48000. - 240. / 180.).abs() < 0.001);
    }
    {
        let mut s = lock(&s);
        s.begin();
        s.change(|p| p.cutoff = 300.);
        s.change(|p| p.cutoff = 400.);
        s.end();
        assert_eq!(s.history.len(), 3);
        s.undo(false);
        assert!(s.running, "undo does not stop the music");
        assert_ne!(s.book.patch.cutoff, 400.);
        s.undo(true);
        assert_eq!(s.book.patch.cutoff, 400.);
        s.begin();
        s.end();
        assert_eq!(s.history.len(), 3, "a touch that moves nothing leaves no step");
        s.stop();
    }
    wait(400);
    let s = lock(&s);
    assert!(s.audio.tape.latest(4000).iter().all(|f| f[0].abs() < 1e-4), "a tail survived Stop");
    let (back, warning) = Library::at(root.clone()).restore();
    assert!(warning.is_none());
    assert_eq!(back.patch.cutoff, 400.);
    fs::remove_dir_all(root).unwrap()
}
#[test]
fn plays_a_song_and_cues() {
    let (s, root) = garden("song");
    let mut patch = examples()[2].patch.clone();
    patch.bpm = 180.;
    let scene = |t: &str, bpm: f64| Scene {
        title: t.into(), bars: 1, repeats: 1,
        patch: garden_core::music::Patch { bpm, ..patch.clone() },
    };
    let book = Book { title: "s".into(), patch: patch.clone(), scenes: vec![scene("a", 180.), scene("b", 150.)], repeat: false };
    lock(&s).open(book);
    lock(&s).arrange(false);
    wait(400);
    lock(&s).change(|p| p.bpm = 99.);
    assert!(lock(&s).status.contains("Detén"));
    wait(1300);
    {
        let s = lock(&s);
        assert_eq!((s.scene, s.shown().bpm), (1, 150.))
    }
    wait(4200);
    assert!(!lock(&s).running);
    assert_eq!(lock(&s).status, "Canción terminada.");
    lock(&s).toggle();
    lock(&s).cue(1, 4);
    wait(900);
    let s = lock(&s);
    assert_eq!((s.queued, s.book.patch.bpm, s.running), (-1, 150., true));
    fs::remove_dir_all(root).unwrap()
}
#[test]
fn agents_play_through_the_same_garden() {
    let (s, root) = garden("agents");
    let ask = session::ask(s.clone());
    ask("take_decks", &json!({"dj": "Uno"})).unwrap();
    let state = ask("start_music", &json!({"dj": "Uno"})).unwrap();
    assert_eq!(state["transport"]["playing"], true, "{state}");
    ask("plan", &json!({"dj": "Uno", "atBar": 2, "actions": [{"op": "tempo.set", "bpm": 150}]})).unwrap();
    wait(5200);
    let g = lock(&s);
    let deck = g.deck.as_ref().unwrap();
    assert_eq!(deck.on_air.as_ref().unwrap().dj, "Uno");
    assert!(g.library.load(library::AGENTS).is_ok());
    let log: Vec<_> = deck.log.iter().map(|e| (e.say.clone(), e.failed)).collect();
    assert!(log.iter().any(|e| e.0.contains("150") && !e.1), "{log:?}");
    drop(g);
    fs::remove_dir_all(root).unwrap()
}
#[test]
fn exports_every_format() {
    let scenes = [Scene { title: "x".into(), bars: 2, repeats: 1, patch: examples()[2].patch.clone() }];
    let (wav, said) = export::make(&scenes, Output::Wav, false, &|_| ()).unwrap();
    assert_eq!(&wav[..4], b"RIFF");
    assert!(said.starts_with("WAV · 2 compases"), "{said}");
    let (mid, _) = export::make(&scenes, Output::Midi, false, &|_| ()).unwrap();
    assert_eq!(&mid[..4], b"MThd");
    let (zip, _) = export::make(&scenes, Output::Stems, false, &|_| ()).unwrap();
    if let Some(dir) = std::env::var_os("GARDEN_KEEP") {
        let dir = std::path::PathBuf::from(dir);
        fs::write(dir.join("x.wav"), wav).unwrap();
        fs::write(dir.join("x.mid"), mid).unwrap();
        fs::write(dir.join("x.zip"), zip).unwrap();
    }
}

/// A click on a white picture, half a second in: the ear and the eye have to agree.
#[test]
fn keeps_picture_and_sound_together() {
    use crate::mp4::{Movie, planes};
    use rusty_h264_common::YuvFrame;
    let place = std::env::var_os("GARDEN_PICTURES").map_or_else(std::env::temp_dir, Into::into).join("click.mp4");
    let mut film = Movie::new(&place, (320, 192), 48000).unwrap();
    let mut frame = YuvFrame::black(320, 192);
    for i in 0..45u32 {
        planes(&vec![if i == 15 { 255 } else { 0 }; 320 * 192 * 4], &mut frame);
        film.picture(&frame, i).unwrap();
        let mut sound = vec![[0f32; 2]; 1600];
        if i == 15 {
            sound[0] = [0.9; 2]
        }
        film.hear(&sound).unwrap()
    }
    let size = film.finish().unwrap();
    assert_eq!(std::fs::metadata(&place).unwrap().len(), size)
}

/// The music box plays by the same rules as any DJ, and gives its place away.
#[test]
fn the_music_box_gives_way() {
    let (s, root) = garden("carols");
    let ask = session::ask(s.clone());
    lock(&s).palettes = crate::prints::names();
    lock(&s).carol();
    wait(700);
    {
        let g = lock(&s);
        let deck = g.deck.as_ref().unwrap();
        assert!(g.running && g.carols.is_some());
        assert_eq!((deck.on_air.as_ref().unwrap().dj.as_str(), g.colours.palette.as_str()), (garden_agents::carols::NAME, "navidad"), "{:?} {}", deck.log, g.position());
        assert!(deck.plans.len() >= 8 && deck.log.iter().all(|e| !e.failed), "{:?}", deck.log)
    }
    ask("take_decks", &json!({"dj": "RODOLFO EL RENO"})).unwrap();
    lock(&s).dismiss();
    wait(2600);
    {
        let g = lock(&s);
        assert!(g.carols.is_none() && g.running);
        assert_eq!(g.deck.as_ref().unwrap().on_air.as_ref().unwrap().dj, "RODOLFO EL RENO")
    }
    lock(&s).dismiss();
    lock(&s).carol();
    lock(&s).stop();
    let g = lock(&s);
    assert!(g.carols.is_none() && g.deck.as_ref().unwrap().on_air.is_none());
    drop(g);
    fs::remove_dir_all(root).unwrap()
}
/// Every carol opens as a song that can be kept, and sings what is written.
/// `GARDEN_KEEP` leaves the gardens and their sound in a folder.
#[test]
fn carols_are_songs() {
    use garden_agents::{carols, looks::looks, orders::CAROLS};
    let keep = std::env::var_os("GARDEN_KEEP").map(std::path::PathBuf::from);
    for (i, c) in CAROLS.iter().enumerate() {
        let book = carols::book(c, &looks()[i % looks().len()]);
        let text = garden_core::project::encode(&book).unwrap();
        assert_eq!(garden_core::project::decode(&text).unwrap(), book);
        for (k, scene) in book.scenes.iter().enumerate() {
            let part = if k == 0 { 0 } else { (k - 1) % (c.parts.len() - 1) + 1 };
            let lead = &scene.patch.garden.as_ref().unwrap().tracks[0];
            let notes: Vec<_> = lead.cells.iter().flat_map(|(at, hits)| hits.iter().map(move |h| [*at, h.n, h.len as i32])).collect();
            assert_eq!((notes, lead.offset), (c.parts[part].lead.clone(), 0), "{} {k}", c.name)
        }
        if let Some(dir) = &keep {
            let (wav, _) = export::make(&book.scenes, Output::Wav, false, &|_| ()).unwrap();
            fs::write(dir.join(format!("{}.garden", c.name)), text).unwrap();
            fs::write(dir.join(format!("{}.wav", c.name)), wav).unwrap();
            fs::write(dir.join(format!("{}.mid", c.name)), export::midi(&book.scenes).unwrap()).unwrap()
        }
    }
}
/// A long evening in a short while: MINUTES=60 cargo test the_music_box_lasts -- --ignored --nocapture
#[test]
#[ignore]
fn the_music_box_lasts() {
    let minutes = std::env::var("MINUTES").ok().and_then(|m| m.parse::<f64>().ok()).unwrap_or(10.);
    let root = std::env::temp_dir().join(format!("garden-test-evening-{}", std::process::id()));
    let (audio, mut hand) = audio::by_hand(24000.);
    let tape = audio.tape.clone();
    let mut g = session::Session::new(audio, Library::at(root.clone()));
    g.palettes = crate::prints::names();
    g.carol();
    let (mut at, mut seen, mut low, mut high, mut loud, mut n) = (0f64, std::collections::HashSet::new(), 0f64, -99f64, 0f64, 0.);
    while at < minutes * 60. {
        for _ in 0..50 {
            g.pulse();
            hand.turn(240)
        }
        at += 0.5;
        assert!(g.running && g.carols.is_some(), "silence at {at} s");
        for e in &g.deck.as_ref().unwrap().log {
            assert!(!e.failed, "{} {}", e.bar, e.say);
            if e.say.contains("se acerca") && seen.insert((e.bar, e.say.clone())) {
                println!("{:>6.0} s · compás {} · {}", at, e.bar + 1, e.say)
            }
        }
        let wave = tape.latest(12000);
        let power = wave.iter().map(|f| (f[0] * f[0] + f[1] * f[1]) as f64 / 2.).sum::<f64>() / wave.len() as f64;
        if at > 20. {
            loud += power;
            n += 1.;
            low = low.min(10. * (power + 1e-12).log10());
            high = high.max(10. * (power + 1e-12).log10())
        }
    }
    println!("{} carols, {:.1} dB, between {low:.1} and {high:.1}", seen.len(), 10. * (loud / n).log10());
    fs::remove_dir_all(root).unwrap()
}
