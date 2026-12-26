//! The musical orders an agent may give. Each one is a pure step from a patch
//! to the next. Nothing here knows about the network, the window or the sound.
use crate::looks::{look, looks};
use garden_core::{
    bank::{self, BANK},
    decks::{Decks, Disc, Side, Tool, to_pad, to_pads, work},
    harmony::modes_for,
    music::{Env, Growth, NOTES, Patch, Scale, Timbre},
    project,
    rhythm::{Kit, Strike, euclid},
    roots::{self, Chord, Direction, Hit, Kind, Mode, Track, build},
    score::roll,
};
use serde_json::{Map, Value, json};
use std::sync::LazyLock;

pub const TRACKS: [&str; 5] = ["lead", "pad", "bass", "drums", "air"];
pub const ROWS: [&str; 8] = ["kick", "snare", "hat", "open", "rim", "clap", "tom", "shaker"];
const PITCHED: [&str; 4] = ["lead", "pad", "bass", "air"];
const SPANISH: [&str; 5] = ["lead", "pad", "bajo", "batería", "aire"];
const MODES: [(&str, Mode); 5] = [
    ("manual", Mode::Manual),
    ("loop", Mode::Loop),
    ("follow", Mode::Follow),
    ("grow", Mode::Grow),
    ("arp", Mode::Arp),
];
const SCALES: [(&str, Scale); 4] = [
    ("minor", Scale::Menor),
    ("major", Scale::Mayor),
    ("dorian", Scale::Dorica),
    ("pentatonic", Scale::Pentatonica),
];
const KINDS: [(&str, Kind); 7] = [
    ("5", Kind::Five),
    ("maj", Kind::Maj),
    ("min", Kind::Min),
    ("dim", Kind::Dim),
    ("aug", Kind::Aug),
    ("sus2", Kind::Sus2),
    ("sus4", Kind::Sus4),
];
const COLORS: [&str; 8] = ["triad", "6", "7", "maj7", "9", "maj9", "11", "13"];
const PARTS: [&str; 4] = ["melody", "harmony", "drums", "bass"];
const GROWTH: [(&str, &str); 7] = [
    ("density", "densidad"),
    ("mutation", "cambio"),
    ("memory", "memoria"),
    ("drift", "deriva"),
    ("tension", "tensión"),
    ("human", "pulso"),
    ("pace", "ciclo"),
];
/// An agent stops here. The last push of a fader belongs to a person.
pub const TOP_LEVEL: f64 = 85.;
pub const LONGEST_GLIDE: f64 = 64.;

pub fn scale_id(s: Scale) -> &'static str {
    SCALES.iter().find(|x| x.1 == s).map_or("", |x| x.0)
}
pub fn mode_id(m: Mode) -> &'static str {
    MODES.iter().find(|x| x.1 == m).map_or("", |x| x.0)
}
/// Carols that belong to everybody, written by phrases of four bars. The first
/// phrase of each is its entrance, with the upbeat at the end.
#[derive(serde::Deserialize)]
pub struct Carol {
    pub name: String,
    pub title: String,
    pub by: String,
    pub root: String,
    pub scale: String,
    pub bpm: f64,
    pub parts: Vec<Phrase>,
}
#[derive(serde::Deserialize)]
pub struct Phrase {
    pub chords: Vec<String>,
    /// Sixteenth, pitch and length.
    pub lead: Vec<[i32; 3]>,
}
pub static CAROLS: LazyLock<Vec<Carol>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../../../src/carols.json")).expect("the songbook"));
/// "F#m7" as `chords.set` wants it.
fn chord(name: &str) -> Value {
    let cut = if name[1..].starts_with(['#', 'b']) { 2 } else { 1 };
    let (root, rest) = name.split_at(cut);
    let (kind, color) = match rest.strip_prefix('m').filter(|r| !r.starts_with("aj")) {
        Some(r) => ("min", r),
        None => ("maj", rest),
    };
    json!({"root": root, "kind": kind, "color": if color.is_empty() { "triad" } else { color }})
}
fn pick<T: Copy>(list: &[(&str, T)], name: &str) -> T {
    list.iter().find(|x| x.0 == name).expect("read before").1
}

