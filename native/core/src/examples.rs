use crate::{
    music::{Env, Growth, HOUSE, Link, Patch, Scale, Source, Target, Timbre, presets},
    project::{Book, Scene},
    rhythm::{Kit, Strike, euclid},
    roots::{Arp, Change, Chord, Garden, Hit, Kind, Mode, Take, build},
};
fn turn(changes: &[(i32, Kind, &str)]) -> Vec<Chord> {
    let mut chords: Vec<Chord> = vec![];
    for &(root, kind, color) in changes {
        let prev = chords.last().map(|c| c.notes.clone()).unwrap_or_default();
        chords.push(build(root, kind, color, &prev, 92., 0, 0.021, false))
    }
    chords
}
fn scene(title: &str, patch: Patch, bars: i32) -> Scene {
    Scene { title: title.into(), patch, bars, repeats: 1 }
}
fn cafe() -> Book {
    use Kind::*;
    let mut garden = Garden { ensemble: true, arp: Arp::Both, ..Garden::default() };
    garden.tracks[0].mode = Mode::Arp;
    garden.chords = turn(&[(5, Maj, "maj7"), (4, Min, "7"), (2, Min, "9"), (7, Maj, "7")]);
    let mut kit = Kit::from_masks(&[0x11, 0x44, 0xaa]);
    kit.swing = 16.;
    kit.rows[1].steps.insert(15, Strike { every: 4, repeat: 2, ..Strike::new(0.42) });
    kit.rows[4].steps.insert(9, Strike::new(0.37));
    let patch = Patch {
        timbres: Some(HOUSE.to_vec()),
        bpm: 76.,
        root: 0,
        scale: Scale::Mayor,
        levels: vec![26., 48., 44., 30., 28.],
        garden: Some(garden.clone()),
        kit: Some(kit),
        cutoff: 1300.,
        env: Env { attack: 0.17, decay: 0.46, sustain: 0.42, release: 0.45 },
        links: Some(vec![Link { source: Source::Orbit, target: Target::Corte, amount: 23., period: 64 }]),
        growth: Some(Growth { human: 16., ..Growth::default() }),
        ..Patch::default()
    };
    let intro = Patch { levels: vec![0., 50., 0., 0., 0.], ..patch.clone() };
    let last = Patch {
        levels: vec![18., 44., 27., 0., 0.],
        garden: Some(Garden { chords: turn(&[(5, Maj, "maj7"), (0, Maj, "maj7")]), ..garden }),
        ..patch.clone()
    };
    Book {
        title: "Café al sol".into(),
        scenes: vec![
            scene("Luz", intro, 2),
            scene("Mesas", patch.clone(), 4),
            scene("La última taza", last, 2),
        ],
        patch,
        repeat: false,
    }
}
fn tide() -> Book {
    let near = [50, 53, 57, 60];
    let mut garden = Garden { ensemble: true, use_take: true, ..Garden::default() };
    garden.tracks[4].mode = Mode::Grow;
    garden.tracks[0].size = 15;
    garden.take = Some(Take {
        bars: 2,
        events: vec![
            Change { at: 0., len: 5.6, chord: build(2, Kind::Min, "9", &[], 0., 0, 0.01, false) },
            Change { at: 6., len: 8., chord: build(10, Kind::Maj, "maj7", &near, 87., 0, 0.02, false) },
            Change { at: 16., len: 13.8, chord: build(5, Kind::Maj, "maj7", &near, 87., 0, 0.02, false) },
        ],
    });
    let [_, _, _, (_, paper), _] = presets();
    let patch = Patch {
        timbres: Some(vec![Timbre::Cristal, Timbre::Bruma, Timbre::Madera, Timbre::Vco, Timbre::Cinta]),
        garden: Some(garden),
        scale: Scale::Menor,
        root: 2,
        levels: vec![26., 38., 44., 0., 34.],
        growth: Some(Growth { human: 28., memory: 88., drift: 28., density: 72., ..Growth::default() }),
        links: Some(vec![Link { source: Source::Wind, target: Target::Eco, amount: 30., period: 16 }]),
        ..paper
    };
    Book { title: "Marea baja".into(), patch, ..Book::default() }
}
fn rain() -> Book {
    let mut kit = Kit::from_masks(&[0x29, 0x44, 0xff]);
    kit.rows[2].steps = euclid(16, 11, 1);
    kit.rows[5].steps.insert(12, Strike::new(0.45));
    kit.rows[6].steps.insert(14, Strike { every: 4, repeat: 3, pitch: -4., ..Strike::new(0.64) });
    kit.rows[4].steps = euclid(16, 3, 3);
    kit.swing = 22.;
    let mut garden = Garden::default();
    garden.tracks[0].size = 7;
    garden.tracks[2].mode = Mode::Loop;
    garden.tracks[2].cells = [(0, 41, 0.79, 2.), (3, 48, 0.7, 1.), (5, 39, 0.83, 2.)]
        .into_iter()
        .map(|(at, n, v, len)| (at, vec![Hit { n, v, len }]))
        .collect();
    let [_, _, (_, neon), ..] = presets();
    let patch = Patch {
        timbres: Some(vec![Timbre::Cinta, Timbre::Junco, Timbre::Madera, Timbre::Vco, Timbre::Bruma]),
        garden: Some(garden),
        kit: Some(kit),
        levels: vec![28., 24., 58., 54., 24.],
        routes: vec![1, 0, 3, 2],
        cutoff: 970.,
        room: 32.,
        links: Some(vec![Link { source: Source::Kick, target: Target::Corte, amount: -58., period: 16 }]),
        ..neon
    };
    Book { title: "Andén 7".into(), patch, ..Book::default() }
}
pub const SEEDS: [&str; 3] = ["cafe", "marea", "anden"];
pub fn examples() -> [Book; 3] {
    [cafe(), tide(), rain()]
}
