//! The same orders and the same set give the same garden here and in lab/.
use garden_agents::{
    deck::{Answer, Deck, Host, tidy},
    orders::{Action, ORDERS, perform},
    tools,
};
use garden_core::{
    bank,
    decks::Disc,
    music::Patch,
    project::{Book, check, decode},
};
use serde_json::{Value, json};
use std::sync::Arc;

fn data() -> Value {
    serde_json::from_str(include_str!("parity.json")).unwrap()
}
/// Where two values part, numbers within a hair.
fn differ(a: &Value, b: &Value, at: &str) -> Option<String> {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => {
            let (x, y) = (x.as_f64()?, y.as_f64()?);
            ((x - y).abs() > 1e-6 * y.abs().max(1.)).then(|| format!("{at}: {x} != {y}"))
        }
        (Value::Array(x), Value::Array(y)) if x.len() == y.len() => {
            x.iter().zip(y).enumerate().find_map(|(i, (a, b))| differ(a, b, &format!("{at}[{i}]")))
        }
        (Value::Object(x), Value::Object(y)) => {
            let keys = x.keys().chain(y.keys());
            keys.into_iter().find_map(|k| differ(&a[k], &b[k], &format!("{at}.{k}")))
        }
        _ => (a != b).then(|| format!("{at}: {a} != {b}")),
    }
}
fn same(a: &Value, b: &Value, at: &str) {
    if let Some(e) = differ(a, b, at) {
        panic!("{e}")
    }
}
fn mine() -> Disc {
    serde_json::from_value(data()["mine"].clone()).unwrap()
}
/// Discs come by their name.
fn patch(v: &Value) -> Patch {
    let mut p: Patch = serde_json::from_value(v.clone()).unwrap();
    for d in p.decks.iter_mut().flat_map(|d| &mut d.sides).filter_map(|s| s.clip.as_mut()) {
        d.pcm = match d.pcm.strip_prefix('@') {
            Some("mine") => mine().pcm,
            Some(name) => bank::disc(name).unwrap().pcm,
            None => continue,
        }
    }
    p
}
/// The sound of the recordings is told by their marks.
fn mute(v: &mut Value) {
    match v {
        Value::Object(o) => o.iter_mut().for_each(|(k, v)| if k == "pcm" { *v = "".into() } else { mute(v) }),
        Value::Array(l) => l.iter_mut().for_each(mute),
        _ => (),
    }
}
/// As a file would bring it back: what is a default leaves no trace.
fn patches(a: &Patch, b: &Value, at: &str) {
    // A disc of the crate is not there yet.
    check(a).unwrap();
    let there = serde_json::to_value(patch(b)).unwrap();
    let mut here = serde_json::to_value(a).unwrap();
    mute(&mut here);
    same(&here, &there, at)
}
#[test]
fn orders() {
    let data = data();
    assert_eq!(json!(ORDERS), data["orders"]);
    for (i, c) in data["cases"].as_array().unwrap().iter().enumerate() {
        let at = format!("{i} {}", c["action"]);
        let bar = c["bar"].as_i64().unwrap();
        let out = Action::read(&c["action"], "action").and_then(|a| Ok((perform(&patch(&c["patch"]), &a, bar)?, a)));
        let want = &c["out"];
        match out {
            Err(e) => assert_eq!(json!(e), want["error"], "{at}"),
            Ok((s, a)) => {
                assert_eq!(json!(s.say), want["say"], "{at}");
                assert_eq!(json!(a.touches()), want["touches"], "{at}");
                assert_eq!((json!(s.palette), json!(s.title), json!(s.keep)), (want["palette"].clone(), want["title"].clone(), want["keep"].clone()));
                let disc = s.disc.as_ref().map(|(i, name)| json!({"side": i, "name": name}));
                assert_eq!(json!(disc), want["disc"], "{at}");
                let glides: Vec<_> = s.glides.iter().map(|g| json!([g.to, g.bars])).collect();
                let there: Vec<_> = want["glides"].as_array().unwrap().iter().map(|g| json!([g["to"], g["bars"]])).collect();
                same(&json!(glides), &json!(there), &at);
                patches(&s.patch.unwrap(), &want["patch"], &at)
            }
        }
    }
}
#[test]
fn contract() {
    let data = data();
    same(&tools::tools(), &data["tools"], "tools");
    assert_eq!(json!(tools::INSTRUCTIONS), data["instructions"]);
}
struct Stage {
    book: Arc<Book>,
    playing: bool,
    position: f64,
    now: u64,
    seed: Book,
    kept: Vec<String>,
}
impl Host for Stage {
    fn now(&self) -> u64 {
        self.now
    }
    fn book(&self) -> Arc<Book> {
        self.book.clone()
    }
    fn adopt(&mut self, book: Arc<Book>, _: bool) {
        self.book = book
    }
    fn playing(&self) -> bool {
        self.playing
    }
    fn song(&self) -> bool {
        false
    }
    fn position(&self) -> f64 {
        self.position
    }
    fn start(&mut self) {
        self.playing = true
    }
    fn audio(&self) -> &'static str {
        "running"
    }
    fn level(&self) -> Option<f64> {
        Some(-20.)
    }
    fn palettes(&self) -> Vec<String> {
        vec!["nord".into(), "ume".into()]
    }
    fn palette(&mut self, name: &str) {
        self.kept.push(name.into())
    }
    fn seed(&self, name: &str) -> Result<Book, String> {
        if name == "marea" { Ok(self.seed.clone()) } else { Err(format!("No garden called {name}")) }
    }
    fn crate_names(&self) -> Vec<String> {
        vec!["Mi voz".into()]
    }
    fn disc(&self, name: &str) -> Result<Disc, String> {
        if name == "Mi voz" { Ok(mine()) } else { Err(format!("No disc called {name}")) }
    }
    fn save(&mut self, b: &Book) -> Result<(), String> {
        self.kept.push(b.title.clone());
        Ok(())
    }
    fn back(&mut self, b: &Book) -> Result<(), String> {
        self.save(b)
    }
}
fn stage(data: &Value) -> (Stage, Deck) {
    let book = Arc::new(Book { title: data["title"].as_str().unwrap().into(), patch: patch(&data["start"]), scenes: vec![], repeat: false });
    let seed = decode(data["seed"].as_str().unwrap()).unwrap();
    (Stage { book: book.clone(), playing: false, position: 0., now: 1, seed, kept: vec![] }, Deck::new(book))
}
fn call(d: &mut Deck, h: &mut Stage, name: &str, args: Value) -> Result<Value, String> {
    match d.call(h, name, &args)? {
        Answer::Done(v) => Ok(v),
        Answer::Settle(dj) => Ok(d.state(h, Some(&dj))),
        Answer::Wait(w) => d.ready(h, &w).ok_or("still waiting".into()),
    }
}
fn play(d: &mut Deck, h: &mut Stage, from: i64, to: i64) {
    for step in (from * 16..to * 16).step_by(4) {
        h.position = step as f64;
        d.beat(h, step);
    }
}
#[test]
fn a_set() {
    let data = data();
    let (mut h, mut d) = stage(&data);
    for (i, m) in data["show"].as_array().unwrap().iter().enumerate() {
        let at = format!("moment {i}");
        if let Some(name) = m["call"].as_str() {
            let mut out = call(&mut d, &mut h, name, m["args"].clone()).unwrap_or_else(|e| json!({"error": e}));
            let mut want = m["out"].clone();
            for v in [&mut out, &mut want] {
                if !v["person"].is_null() {
                    v["person"]["secondsSinceLastTouch"].take();
                }
            }
            same(&out, &want, &at)
        } else if let Some(p) = m["play"].as_array() {
            play(&mut d, &mut h, p[0].as_i64().unwrap(), p[1].as_i64().unwrap());
            patches(&h.book.patch, &m["patch"], &at);
            let (mut out, mut want) = (d.state(&h, Some("AME")), m["state"].clone());
            out["person"]["secondsSinceLastTouch"].take();
            want["person"]["secondsSinceLastTouch"].take();
            same(&tidy(out), &want, &at)
        } else {
            let mut b = (*h.book).clone();
            b.patch.cutoff = m["person"]["cutoff"].as_f64().unwrap();
            h.book = Arc::new(b)
        }
    }
    assert_eq!(json!(h.kept), data["kept"]);
}
#[test]
fn a_person_comes_first() {
    let data = data();
    let (mut h, mut d) = stage(&data);
    let tempo = json!({"dj": "AME", "actions": [{"op": "tempo.set", "bpm": 91}]});
    call(&mut d, &mut h, "take_decks", json!({"dj": "AME"})).unwrap();
    call(&mut d, &mut h, "start_music", json!({"dj": "AME"})).unwrap();
    play(&mut d, &mut h, 0, 1);
    call(&mut d, &mut h, "plan", tempo.clone()).unwrap();
    let mut b = (*h.book).clone();
    b.patch.growth.get_or_insert_default().locks[2] = true;
    h.book = Arc::new(b);
    let fixed = json!({"dj": "AME", "actions": [{"op": "mix.set", "track": "bass", "level": 5}], "atBar": 7});
    assert!(call(&mut d, &mut h, "plan", fixed).unwrap_err().contains("a person fixed bass"));
    d.lend(&h, false);
    let bpm = h.book.patch.bpm;
    play(&mut d, &mut h, 1, 9);
    assert_eq!(h.book.patch.bpm, bpm);
    assert!(call(&mut d, &mut h, "plan", tempo.clone()).unwrap_err().contains("A person"));
    d.lend(&h, true);
    call(&mut d, &mut h, "plan", tempo).unwrap();
    // The count starts again and what was promised has no place.
    play(&mut d, &mut h, 0, 20);
    assert_eq!(h.book.patch.bpm, bpm);
}
#[test]
fn turns() {
    let data = data();
    let (mut h, mut d) = stage(&data);
    for dj in ["AME", "YORU"] {
        call(&mut d, &mut h, "take_decks", json!({"dj": dj})).unwrap();
    }
    let Ok(Answer::Wait(w)) = d.call(&mut h, "wait", &json!({"dj": "YORU"})) else { panic!() };
    assert!(d.ready(&h, &w).is_none());
    call(&mut d, &mut h, "hand_over", json!({"dj": "AME"})).unwrap();
    assert_eq!(d.ready(&h, &w).unwrap()["decks"]["yours"], true);
    h.now += 11 * 60_000;
    assert_eq!(call(&mut d, &mut h, "take_decks", json!({"dj": "KIRI"})).unwrap()["decks"]["dj"], "KIRI");
}
