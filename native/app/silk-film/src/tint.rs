//! A palette made by a person: three colours, and the rest is worked out as
//! `core/palettes.ts` does, so that a line can be seen and a word can be read.
use crate::pen::Inks;

const ORANGE: u32 = 0xff6d1f;
const MINT: u32 = 0x97dbab;
const OBSIDIAN: u32 = 0x8e76ec;
const HONEY: u32 = 0xe9d487;
const SKY: u32 = 0x7bc5ef;
const ROSE: u32 = 0xee9abf;
const SOFT_ORANGE: u32 = 0xf6af7e;
const STOP: u32 = 0xe58c95;
const FAMILY: [u32; 8] = [SOFT_ORANGE, MINT, OBSIDIAN, HONEY, SKY, ROSE, 0xcc96e1, 0x77cfd1];
/// The accents to choose from, beside the palette's own. The one without a colour is made of its ink.
pub const ACCENTS: [(&str, &str, u32); 7] = [("naranja", "Naranja", ORANGE), ("plata", "Plata", 0), ("menta", "Menta", MINT), ("obsidiana", "Obsidiana", OBSIDIAN), ("miel", "Miel", HONEY), ("cielo", "Cielo", SKY), ("rosa", "Rosa", ROSE)];

/// Three colours: the ground, what is written on it, and the accent.
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Tint {
    pub paper: u32,
    pub ink: u32,
    pub tone: u32,
}

