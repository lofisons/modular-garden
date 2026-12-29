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

/// A jam that can travel to the web, including the isolated audio of each layer.
#[test]
fn breakfast_stems() {
    use garden_core::{bank, decks::{Decks, Mix, to_pads}, project, rhythm::{Kit, Strike}};
    let mut p = Book::default().patch;
    p.bpm = 82.;
    let mut decks = Decks { mix: Some(Mix::Decks), ..Default::default() };
    for (side, name) in decks.sides.iter_mut().zip(["Tostador", "Cafetera"]) {
        side.clip = bank::disc(name);
        side.on = true;
    }
    let mut scenes = vec![];
    for (name, cross) in [("Tostador", -100.), ("Cafetera", 0.)] {
        decks.cross = cross;
        p.decks = Some(decks.clone());
        scenes.push(Scene { title: name.into(), bars: 2, repeats: 1, patch: p.clone() });
    }
    let clips = to_pads(decks.sides[1].clip.as_ref().unwrap(), 8).unwrap();
    decks.sides[1].on = false;
    decks.mix = Some(Mix::Pads);
    p.decks = Some(decks);
    let mut kit = Kit::from_masks(&[]);
    kit.size = 32;
    for (i, clip) in clips.into_iter().enumerate() {
        kit.rows[i].name = format!("{:02}", i + 1);
        kit.rows[i].clip = Some(clip);
    }
    for (step, pad) in [(0, 0), (4, 2), (7, 3), (12, 6), (16, 4), (20, 2), (24, 1), (28, 7)] {
        kit.rows[pad].steps.insert(step, Strike::new(0.88));
    }
    p.kit = Some(kit);
    scenes.push(Scene { title: "Cortes".into(), bars: 2, repeats: 1, patch: p.clone() });
    let book = Book { title: "Desayuno".into(), patch: p, scenes, repeat: true };
    let text = project::encode(&book).unwrap();
    assert_eq!(project::decode(&text).unwrap(), book);
    let stem = |i| export::render(&book.scenes[2..], Some(i), false).unwrap().0;
    let loud = |wav: &[u8]| wav[44..].chunks_exact(2).any(|x| i16::from_le_bytes([x[0], x[1]]).unsigned_abs() > 100);
    assert!(!loud(&stem(0)));
    let (pads, drums) = (stem(3), stem(5));
    assert!(loud(&pads) && loud(&drums) && pads != drums);
    if let Some(dir) = std::env::var_os("GARDEN_KEEP") {
        let dir = std::path::PathBuf::from(dir);
        fs::write(dir.join("Desayuno.garden"), text).unwrap();
        fs::write(dir.join("Desayuno.wav"), export::render(&book.scenes, None, true).unwrap().0).unwrap();
    }
}