// ---- Fields. Each one reads a value or says what it wanted. ----
type Read<T> = Result<T, String>;
fn no<T>(at: &str, wanted: &str) -> Read<T> {
    Err(format!("{at}: expected {wanted}"))
}
enum Field {
    Num(f64, f64),
    Whole(f64, f64),
    One(Vec<&'static str>),
    Word(usize),
    List(Box<Field>, usize, usize),
    Maybe(Box<Field>),
    Obj(Shape),
    Root,
    Pitch,
    Beat,
}
use Field::*;
type Shape = Vec<(&'static str, Field)>;
fn maybe(f: Field) -> Field {
    Maybe(Box::new(f))
}
fn list(f: Field, min: usize, max: usize) -> Field {
    List(Box::new(f), min, max)
}
fn names<T>(l: &[(&'static str, T)]) -> Field {
    One(l.iter().map(|x| x.0).collect())
}
fn words(shape: &Shape) -> String {
    shape.iter().map(|(k, f)| format!("{k}: {}", f.text())).collect::<Vec<_>>().join(", ")
}
/// Drawn on air: control characters and line breaks never get there.
pub fn clean(s: &str) -> String {
    // The marks that turn text around count as control characters too.
    let hidden = |c: char| {
        c.is_control()
            || matches!(c as u32, 0xad | 0x600..=0x605 | 0x61c | 0x6dd | 0x70f | 0x180e
                | 0x200b..=0x200f | 0x202a..=0x202e | 0x2060..=0x206f | 0xe000..=0xf8ff
                | 0xfeff | 0xfff9..=0xfffb | 0xe0000..=0x10ffff)
    };
    s.split(|c: char| c.is_whitespace() || hidden(c)).filter(|w| !w.is_empty()).collect::<Vec<_>>().join(" ")
}
fn pitch_class(s: &str) -> Option<i32> {
    let mut c = s.chars();
    let base = match c.next()? {
        'C' => 0,
        'D' => 2,
        'E' => 4,
        'F' => 5,
        'G' => 7,
        'A' => 9,
        'B' => 11,
        _ => return None,
    };
    let shift = match c.next() {
        None => 0,
        Some('#' | '♯') => 1,
        Some('b' | '♭') => -1,
        _ => return None,
    };
    c.next().is_none().then_some(base + shift)
}
fn pitch_name(s: &str) -> Option<i32> {
    let digit = s.char_indices().next_back().filter(|(_, c)| c.is_ascii_digit())?.0;
    let cut = if digit > 1 && s[..digit].ends_with('-') { digit - 1 } else { digit };
    let octave: i32 = s[cut..].parse().ok()?;
    Some(pitch_class(&s[..cut])? + 12 * (octave + 1))
}
fn round2(x: f64) -> f64 {
    roots::round(x * 100.) / 100.
}
const SIDES: [&str; 2] = ["a", "b"];
const JOBS: [(&str, Tool, &str); 3] = [
    ("loud", Tool::Loud, "más fuerte"),
    ("reverse", Tool::Reverse, "al revés"),
    ("soft", Tool::Soft, "bordes suaves"),
];
/// Longer than this, the work would be heard.
const LONGEST_WORK: f64 = 30.;
/// A factory loop, whatever its capitals.
pub fn factory(name: &str) -> Option<&'static str> {
    let low = name.to_lowercase();
    BANK.loops.iter().map(|l| l.name.as_str()).find(|l| l.to_lowercase() == low)
}
pub fn side(p: &mut Patch, i: usize) -> &mut Side {
    &mut p.decks.get_or_insert_with(Decks::default).sides[i]
}
fn disc_on(p: &Patch, i: usize, at: &str) -> Read<Disc> {
    match p.decks.as_ref().and_then(|d| d.sides[i].clip.clone()) {
        Some(d) => Ok(d),
        None => no(at, "a disc on that side, use disc.load first"),
    }
}
impl Field {
    fn text(&self) -> String {
        match self {
            Num(a, b) => format!("{a}..{b}"),
            Whole(a, b) => format!("{a}..{b} whole"),
            One(l) => l.join("|"),
            Word(n) => format!("text up to {n}"),
            List(f, a, b) => format!("[{}] ×{a}..{b}", f.text()),
            Maybe(f) => f.text() + "?",
            Obj(s) => format!("{{{}}}", words(s)),
            Root => "note name (C, F#, Bb)".into(),
            Pitch => "MIDI 24..96 or name (D2, Bb3; C4 = 60)".into(),
            Beat => "string of 4..32 steps, X loud, x normal, o soft, . rest".into(),
        }
    }
    fn read(&self, v: &Value, at: &str) -> Read<Value> {
        match self {
            Num(a, b) | Whole(a, b) => match v.as_f64() {
                Some(x) if x >= *a && x <= *b && (matches!(self, Num(..)) || x.fract() == 0.) => Ok(v.clone()),
                _ => no(at, &self.text()),
            },
            One(l) => match v.as_str() {
                Some(s) if l.contains(&s) => Ok(v.clone()),
                _ => no(at, &l.join(" | ")),
            },
            Word(max) => {
                let s = clean(v.as_str().unwrap_or(""));
                if s.is_empty() || s.chars().count() > *max {
                    return no(at, &format!("text of 1 to {max} characters"));
                }
                Ok(s.into())
            }
            List(f, a, b) => match v.as_array() {
                Some(l) if l.len() >= *a && l.len() <= *b => l
                    .iter()
                    .enumerate()
                    .map(|(i, x)| f.read(x, &format!("{at}[{i}]")))
                    .collect::<Read<Vec<_>>>()
                    .map(Value::Array),
                _ => no(at, &format!("a list of {a} to {b}")),
            },
            Maybe(f) => {
                if v.is_null() {
                    Ok(Value::Null)
                } else {
                    f.read(v, at)
                }
            }
            Obj(shape) => {
                let Some(o) = v.as_object() else { return no(at, "an object") };
                if let Some(extra) = o.keys().find(|k| !shape.iter().any(|s| s.0 == *k)) {
                    let known: Vec<_> = shape.iter().map(|s| s.0).collect();
                    return no(&format!("{at}.{extra}"), &format!("one of {}", known.join(", ")));
                }
                let mut out = Map::new();
                for (k, f) in shape {
                    out.insert(
                        (*k).into(),
                        f.read(o.get(*k).unwrap_or(&Value::Null), &format!("{at}.{k}"))?,
                    );
                }
                Ok(Value::Object(out))
            }
            Root => match v.as_str().and_then(pitch_class) {
                Some(n) => Ok(n.rem_euclid(12).into()),
                None => no(at, "a note name such as F#"),
            },
            Pitch => {
                let n = match v {
                    Value::String(s) => pitch_name(s),
                    _ => v.as_f64().filter(|x| x.fract() == 0. && x.abs() < 1000.).map(|x| x as i32),
                };
                match n {
                    Some(n) if (24..=96).contains(&n) => Ok(n.into()),
                    _ => no(at, "a pitch from C1 to C7"),
                }
            }
            Beat => match v.as_str() {
                Some(s) if (4..=32).contains(&s.len()) && s.bytes().all(|c| b"xXo.".contains(&c)) => {
                    Ok(v.clone())
                }
                _ => no(at, "a string of 4 to 32 steps such as \"X..x..o.\""),
            },
        }
    }
}
static KITS: LazyLock<Vec<&'static str>> =
    LazyLock::new(|| std::iter::once("Synth").chain(BANK.kits.iter().map(|k| k.name.as_str())).collect());
static DISC_ABOUT: LazyLock<String> = LazyLock::new(|| {
    let one = |l: &bank::Loop| format!("{} {} BPM{}", l.name, l.bpm, l.key.as_ref().map(|k| format!(" {k}")).unwrap_or_default());
    let all = BANK.loops.iter().map(one).collect::<Vec<_>>().join(", ");
    format!("Put a disc on turntable a or b. It comes in on the beat, in time with the garden. name is a factory loop ({all}) or one of the person's audios listed in crate. play no leaves it ready and still.")
});
static CAROL_ABOUT: LazyLock<String> = LazyLock::new(|| {
    let last = CAROLS.iter().map(|c| format!("{} {}", c.name, c.parts.len() - 1)).collect::<Vec<_>>().join(", ");
    format!("Four bars of a carol from the songbook: its title, key and chords, and its melody written on the lead. Part 0 is the entrance with the upbeat. Then one part every four bars, up to the last: {last}.")
});
fn shape(op: &str) -> Option<(Shape, &'static str)> {
    let bars = || ("bars", maybe(Whole(0., LONGEST_GLIDE)));
    let track = || ("track", One(TRACKS.to_vec()));
    let pitched = || ("track", One(PITCHED.to_vec()));
    let row = || ("row", One(ROWS.to_vec()));
    let pct = || maybe(Num(0., 100.));
    let side = || ("side", One(SIDES.to_vec()));
    let yes = || One(vec!["yes", "no"]);
    Some(match op {
        "tempo.set" => (vec![("bpm", Num(48., 180.)), bars()], "Change the tempo, at once or gliding."),
        "key.set" => (
            vec![("root", Root), ("scale", names(&SCALES))],
            "Set root and scale for generated notes. A chord progression keeps its own chords.",
        ),
        "chords.set" => (
            vec![(
                "chords",
                list(
                    Obj(vec![
                        ("root", Root),
                        ("kind", names(&KINDS)),
                        ("color", maybe(One(COLORS.to_vec()))),
                    ]),
                    1,
                    16,
                ),
            )],
            "Replace the progression. One chord per bar. Voices move as little as possible.",
        ),
        "melody.set" => (
            vec![("steps", list(Whole(-1., 9.), 8, 8))],
            "Write the eight-step lead motif as scale degrees. 0 is the root, 7 the octave, -1 a rest.",
        ),
        "pattern.vary" => (
            vec![("track", One(vec!["lead", "bass", "drums"])), ("amount", Num(0.02, 1.))],
            "Vary what is already there and keep its identity. amount 0.1 is a detail, 0.5 is another phrase. Kick on one and the backbeat stay. Bass needs notes from track.notes.",
        ),
        "drums.set" => (
            vec![row(), ("steps", Beat), ("swing", maybe(Num(0., 50.)))],
            "Write one row of the drums. Its length sets the size of the kit, so keep every row equal.",
        ),
        "drums.euclid" => (
            vec![row(), ("hits", Whole(0., 16.)), ("turn", maybe(Whole(0., 15.)))],
            "Spread a number of hits evenly over a row.",
        ),
        "drums.row" => (
            vec![row(), ("on", maybe(One(vec!["yes", "no"]))), ("volume", pct())],
            "Silence or bring back one row of the drums, or set its volume.",
        ),
        "track.notes" => (
            vec![
                pitched(),
                ("steps", Whole(4., 64.)),
                (
                    "notes",
                    list(
                        Obj(vec![
                            ("at", Whole(0., 63.)),
                            ("pitch", Pitch),
                            ("len", Num(0.25, 64.)),
                            ("vel", maybe(Num(0.05, 1.))),
                        ]),
                        1,
                        64,
                    ),
                ),
            ],
            "Write a loop for a pitched track. at and len count sixteenths. It repeats as written and does not follow new chords.",
        ),
        "carol.set" => (
            vec![
                ("name", One(CAROLS.iter().map(|c| c.name.as_str()).collect())),
                ("part", Whole(0., (CAROLS.iter().map(|c| c.parts.len()).max().unwrap_or(1) - 1) as f64)),
            ],
            CAROL_ABOUT.as_str(),
        ),
        "track.mode" => (
            vec![track(), ("mode", names(&MODES))],
            "follow plays the chords, grow varies them, arp (lead only) runs through them, loop repeats written notes, manual stays silent.",
        ),
        "track.sound" => (
            vec![pitched(), ("sound", One(Timbre::ALL.iter().map(|t| t.name()).collect()))],
            "Junco electric piano, Cristal bell, Bruma pad, Cinta tape, Madera plucked, VCO raw oscillator. The warm ones: Fieltro felt piano, Cajita music box, Lana soft strings, Fuelle harmonium. Recorded ones. Basses: Hondo, Riel, Turbina, Espina, Rizoma. Keys: Casete, Herrumbre, Gamuza, Brasa, Vibra. Plucks and bells: Acero, Panal, Alambre, Astro. Pads: Ocaso, Velo, Alba, Resina, Capilla, Fosa, Neblina, Escarcha. Synths and strings: Latido, Farol, Muro, Filamento, Carrete, Trole, Linterna.",
        ),
        "sound.dress" => (
            vec![("name", One(looks().iter().map(|l| l.name.as_str()).collect())), bars()],
            "Dress the whole sound in one of the warm looks: voices, contour, filter, space, levels of what is already heard, and sleigh bells on the shaker. The notes stay. chimenea felt piano and strings, cajita music box, chocolate electric piano and harmonium for a slow beat, posada harmonium sings, nevada far and still, cobija the softest.",
        ),
        "mix.set" => (
            vec![track(), ("level", Num(0., TOP_LEVEL)), bars()],
            "Level of a track, 0..85, at once or gliding. 0 retires it.",
        ),
        "mix.pan" => (vec![track(), ("pan", Num(-100., 100.))], "Place a track, -100 left to 100 right."),
        "filter.set" => (
            vec![("cutoff", Num(150., 10000.)), ("q", maybe(Num(0.1, 8.))), bars()],
            "Open or close the filter in Hz, at once or gliding.",
        ),
        "space.set" => (
            vec![("echo", maybe(Num(0., 85.))), ("room", maybe(Num(0., 95.))), bars()],
            "Amount of echo and room, at once or gliding.",
        ),
        "envelope.set" => (
            ["attack", "decay", "sustain", "release"].map(|k| (k, Num(0., 1.))).into(),
            "Shape of the notes, each value 0..1.",
        ),
        "growth.set" => (
            GROWTH.iter().map(|g| (g.0, if g.0 == "pace" { maybe(Whole(1., 16.)) } else { pct() })).collect(),
            "How tracks in grow evolve. density: how many notes. mutation: chance of a change. memory: return to the motif at the end of a phrase. drift: slow filter. tension: high last notes. human: loose timing. pace: bars per harmonic step.",
        ),
        "kit.set" => (
            vec![("name", One(KITS.clone()))],
            "Dress the eight rows with a recorded kit. The rhythm stays. Synth goes back to the synthesized drums.",
        ),
        "disc.load" => (vec![side(), ("name", Word(80)), ("play", maybe(yes()))], DISC_ABOUT.as_str()),
        "disc.play" => (
            vec![side(), ("on", yes())],
            "Start a loaded disc on the beat, or let it brake like a turntable that is switched off.",
        ),
        "disc.cross" => (
            vec![("to", Num(-100., 100.)), bars()],
            "Move the crossfader, at once or gliding: -100 only a, 0 both, 100 only b. This is how one disc gives way to the other.",
        ),
        "disc.set" => (
            vec![
                side(),
                ("level", maybe(Num(0., TOP_LEVEL))),
                ("tone", maybe(Num(-100., 100.))),
                ("echo", maybe(Num(0., 85.))),
                bars(),
            ],
            "Level, tone and echo of a turntable, at once or gliding. tone below 0 takes the highs away, above 0 the lows: take the lows from one disc while the other keeps them.",
        ),
        "disc.speed" => (
            vec![side(), ("sync", maybe(yes())), ("speed", maybe(Num(25., 200.)))],
            "sync yes follows the tempo of the garden and stays on its bars. A speed in percent, 100 as recorded, leaves the disc free and changes its pitch.",
        ),
        "disc.edit" => (
            vec![
                side(),
                ("from", maybe(Num(0., 90.))),
                ("to", maybe(Num(0., 90.))),
                ("beats", maybe(Whole(1., 512.))),
                ("do", maybe(list(One(JOBS.iter().map(|j| j.0).collect()), 1, 3))),
            ],
            "Edit the disc on a side. from and to mark in seconds the part that turns; beats says how many beats that part lasts, and that sets its tempo. do works on the marked part, up to 30 seconds, and keeps only it: loud raises it to full level, reverse turns it around, soft fades its edges.",
        ),
        "disc.slice" => (
            vec![side(), ("row", maybe(One(ROWS.to_vec())))],
            "Sample the disc on a side into the drums: its marked part in eight equal pieces on the eight rows, or whole on one row. The rhythm stays, so write one with drums.set. Mark a bar or two first.",
        ),
        "seed.load" => (
            vec![("name", Word(64))],
            "Start from a whole garden: cafe, marea, anden or the title of a saved one.",
        ),
        "motif.keep" => (
            vec![("name", Word(32))],
            "Remember the melody, chords, drums and bass of now under a name.",
        ),
        "motif.recall" => (
            vec![("name", Word(32)), ("parts", maybe(list(One(PARTS.to_vec()), 1, 4)))],
            "Bring back a remembered idea. By default melody and harmony.",
        ),
        "palette.set" => (
            vec![("name", Word(24)), ("mode", maybe(One(vec!["light", "dark"])))],
            "Colours of the picture on air: plata (neutral black, the first), lofisons, softpaper, monochrome, catppuccin, dracula, tokyonight, osakajade, everforest, gruvbox, atom, onedark, ayu, nord, solarized, rosepine, kanagawa, softcarbon, orchid, frosted, ume, pino, navidad (snow, lights and a poinsettia; dark is Christmas Eve).",
        ),
        "title.set" => (vec![("title", Word(40))], "The title on air. Name the piece, not yourself."),
        _ => return None,
    })
}
pub const ORDERS: [&str; 32] = [
    "tempo.set",
    "key.set",
    "chords.set",
    "melody.set",
    "pattern.vary",
    "drums.set",
    "drums.euclid",
    "drums.row",
    "track.notes",
    "carol.set",
    "track.mode",
    "track.sound",
    "sound.dress",
    "mix.set",
    "mix.pan",
    "filter.set",
    "space.set",
    "envelope.set",
    "growth.set",
    "kit.set",
    "disc.load",
    "disc.play",
    "disc.cross",
    "disc.set",
    "disc.speed",
    "disc.edit",
    "disc.slice",
    "seed.load",
    "motif.keep",
    "motif.recall",
    "palette.set",
    "title.set",
];
/// Every order in one text, for the description of the tool.
pub fn manual() -> String {
    let line = |op: &&str| {
        let (s, about) = shape(op).expect("listed");
        format!("- {op} {{{}}} {about}", words(&s))
    };
    ORDERS.iter().map(line).collect::<Vec<_>>().join("\n")
}

#[derive(Clone, Debug)]
pub struct Action {
    pub op: String,
    pub args: Value,
}
impl Action {
    pub fn read(raw: &Value, at: &str) -> Read<Self> {
        let Some(o) = raw.as_object() else { return no(at, "an object with op") };
        let op = o.get("op").and_then(Value::as_str).unwrap_or("");
        let Some((fields, _)) = shape(op) else {
            return no(&format!("{at}.op"), &ORDERS.join(" | "));
        };
        let mut rest = o.clone();
        rest.remove("op");
        Ok(Self { op: op.into(), args: Obj(fields).read(&Value::Object(rest), op)? })
    }
    fn num(&self, k: &str) -> f64 {
        self.args[k].as_f64().unwrap_or(0.)
    }
    fn some(&self, k: &str) -> Option<f64> {
        self.args[k].as_f64()
    }
    pub fn word(&self, k: &str) -> &str {
        self.args[k].as_str().unwrap_or("")
    }
    fn track(&self) -> usize {
        TRACKS.iter().position(|t| *t == self.word("track")).unwrap_or(0)
    }
    fn row(&self) -> usize {
        ROWS.iter().position(|t| *t == self.word("row")).unwrap_or(0)
    }
    fn side(&self) -> usize {
        SIDES.iter().position(|t| *t == self.word("side")).unwrap_or(0)
    }
    fn parts(&self) -> Vec<String> {
        match self.args["parts"].as_array() {
            Some(l) => l.iter().filter_map(|x| x.as_str().map(Into::into)).collect(),
            None => vec!["melody".into(), "harmony".into()],
        }
    }
    /// The tracks it changes. A person who fixes one of them stops the order.
    pub fn touches(&self) -> Vec<usize> {
        match self.op.as_str() {
            "key.set" | "carol.set" => vec![0, 1],
            "chords.set" => vec![1],
            "melody.set" => vec![0],
            "drums.set" | "drums.euclid" | "drums.row" | "kit.set" | "disc.slice" => vec![3],
            "pattern.vary" | "track.notes" | "track.mode" | "track.sound" | "mix.set" | "mix.pan" => {
                vec![self.track()]
            }
            "envelope.set" => vec![0, 1, 2],
            "sound.dress" => vec![0, 1, 2, 3, 4],
            "seed.load" => vec![0, 1, 2, 3, 4],
            "motif.recall" => self
                .parts()
                .iter()
                .map(|p| match p.as_str() {
                    "melody" => 0,
                    "harmony" => 1,
                    "bass" => 2,
                    _ => 3,
                })
                .collect(),
            _ => vec![],
        }
    }
    /// Whether the progression is another one after it.
    pub fn moves_harmony(&self) -> bool {
        match self.op.as_str() {
            "chords.set" | "carol.set" | "seed.load" => true,
            "motif.recall" => self.touches().contains(&1),
            _ => false,
        }
    }
}
#[derive(Copy, Clone, Debug, PartialEq)]
pub enum Dial {
    Bpm,
    Cutoff,
    Echo,
    Room,
    Level(usize),
    Cross,
    DiscLevel(usize),
    DiscTone(usize),
    DiscEcho(usize),
}
impl Dial {
    pub fn name(self) -> &'static str {
        match self {
            Dial::Bpm => "bpm",
            Dial::Cutoff => "cutoff",
            Dial::Echo => "echo",
            Dial::Room => "room",
            Dial::Level(i) => TRACKS[i],
            Dial::Cross => "cross",
            Dial::DiscLevel(i) => ["disc a.level", "disc b.level"][i],
            Dial::DiscTone(i) => ["disc a.tone", "disc b.tone"][i],
            Dial::DiscEcho(i) => ["disc a.echo", "disc b.echo"][i],
        }
    }
    pub fn read(self, p: &Patch) -> f64 {
        match self {
            Dial::Bpm => p.bpm,
            Dial::Cutoff => p.cutoff,
            Dial::Echo => p.echo,
            Dial::Room => p.room,
            Dial::Level(i) => p.level(i),
            Dial::Cross => p.decks.as_ref().map_or(0., |d| d.cross),
            Dial::DiscLevel(i) => p.decks.as_ref().map_or(80., |d| d.sides[i].level),
            Dial::DiscTone(i) => p.decks.as_ref().map_or(0., |d| d.sides[i].tone),
            Dial::DiscEcho(i) => p.decks.as_ref().map_or(0., |d| d.sides[i].echo),
        }
    }
    pub fn write(self, p: &mut Patch, v: f64) {
        match self {
            Dial::Bpm => p.bpm = v,
            Dial::Cutoff => p.cutoff = v,
            Dial::Echo => p.echo = v,
            Dial::Room => p.room = v,
            Dial::Level(i) => {
                p.levels.resize(5, 46.);
                p.levels[i] = v
            }
            Dial::Cross => p.decks.get_or_insert_with(Decks::default).cross = v,
            Dial::DiscLevel(i) => side(p, i).level = v,
            Dial::DiscTone(i) => side(p, i).tone = v,
            Dial::DiscEcho(i) => side(p, i).echo = v,
        }
    }
}
#[derive(Copy, Clone, Debug)]
pub struct Glide {
    pub dial: Dial,
    pub to: f64,
    pub bars: f64,
}
#[derive(Default, Debug)]
pub struct Step {
    pub patch: Option<Patch>,
    pub glides: Vec<Glide>,
    // What only the deck can do.
    pub palette: Option<String>,
    pub title: Option<String>,
    pub keep: Option<String>,
    pub recall: Option<(String, Vec<String>)>,
    pub seed: Option<String>,
    /// A disc of the person's crate, by its name, for this side.
    pub disc: Option<(usize, String)>,
    pub say: String,
}
/// The progression repeats over the absolute count of bars. Place its first
/// chord on `bar`, whatever its length. A negative bar undoes it.
pub fn turn<T: Clone>(list: &[T], bar: i64) -> Vec<T> {
    let n = list.len() as i64;
    (0..n).map(|i| list[(i - bar).rem_euclid(n) as usize].clone()).collect()
}
/// Drums only sound from the kit outside Manual and Loop.
fn free_kit(p: &mut Patch) {
    p.print = None;
    if matches!(p.roots().tracks[3].mode, Mode::Manual | Mode::Loop) {
        let t = &mut p.roots_mut().tracks[3];
        t.mode = Mode::Follow;
        t.cells.clear()
    }
}
fn over(bars: f64) -> String {
    if bars == 0. { String::new() } else { format!(" en {bars} {}", if bars == 1. { "compás" } else { "compases" }) }
}
fn plate(i: usize) -> &'static str {
    ["plato A", "plato B"][i]
}
fn strength(c: u8) -> Option<f64> {
    Some(match c {
        b'x' => 0.78,
        b'X' => 1.,
        b'o' => 0.42,
        _ => return None,
    })
}

/// Apply one order. `bar` is where it lands, counted from 0: a new cycle
/// starts there. Whatever comes out has passed the reader of .garden files.
pub fn perform(from: &Patch, a: &Action, bar: i64) -> Read<Step> {
    let step = run(from, a, bar)?;
    if let Some(p) = &step.patch
        && p != from
    {
        project::check(p)?
    }
    Ok(step)
}
fn run(from: &Patch, a: &Action, bar: i64) -> Read<Step> {
    let mut p = from.clone();
    let mut s = Step::default();
    let bars = a.num("bars");
    match a.op.as_str() {
        "tempo.set" => {
            let to = a.num("bpm");
            s.glides.push(Glide { dial: Dial::Bpm, to, bars });
            s.say = format!("tempo a {to} BPM{}", over(bars))
        }
        "key.set" => {
            p.root = a.num("root") as i32;
            p.scale = pick(&SCALES, a.word("scale"));
            s.say = format!("tonalidad {} {}", NOTES[p.root as usize], p.scale.name().to_lowercase())
        }
        "chords.set" => {
            let before = p.roots().chords.last().cloned();
            let mut chords: Vec<Chord> = vec![];
            for c in a.args["chords"].as_array().into_iter().flatten() {
                let color = c["color"].as_str().unwrap_or("triad");
                chords.push(build(
                    c["root"].as_i64().unwrap_or(0) as i32,
                    pick(&KINDS, c["kind"].as_str().unwrap_or("maj")),
                    match color {
                        "triad" => "Triada",
                        "maj9" => "9",
                        c => c,
                    },
                    chords.last().or(before.as_ref()).map_or(&[], |c| &c.notes),
                    92.,
                    0,
                    0.021,
                    color == "maj9",
                ))
            }
            s.say = "acordes ".to_owned()
                + &chords.iter().map(|c| c.name.as_str()).collect::<Vec<_>>().join(" · ");
            p.print = None;
            let g = p.roots_mut();
            g.chords = turn(&chords, bar);
            g.use_take = false
        }
        "melody.set" => {
            p.steps = a.args["steps"].as_array().into_iter().flatten().map(|v| v.as_f64().unwrap_or(0.) as i32).collect();
            p.print = None;
            s.say = "motivo nuevo en el lead".into()
        }
        "pattern.vary" => {
            let (i, amount) = (a.track(), a.num("amount"));
            vary(&mut p, i, amount)?;
            s.say = format!("{} varía {}%", SPANISH[i], roots::round(amount * 100.))
        }
        "drums.set" => {
            let steps = a.word("steps");
            free_kit(&mut p);
            let kit = p.kit_mut();
            kit.size = steps.len() as i32;
            kit.swing = a.some("swing").unwrap_or(kit.swing);
            let row = &mut kit.rows[a.row()];
            row.mute = false;
            row.steps = steps
                .bytes()
                .enumerate()
                .filter_map(|(i, c)| Some((i as i32, Strike::new(strength(c)?))))
                .collect();
            s.say = format!("{} {steps}", a.word("row"))
        }
        "drums.euclid" => {
            let hits = a.num("hits") as i32;
            free_kit(&mut p);
            let kit = p.kit_mut();
            let size = kit.size;
            let row = &mut kit.rows[a.row()];
            row.mute = false;
            row.steps = euclid(size, hits.min(size), a.num("turn") as i32);
            s.say = format!("{} {hits} golpes de {size}", a.word("row"))
        }
        "drums.row" => {
            let (on, volume) = (a.args["on"].as_str(), a.some("volume"));
            if on.is_none() && volume.is_none() {
                return no("drums.row", "on or volume");
            }
            free_kit(&mut p);
            let row = &mut p.kit_mut().rows[a.row()];
            if let Some(on) = on {
                row.mute = on == "no"
            }
            row.volume = volume.unwrap_or(row.volume);
            s.say = format!(
                "{} {}",
                a.word("row"),
                match on {
                    Some("no") => "calla".into(),
                    Some(_) => "vuelve".into(),
                    None => format!("{}%", row.volume),
                }
            )
        }
        "track.notes" => {
            let steps = a.num("steps") as i32;
            let mut cells = std::collections::BTreeMap::<i32, Vec<Hit>>::new();
            let notes = a.args["notes"].as_array().map_or(&[][..], |v| v);
            for n in notes {
                let at = n["at"].as_f64().unwrap_or(0.) as i32;
                if at >= steps {
                    return no("notes.at", &format!("less than steps ({steps})"));
                }
                let cell = cells.entry(at).or_default();
                if cell.len() >= 8 {
                    return no("notes", "at most 8 notes on one step");
                }
                cell.push(Hit {
                    n: n["pitch"].as_i64().unwrap_or(60) as i32,
                    v: n["vel"].as_f64().unwrap_or(0.8),
                    len: n["len"].as_f64().unwrap_or(1.).min(steps as f64),
                })
            }
            let i = a.track();
            p.print = None;
            let t = &mut p.roots_mut().tracks[i];
            t.mode = Mode::Loop;
            t.size = steps;
            t.division = 1;
            t.offset = (steps - (bar * 16).rem_euclid(steps as i64) as i32) % steps;
            t.direction = Direction::Forward;
            t.cells = cells;
            s.say = format!("{} con {} notas escritas", SPANISH[i], notes.len())
        }
        "carol.set" => {
            let c = CAROLS.iter().find(|c| c.name == a.word("name")).expect("read before");
            let (part, last) = (a.num("part") as usize, c.parts.len() - 1);
            let Some(phrase) = c.parts.get(part) else { return no("part", &format!("0..{last} in {}", c.name)) };
            let chords: Vec<_> = phrase.chords.iter().map(|c| chord(c)).collect();
            let notes: Vec<_> = phrase
                .lead
                .iter()
                .map(|[at, pitch, len]| {
                    let vel = if at % 16 == 0 { 0.86 } else if at % 8 == 0 { 0.76 } else { 0.68 };
                    json!({"at": at, "pitch": pitch, "len": len, "vel": vel})
                })
                .collect();
            for order in [
                json!({"op": "key.set", "root": c.root, "scale": c.scale}),
                json!({"op": "chords.set", "chords": chords}),
                json!({"op": "track.notes", "track": "lead", "steps": 64, "notes": notes}),
            ] {
                p = perform(&p, &Action::read(&order, "carol")?, bar)?.patch.expect("a patch")
            }
            s.title = Some(c.title.clone());
            s.say = if part == 0 { format!("«{}» se acerca", c.title) } else { format!("«{}» {part} de {last}", c.title) }
        }
        "track.mode" => {
            let (i, mode) = (a.track(), pick(&MODES, a.word("mode")));
            if !modes_for(i).contains(&mode) {
                return no("mode", "arp only on lead");
            }
            p.print = None;
            let t = &mut p.roots_mut().tracks[i];
            if mode != Mode::Loop {
                // Written notes would keep covering what the mode generates.
                t.cells.clear();
                if t.mode == Mode::Loop {
                    (t.division, t.size, t.offset) = (2, 8, 0)
                }
            }
            t.mode = mode;
            s.say = format!("{} en {}", SPANISH[i], mode.name())
        }
        "track.sound" => {
            let i = a.track();
            let sound = *Timbre::ALL.iter().find(|t| t.name() == a.word("sound")).expect("read before");
            p.timbres.get_or_insert_with(|| vec![Timbre::Vco; 5])[i] = sound;
            s.say = format!("{} suena a {}", SPANISH[i], sound.name())
        }
        "sound.dress" => {
            let l = look(a.word("name")).expect("read before");
            for (dial, to) in [(Dial::Cutoff, l.cutoff), (Dial::Echo, l.echo), (Dial::Room, l.room)] {
                s.glides.push(Glide { dial, to, bars })
            }
            for i in 0..5 {
                if let Some(to) = l.level(&p, i) {
                    s.glides.push(Glide { dial: Dial::Level(i), to, bars })
                }
            }
            p.levels.resize(5, 46.);
            l.wear(&mut p);
            s.say = format!("sonido {}{}", l.title, over(bars))
        }
        "mix.set" => {
            let (i, level) = (a.track(), a.num("level"));
            p.levels.resize(5, 46.);
            // A muted track enters from silence, not from its old level.
            if p.roots().tracks[i].mute {
                p.roots_mut().tracks[i].mute = false;
                p.levels[i] = 0.
            }
            let now = p.levels[i];
            s.glides.push(Glide { dial: Dial::Level(i), to: level, bars });
            s.say = format!(
                "{} {}{}",
                SPANISH[i],
                if level == 0. {
                    "se retira"
                } else if now == 0. {
                    "entra"
                } else if level < now {
                    "baja"
                } else {
                    "sube"
                },
                over(bars)
            )
        }
        "mix.pan" => {
            let (i, pan) = (a.track(), a.num("pan"));
            p.roots_mut().tracks[i].pan = pan;
            s.say = format!(
                "{} {}",
                SPANISH[i],
                if pan < 0. {
                    "a la izquierda"
                } else if pan > 0. {
                    "a la derecha"
                } else {
                    "al centro"
                }
            )
        }
        "filter.set" => {
            let to = a.num("cutoff");
            p.q = a.some("q").unwrap_or(p.q);
            s.glides.push(Glide { dial: Dial::Cutoff, to, bars });
            let way = if to < p.cutoff { "cierra" } else { "abre" };
            s.say = format!("filtro {way} a {} Hz{}", roots::round(to), over(bars))
        }
        "space.set" => {
            let mut said = vec![];
            for (dial, name) in [(Dial::Echo, "eco"), (Dial::Room, "sala")] {
                if let Some(to) = a.some(dial.name()) {
                    s.glides.push(Glide { dial, to, bars });
                    said.push(format!("{name} {to}"))
                }
            }
            if said.is_empty() {
                return no("space.set", "echo, room or both");
            }
            s.say = said.join(" · ") + &over(bars)
        }
        "envelope.set" => {
            p.env = Env {
                attack: a.num("attack"),
                decay: a.num("decay"),
                sustain: a.num("sustain"),
                release: a.num("release"),
            };
            s.say = "contorno nuevo".into()
        }
        "growth.set" => {
            let mut said = vec![];
            p.evolve = true;
            let g = p.growth.get_or_insert_with(Growth::default);
            for (key, name) in GROWTH {
                let Some(v) = a.some(key) else { continue };
                match key {
                    "density" => g.density = v,
                    "mutation" => g.mutation = v,
                    "memory" => g.memory = v,
                    "drift" => g.drift = v,
                    "tension" => g.tension = v,
                    "human" => g.human = v,
                    _ => g.pace = v as i64,
                }
                said.push(format!("{name} {v}"))
            }
            if said.is_empty() {
                return no("growth.set", "at least one value");
            }
            s.say = said.join(" · ")
        }
        "kit.set" => {
            free_kit(&mut p);
            let clips = bank::kit(a.word("name"));
            s.say = clips.as_ref().map_or("batería de síntesis".into(), |_| format!("batería {}", a.word("name")));
            let mut clips = clips.into_iter().flatten();
            for row in &mut p.kit_mut().rows {
                row.clip = clips.next()
            }
        }
        "disc.load" => {
            let (i, own) = (a.side(), factory(a.word("name")));
            let name = own.unwrap_or(a.word("name"));
            let on = side(&mut p, i);
            on.clip = own.and_then(bank::disc);
            on.on = a.word("play") != "no";
            on.sync = true;
            on.speed = 100.;
            if own.is_none() {
                s.disc = Some((i, name.into()))
            }
            s.say = format!("{} con {name}", plate(i))
        }
        "disc.play" => {
            let (i, on) = (a.side(), a.word("on") == "yes");
            disc_on(&p, i, "disc.play")?;
            side(&mut p, i).on = on;
            s.say = format!("{} {}", plate(i), if on { "gira" } else { "frena" })
        }
        "disc.cross" => {
            let to = a.num("to");
            side(&mut p, 0);
            s.glides.push(Glide { dial: Dial::Cross, to, bars });
            let way = if to == 0. { "al centro" } else if to < 0. { "hacia A" } else { "hacia B" };
            s.say = format!("crossfader {way}{}", over(bars))
        }
        "disc.set" => {
            let i = a.side();
            side(&mut p, i);
            let mut said = vec![];
            for (dial, key, name) in [
                (Dial::DiscLevel(i), "level", "nivel"),
                (Dial::DiscTone(i), "tone", "filtro"),
                (Dial::DiscEcho(i), "echo", "eco"),
            ] {
                if let Some(to) = a.some(key) {
                    s.glides.push(Glide { dial, to, bars });
                    said.push(format!("{name} {to}"))
                }
            }
            if said.is_empty() {
                return no("disc.set", "level, tone or echo");
            }
            s.say = format!("{} {}{}", plate(i), said.join(" · "), over(bars))
        }
        "disc.speed" => {
            let (i, speed, sync) = (a.side(), a.some("speed"), a.args["sync"].as_str());
            if speed.is_none() && sync.is_none() {
                return no("disc.speed", "sync or speed");
            }
            let on = side(&mut p, i);
            on.speed = speed.unwrap_or(on.speed);
            on.sync = sync == Some("yes");
            s.say = if on.sync { format!("{} a tiempo", plate(i)) } else { format!("{} libre al {}%", plate(i), on.speed) }
        }
        "disc.edit" => {
            let i = a.side();
            let mut d = disc_on(&p, i, "disc.edit")?;
            let end = d.n as f64 / d.rate as f64;
            let from = a.some("from").unwrap_or(d.from);
            let to = a.some("to").unwrap_or(d.to).min(end);
            if to < from + 0.05 {
                return no("disc.edit.to", &format!("more than from, up to {}", (end * 100.).floor() / 100.));
            }
            let long = to - from;
            let jobs: Vec<_> = a.args["do"].as_array().into_iter().flatten().filter_map(Value::as_str).map(|j| JOBS.iter().find(|x| x.0 == j).expect("read before")).collect();
            if !jobs.is_empty() && long > LONGEST_WORK {
                return no("disc.edit", &format!("a mark of {LONGEST_WORK} seconds at most to work on it"));
            }
            d.beats = a.some("beats").unwrap_or_else(|| roots::round(d.beats as f64 * long / (d.to - d.from)).clamp(1., 512.)) as u32;
            (d.from, d.to) = (from, to);
            s.say = format!("{} de {} a {} s en {} pulsos", plate(i), round2(from), round2(to), d.beats);
            if !jobs.is_empty() {
                d = work(&d, Tool::Trim).ok_or("that disc cannot be read")?
            }
            for (_, tool, said) in jobs {
                d = work(&d, *tool).ok_or("that disc cannot be read")?;
                s.say += " · ";
                s.say += said
            }
            side(&mut p, i).clip = Some(d)
        }
        "disc.slice" => {
            let i = a.side();
            let d = disc_on(&p, i, "disc.slice")?;
            free_kit(&mut p);
            let rows = &mut p.kit_mut().rows;
            if a.args["row"].is_null() {
                for (row, clip) in rows.iter_mut().zip(to_pads(&d, 8).ok_or("that disc cannot be read")?) {
                    row.mute = false;
                    row.clip = Some(clip)
                }
                s.say = format!("{} en los ocho pads", plate(i))
            } else {
                let row = &mut rows[a.row()];
                row.mute = false;
                row.clip = Some(to_pad(&d).ok_or("that disc cannot be read")?);
                s.say = format!("{} en {}", plate(i), a.word("row"))
            }
        }
        "seed.load" => {
            s.seed = Some(a.word("name").into());
            s.say = format!("semilla {}", a.word("name"))
        }
        "motif.keep" => {
            s.keep = Some(a.word("name").into());
            s.say = format!("guarda «{}»", a.word("name"))
        }
        "motif.recall" => {
            s.recall = Some((a.word("name").into(), a.parts()));
            s.say = format!("vuelve «{}»", a.word("name"))
        }
        "palette.set" => {
            let mode = a.args["mode"].as_str().map(|m| format!(":{m}")).unwrap_or_default();
            s.palette = Some(a.word("name").to_lowercase() + &mode);
            s.say = format!("tinta {}", a.word("name"))
        }
        "title.set" => {
            s.title = Some(a.word("title").into());
            s.say = format!("«{}»", a.word("title"))
        }
        _ => return no("op", "a known order"),
    }
    s.patch = Some(p);
    Ok(s)
}
fn vary(p: &mut Patch, i: usize, amount: f64) -> Read<()> {
    let seed = (p.seed + 1) % 2147483648;
    match i {
        0 => {
            let mut steps = p.steps.clone();
            for (k, d) in steps.iter_mut().enumerate() {
                let r = |salt| roll(seed, 0, k as i64, salt);
                if k == 0 || r(71) >= amount {
                    continue;
                }
                *d = if *d < 0 {
                    (r(72) * 5.) as i32
                } else if r(73) < 0.2 {
                    -1
                } else {
                    (*d + if r(74) < 0.5 { -2 } else { 2 }).clamp(0, 9)
                }
            }
            // A small amount can miss every step. An order that ran must be heard.
            if steps == p.steps {
                steps[3] = if steps[3] < 0 { 2 } else { (steps[3] + 2) % 10 }
            }
            p.steps = steps;
            p.print = None
        }
        2 => {
            if p.roots().tracks[2].cells.is_empty() {
                return no(
                    "pattern.vary",
                    "a bass with written notes. It follows the chords now: use chords.set, growth.set or track.notes",
                );
            }
            for (k, hits) in p.roots_mut().tracks[2].cells.values_mut().enumerate() {
                for h in hits {
                    if k > 0 && roll(seed, 2, k as i64, 75) < amount {
                        h.n += if h.n < 48 { 12 } else { -12 };
                        h.v = (h.v * 0.86).max(0.3)
                    }
                }
            }
        }
        _ => {
            free_kit(p);
            let kit = p.kit_mut();
            for (r, row) in kit.rows.iter_mut().enumerate() {
                if row.mute || row.steps.is_empty() && r != 4 && r != 7 {
                    continue;
                }
                let r = r as i64;
                for s in 0..kit.size as i64 {
                    let anchor = r == 0 && s % 8 == 0 || r == 1 && s % 8 == 4;
                    if anchor || roll(seed, 3, s, 80 + r) >= amount * if r < 2 { 0.25 } else { 0.5 } {
                        continue;
                    }
                    if row.steps.remove(&(s as i32)).is_none() {
                        row.steps.insert(s as i32, Strike::new(0.36 + 0.24 * roll(seed, 3, s, 90 + r)));
                    }
                }
            }
        }
    }
    p.seed = seed;
    Ok(())
}

#[derive(Clone)]
pub struct Motif {
    steps: Vec<i32>,
    seed: i64,
    root: i32,
    scale: Scale,
    chords: Vec<Chord>,
    kit: Option<Kit>,
    drums: Vec<u32>,
    bass: Track,
}
impl Motif {
    pub fn keep(p: &Patch, start: i64) -> Self {
        let g = p.roots();
        Self {
            steps: p.steps.clone(),
            seed: p.seed,
            root: p.root,
            scale: p.scale,
            chords: turn(&g.chords, -start),
            kit: p.kit.clone(),
            drums: p.drums.clone(),
            bass: g.tracks[2].clone(),
        }
    }
    pub fn recall(&self, p: &mut Patch, parts: &[String], bar: i64) {
        let has = |x: &str| parts.iter().any(|p| p == x);
        p.print = None;
        if has("melody") {
            p.steps = self.steps.clone();
            p.seed = self.seed
        }
        if has("harmony") {
            p.root = self.root;
            p.scale = self.scale;
            let g = p.roots_mut();
            g.chords = turn(&self.chords, bar);
            g.use_take = false
        }
        if has("drums") {
            free_kit(p);
            p.drums = self.drums.clone();
            p.kit = Some(self.kit.clone().unwrap_or_else(|| Kit::from_masks(&self.drums)))
        }
        if has("bass") {
            // The mix stays where the set has it. Only the idea comes back.
            let t = &mut p.roots_mut().tracks[2];
            *t = Track { pan: t.pan, mute: t.mute, solo: t.solo, ..self.bass.clone() }
        }
    }
}
