//! The same garden plays the same events here and in the browser.
use garden_core::{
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