type Lab = [f64; 3];
fn rgb(c: u32) -> [f64; 3] {
    [16, 8, 0].map(|s| (c >> s & 255) as f64)
}
fn number(c: [f64; 3]) -> u32 {
    c.iter().fold(0, |n, v| n << 8 | (v.clamp(0., 255.) + 0.5) as u32)
}
fn mix(a: u32, b: u32, k: f64) -> u32 {
    let (a, b) = (rgb(a), rgb(b));
    number([0, 1, 2].map(|i| a[i] + (b[i] - a[i]) * k))
}
fn luminance(c: u32) -> f64 {
    let [r, g, b] = rgb(c).map(|v| if v / 255. <= 0.03928 { v / 255. / 12.92 } else { ((v / 255. + 0.055) / 1.055).powf(2.4) });
    0.2126 * r + 0.7152 * g + 0.0722 * b
}
/// WCAG's contrast between two colours, 1 to 21.
pub fn contrast(a: u32, b: u32) -> f64 {
    let (a, b) = (luminance(a), luminance(b));
    (a.max(b) + 0.05) / (a.min(b) + 0.05)
}
fn lab(c: u32) -> Lab {
    let [r, g, b] = rgb(c).map(|x| x / 255.).map(|x| if x <= 0.04045 { x / 12.92 } else { ((x + 0.055) / 1.055).powf(2.4) });
    let l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b).cbrt();
    let m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b).cbrt();
    let s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b).cbrt();
    [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
fn unlab([l, a, b]: Lab) -> u32 {
    let (l, m, s) = ((l + 0.3963377774 * a + 0.2158037573 * b).powi(3), (l - 0.1055613458 * a - 0.0638541728 * b).powi(3), (l - 0.0894841775 * a - 1.291485548 * b).powi(3));
    let of = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    number(of.map(|x| 255. * (if x <= 0.0031308 { 12.92 * x } else { 1.055 * x.powf(1. / 2.4) - 0.055 }).clamp(0., 1.)))
}
fn differ(a: u32, b: u32) -> f64 {
    let (p, q) = (lab(a), lab(b));
    (p[0] - q[0]).hypot(p[1] - q[1]).hypot(p[2] - q[2])
}
/// One could be taken for the other: they look alike, or are the same hue.
fn alike(a: u32, b: u32) -> bool {
    let (p, q) = (lab(a), lab(b));
    let turn = (p[2].atan2(p[1]) - q[2].atan2(q[1])).abs();
    differ(a, b) < 0.075 || p[1].hypot(p[2]) > 0.05 && q[1].hypot(q[2]) > 0.05 && turn.min(std::f64::consts::TAU - turn) < 0.35
}
/// The same colour, as light or as dark as it takes to be seen on `plate`.
fn seen(c: u32, plate: u32) -> u32 {
    let [mut l, a, b] = lab(c);
    let way = if lab(plate)[0] > 0.5 { -0.01 } else { 0.01 };
    let mut out = c;
    while l > 0. && l < 1. && contrast(out, plate) < 3. {
        out = unlab([l, a, b]);
        l += way
    }
    out
}
/// From `a` towards `b`, the first step that is seen against all of `over`.
fn reach(a: u32, b: u32, over: &[u32], ratio: f64) -> u32 {
    (0..=50).map(|k| mix(a, b, k as f64 * 0.02)).find(|c| over.iter().all(|o| contrast(*c, *o) >= ratio)).unwrap_or(b)
}
fn clear(c: u32, of: &[u32]) -> f64 {
    of.iter().map(|t| differ(c, *t)).fold(f64::INFINITY, f64::min)
}

/// The whole palette that three colours make. `accent`: one of `ACCENTS`, or its own.
pub fn tinted(Tint { paper, ink, tone }: Tint, accent: &str) -> Inks {
    let dark = lab(paper)[0] < lab(ink)[0];
    let plate = if dark { mix(paper, ink, 0.035) } else { paper };
    let cap = if dark { mix(paper, ink, 0.1) } else { mix(paper, 0xffffff, 0.4) };
    let over = [paper, plate, cap];
    let own = match ACCENTS.iter().find(|a| a.0 == accent) {
        None => tone,
        Some(("plata", ..)) => mix(ink, plate, 0.22),
        Some((.., c)) => seen(*c, plate),
    };
    let free = |from: &[u32], but: &[u32]| from.iter().map(|c| seen(*c, plate)).find(|c| !but.iter().any(|t| alike(*c, *t))).unwrap_or(seen(from[0], plate));
    let live = free(&[MINT, MINT, SKY, HONEY], &[own]);
    let drift = free(&[OBSIDIAN, OBSIDIAN, ROSE, SKY, SOFT_ORANGE], &[own, live]);
    let stop = seen(STOP, plate);
    let shade = |c: u32, by: f64| {
        let [l, a, b] = lab(c);
        unlab([l + by, a, b])
    };
    let mut channels: Vec<u32> = Vec::new();
    let with = |out: &Vec<u32>| [&[stop][..], out].concat();
    for c in FAMILY.map(|c| seen(seen(c, plate), plate)) {
        if clear(c, &with(&channels)) >= 0.055 {
            channels.push(c)
        }
    }
    let pool: Vec<u32> = [0., -0.14, 0.08].iter().flat_map(|by| FAMILY.map(|c| seen(if *by == 0. { c } else { shade(c, *by) }, plate))).collect();
    while channels.len() < 8 {
        let taken = with(&channels);
        channels.push(pool.iter().copied().reduce(|a, c| if clear(c, &taken) > clear(a, &taken) { c } else { a }).unwrap_or(ink))
    }
    Inks {
        ground: paper,
        plate,
        well: if dark { mix(paper, 0, 0.22) } else { mix(paper, ink, 0.07) },
        cap,
        ink,
        soft: reach(mix(ink, paper, 0.24), ink, &over, 4.5),
        side: if dark { mix(paper, 0, 0.5) } else { mix(ink, paper, 0.12) },
        edge: reach(mix(cap, ink, 0.2), ink, &over, 3.),
        hair: mix(plate, ink, 0.16),
        tone: own,
        live,
        drift,
        channels: std::array::from_fn(|i| channels[i]),
        dark,
    }
}
/// The same three, with what could not be seen taken as far as it needs.
pub fn mended(t: Tint) -> Tint {
    let far = if contrast(0xffffff, t.paper) > contrast(0, t.paper) { 0xffffff } else { 0 };
    let go = |c: u32, ratio: f64| if contrast(c, t.paper) >= ratio { c } else { reach(c, far, &[t.paper], ratio) };
    Tint { paper: t.paper, ink: go(t.ink, 4.5), tone: go(t.tone, 3.) }
}
