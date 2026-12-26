//! The same garden plays the same events here and in the browser.
use garden_core::{
    bank,
    decks::{Decks, Disc, Tool, to_pads, work},
    examples::examples,
    harmony::sustained,
    music::{Patch, random},
    project::{check, decode, encode},
    roots::{Chord, Garden, Kind, build, guide},
    score::{Performance, modulation, plan, variation},
};
use serde_json::Value;

fn data() -> Value {
    serde_json::from_str(include_str!("parity.json")).unwrap()
}
fn near(a: f64, b: &Value) -> bool {
    b.as_f64().is_some_and(|b| (a - b).abs() < 1e-6 * b.abs().max(1.))
}
#[test]
fn events() {
    let mut total = 0;
    for (i, case) in data()["cases"].as_array().unwrap().iter().enumerate() {
        let p: Patch = serde_json::from_value(case["patch"].clone()).unwrap();
        check(&p).unwrap();
        let active: Option<Chord> = serde_json::from_value(case["active"].clone()).unwrap_or(None);
        let parts = active.as_ref().map(|c| sustained(p.garden.as_ref().unwrap_or(&Garden::default()), c, Some(40)));
        for row in case["ticks"].as_array().unwrap() {
            let tick = row[0].as_i64().unwrap();
            let state = Performance {
                active: active.as_ref(),
                parts: parts.as_ref(),
                velocity: Some(0.7),
                idle: false,
                resume: if active.is_some() && tick % 16 == 0 { [1, 4].into() } else { [].into() },
            };
            let list = plan(&p, tick, &state);
            let want = row[1].as_array().unwrap();
            assert_eq!(list.len(), want.len(), "garden {i} tick {tick}: {list:?} != {want:?}");
            for (e, w) in list.iter().zip(want) {
                let same = near(e.id as f64, &w[0]) && near(e.n as f64, &w[1]) && near(e.v, &w[2])
                    && near(e.at, &w[3]) && near(e.len, &w[4])
                    && e.tune.map_or(w[5].is_null(), |t| near(t, &w[5]))
                    && e.decay.map_or(w[6].is_null(), |t| near(t, &w[6]));
                assert!(same, "garden {i} tick {tick}: {e:?} != {w}");
                total += 1;
            }
            let kick = list.iter().any(|e| e.id == 3 && e.n == 0);
            let m = modulation(&p, tick, kick, active.as_ref(), None);
            assert!(near(m.cutoff, &row[2][0]) && near(m.echo, &row[2][1]) && near(m.tune, &row[2][2]), "garden {i} tick {tick}: {m:?} != {}", row[2]);
        }
        let steps: Vec<i32> = serde_json::from_value(case["vary"].clone()).unwrap();
        assert_eq!(variation(&p, i as i64, 991 + i as i64), steps);
    }
    assert!(total > 1000, "{total}");
}
#[test]
fn harmony() {
    let data = data();
    for c in data["chords"].as_array().unwrap() {
        let a = &c["args"];
        let kind = Kind::ALL.into_iter().find(|k| k.name() == a[1]).unwrap();
        let prev: Vec<i32> = serde_json::from_value(a[3].clone()).unwrap();
        let want: Chord = serde_json::from_value(c["out"].clone()).unwrap();
        let got = build(a[0].as_i64().unwrap() as i32, kind, a[2].as_str().unwrap(), &prev,
            a[4].as_f64().unwrap(), a[5].as_u64().unwrap() as usize, a[6].as_f64().unwrap(), a[7].as_bool().unwrap());
        assert_eq!(got, want);
    }
    for (d, g) in data["guides"].as_array().unwrap().iter().enumerate() {
        let (kind, maj7) = guide(&[0, 2, 3, 5, 7, 9, 10], d);
        assert!(kind.name() == g["kind"] && maj7 == g["maj7"].as_bool().unwrap());
    }
    for r in data["random"].as_array().unwrap() {
        assert_eq!(random(r[0].as_i64().unwrap()), r[1].as_f64().unwrap());
    }
}
#[test]
fn files() {
    for (text, own) in data()["seeds"].as_array().unwrap().iter().zip(examples()) {
        let web = decode(text.as_str().unwrap()).unwrap();
        assert_eq!(web, own);
        assert_eq!(decode(&encode(&own).unwrap()).unwrap(), own);
    }
    assert!(decode("{}").is_err());
    assert!(decode(&encode(&examples()[0]).unwrap().replace("76.0", "760.0")).is_err());
}
#[test]
fn turntables() {
    let data = &data()["tables"];
    let words = |v: &Value| -> Vec<String> { serde_json::from_value(v.clone()).unwrap() };
    for k in data["kits"].as_array().unwrap() {
        let kit = bank::kit(k["name"].as_str().unwrap()).unwrap();
        assert_eq!(kit.iter().map(|c| c.hash.clone()).collect::<Vec<_>>(), words(&k["hashes"]));
    }
    for d in data["discs"].as_array().unwrap() {
        let own = bank::disc(d["name"].as_str().unwrap()).unwrap();
        assert!(own.hash == d["hash"] && near(own.bpm(), &d["bpm"]));
        let part = Disc { from: 0.5, to: 1.75, beats: 3, ..own };
        for (tick, want) in [0, 5, 17, 40].into_iter().zip(d["places"].as_array().unwrap()) {
            assert!(near(part.place(tick), want))
        }
        let tools = [Tool::Trim, Tool::Loud, Tool::Reverse, Tool::Soft].map(|t| work(&part, t).unwrap().hash);
        assert_eq!(tools.to_vec(), words(&d["tools"]), "{}", part.name);
        let pads: Vec<_> = to_pads(&part, 8).unwrap().into_iter().map(|c| c.hash).collect();
        assert_eq!(pads, words(&d["pads"]), "{}", part.name);
    }
    for s in data["sides"].as_array().unwrap() {
        let d: Decks = serde_json::from_value(s["decks"].clone()).unwrap();
        let ([a, b], (high, low)) = (d.gains(), d.sides[0].filters());
        for (x, want) in [d.sides[0].pace(s["bpm"].as_f64().unwrap()), a, b, high, low].iter().zip(s["want"].as_array().unwrap()) {
            assert!((x - want.as_f64().unwrap()).abs() < 1e-9 * x.abs().max(1.), "{x} != {want}")
        }
    }
    // A disc in every scene is written once, and a broken one stays out.
    let [mut book, ..] = examples();
    let mut decks = Decks::default();
    decks.sides[1].clip = bank::disc("Neon");
    let pcm = decks.sides[1].clip.as_ref().unwrap().pcm.clone();
    book.patch.decks = Some(decks.clone());
    book.scenes.iter_mut().for_each(|s| s.patch.decks = Some(decks.clone()));
    let text = encode(&book).unwrap();
    assert_eq!(text.matches(&*pcm).count(), 1);
    assert_eq!(decode(&text).unwrap(), book);
    let bad = pcm.replacen(&pcm[..9], "AAAAAAAAA", 1);
    assert!(decode(&text.replace(&*pcm, &bad)).is_err());
}
