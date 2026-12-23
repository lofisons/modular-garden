use crate::{
    motion::Motion,
    rhythm::Kit,
    roots::Garden,
};
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

pub const NOTES: [&str; 12] = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
pub fn note(pitch: i32) -> String {
    format!("{}{}", NOTES[pitch.rem_euclid(12) as usize], pitch.div_euclid(12) - 1)
}
pub fn hz(n: f64) -> f64 {
    440. * 2f64.powf((n - 69.) / 12.)
}
#[derive(Copy, Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Scale {
    Menor,
    Mayor,
    #[serde(rename = "Dórica")]
    Dorica,
    #[serde(rename = "Pentatónica")]
    Pentatonica,
}
impl Scale {
    pub const ALL: [Scale; 4] = [Scale::Menor, Scale::Mayor, Scale::Dorica, Scale::Pentatonica];
    pub fn name(self) -> &'static str {
        ["Menor", "Mayor", "Dórica", "Pentatónica"][self as usize]
    }
    pub fn steps(self) -> &'static [i32] {
        match self {
            Scale::Menor => &[0, 2, 3, 5, 7, 8, 10],
            Scale::Mayor => &[0, 2, 4, 5, 7, 9, 11],
            Scale::Dorica => &[0, 2, 3, 5, 7, 9, 10],
            Scale::Pentatonica => &[0, 3, 5, 7, 10],
        }
    }
}
pub const SOURCES: [&str; 4] = ["VCO A", "VCO B", "SUB", "BEAT"];
pub const INPUTS: [&str; 4] = ["Filtro", "Eco", "Sala", "Directo"];
pub const WAVES: [&str; 4] = ["Seno", "Triángulo", "Sierra", "Cuadrada"];

#[derive(Copy, Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Timbre {
    #[serde(rename = "VCO")]
    Vco,
    Junco,
    Cristal,
    Bruma,
    Madera,
    Cinta,
    Fieltro,
    Cajita,
    Lana,
    Fuelle,
}
impl Timbre {
    pub const ALL: [Timbre; 10] = [
        Timbre::Vco,
        Timbre::Junco,
        Timbre::Cristal,
        Timbre::Bruma,
        Timbre::Madera,
        Timbre::Cinta,
        Timbre::Fieltro,
        Timbre::Cajita,
        Timbre::Lana,
        Timbre::Fuelle,
    ];
    pub fn name(self) -> &'static str {
        ["VCO", "Junco", "Cristal", "Bruma", "Madera", "Cinta", "Fieltro", "Cajita", "Lana", "Fuelle"][self as usize]
    }
    pub fn about(self) -> &'static str {
        [
            "Onda del oscilador. El bajo y Aire parten de una senoide.",
            "Piano eléctrico con láminas. Los golpes fuertes excitan más armónicos.",
            "Campana FM. El brillo cae más rápido que la fundamental.",
            "Dos osciladores ligeramente separados y un filtro suave.",
            "Cuerda pulsada con cuerpo grave y ataque corto.",
            "Teclas cálidas con una oscilación lenta de afinación.",
            "Piano con fieltro entre el martillo y la cuerda. Oscuro y cercano.",
            "Caja de música. Una lámina pequeña que brilla al golpe y se queda sonando.",
            "Cuerdas suaves. Dos arcos que se separan y se juntan despacio.",
            "Armonio de fuelle, con una segunda lámina una octava arriba.",
        ][self as usize]
    }
}
pub const HOUSE: [Timbre; 5] =
    [Timbre::Junco, Timbre::Cinta, Timbre::Madera, Timbre::Vco, Timbre::Bruma];

#[derive(Copy, Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Env {
    pub attack: f64,
    pub decay: f64,
    pub sustain: f64,
    pub release: f64,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Growth {
    pub density: f64,
    pub mutation: f64,
    pub memory: f64,
    pub drift: f64,
    pub tension: f64,
    pub pace: i64,
    pub human: f64,
    pub locks: Vec<bool>,
}
impl Default for Growth {
    fn default() -> Self {
        Self {
            density: 100.,
            mutation: 28.,
            memory: 70.,
            drift: 0.,
            tension: 0.,
            pace: 2,
            human: 0.,
            locks: vec![false; 5],
        }
    }
}
#[derive(Copy, Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Source {
    Orbit,
    Kick,
    Wind,
    Clock,
    Pitch,
}
#[derive(Copy, Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Target {
    Corte,
    Eco,
    Probabilidad,
    Velocidad,
    #[serde(rename = "Afinación")]
    Afinacion,
}
#[derive(Copy, Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Link {
    pub source: Source,
    pub target: Target,
    pub amount: f64,
    pub period: i64,
}
#[derive(Copy, Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Printed {
    pub at: f64,
    pub len: f64,
    pub id: usize,
    pub n: i32,
    pub v: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tune: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub decay: Option<f64>,
}
/// Notes printed from a take. Time is measured in sixteenths.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Print {
    pub bars: i32,
    pub events: Vec<Printed>,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Patch {
    pub bpm: f64,
    pub root: i32,
    pub scale: Scale,
    pub seed: i64,
    pub levels: Vec<f64>,
    pub wave: Vec<usize>,
    pub tune: f64,
    pub cutoff: f64,
    pub q: f64,
    pub echo: f64,
    pub room: f64,
    pub volume: f64,
    pub env: Env,
    pub routes: Vec<i32>,
    pub steps: Vec<i32>,
    pub evolve: bool,
    pub drums: Vec<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub garden: Option<Garden>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub motion: Option<Motion>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timbres: Option<Vec<Timbre>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub growth: Option<Growth>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub links: Option<Vec<Link>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kit: Option<Kit>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub print: Option<Print>,
}
impl Default for Patch {
    fn default() -> Self {
        Self {
            bpm: 78.,
            root: 2,
            scale: Scale::Menor,
            seed: 36,
            levels: vec![65., 41., 55., 44.],
            wave: vec![1, 0],
            tune: 6.,
            cutoff: 1600.,
            q: 2.2,
            echo: 46.,
            room: 52.,
            volume: 72.,
            env: Env { attack: 0.09, decay: 0.38, sustain: 0.45, release: 0.42 },
            routes: vec![0, 2, 3, 1],
            steps: vec![0, 4, 7, -1, 2, 6, 4, 1],
            evolve: true,
            drums: vec![0b00010001, 0b01000100, 0b10101010],
            garden: None,
            motion: None,
            timbres: None,
            growth: None,
            links: None,
            kit: None,
            print: None,
        }
    }
}
pub fn fallback() -> &'static Garden {
    static EMPTY: OnceLock<Garden> = OnceLock::new();
    EMPTY.get_or_init(Garden::default)
}
impl Patch {
    pub fn roots(&self) -> &Garden {
        self.garden.as_ref().unwrap_or_else(|| fallback())
    }
    pub fn roots_mut(&mut self) -> &mut Garden {
        self.garden.get_or_insert_with(Garden::default)
    }
    /// The kit in use, or the one its three masks draw.
    pub fn kit_mut(&mut self) -> &mut Kit {
        let masks = self.drums.clone();
        self.kit.get_or_insert_with(|| Kit::from_masks(&masks))
    }
    pub fn level(&self, id: usize) -> f64 {
        self.levels.get(id).copied().unwrap_or(46.)
    }
    pub fn timbre(&self, id: usize) -> Timbre {
        self.timbres.as_ref().map_or(Timbre::Vco, |t| t[id])
    }
    pub fn locked(&self, id: usize) -> bool {
        self.growth.as_ref().is_some_and(|g| g.locks[id])
    }
    pub fn audible(&self, id: usize) -> bool {
        self.roots().open(id) && self.level(id) != 0. && (id == 4 || self.routes[id] >= 0)
    }
}
pub fn presets() -> [(&'static str, Patch); 5] {
    use Scale::*;
    let env = |attack, decay, sustain, release| Env { attack, decay, sustain, release };
    [
        (
            "Piano de jardín",
            Patch {
                timbres: Some(HOUSE.to_vec()),
                levels: vec![61., 52., 49., 39.],
                env: env(0.055, 0.54, 0.62, 0.54),
                ..Patch::default()
            },
        ),
        ("Jardín de lluvia", Patch::default()),
        (
            "Neón de madrugada",
            Patch {
                root: 5,
                bpm: 94.,
                scale: Dorica,
                seed: 129,
                levels: vec![46., 27., 61., 62.],
                wave: vec![2, 1],
                cutoff: 740.,
                q: 4.1,
                steps: vec![0, 0, 3, 7, 4, -1, 2, 3],
                routes: vec![0, 1, 2, 3],
                env: env(0.02, 0.21, 0.3, 0.22),
                ..Patch::default()
            },
        ),
        (
            "Nubes de papel",
            Patch {
                bpm: 62.,
                root: 0,
                scale: Mayor,
                seed: 45,
                steps: vec![7, -1, 2, 6, 4, 9, -1, 3],
                levels: vec![58., 53., 35., 0.],
                routes: vec![2, 1, 0, 3],
                echo: 70.,
                room: 86.,
                env: env(0.42, 0.62, 0.64, 0.89),
                ..Patch::default()
            },
        ),
        (
            "Tren de regreso",
            Patch {
                bpm: 85.,
                scale: Pentatonica,
                root: 7,
                seed: 2,
                wave: vec![0, 1],
                steps: vec![0, 3, 2, -1, 4, 6, 3, 1],
                levels: vec![66., 38., 54., 51.],
                routes: vec![1, 0, 2, 3],
                ..Patch::default()
            },
        ),
    ]
}
/// One plug per jack. Switching occupied inputs trades the two leads.
pub fn route(current: &[i32], source: usize, dest: i32) -> Vec<i32> {
    let mut next = current.to_vec();
    if let Some(other) = next.iter().position(|&d| d == dest) {
        next[other] = current[source]
    }
    next[source] = if current[source] == dest { -1 } else { dest };
    next
}
pub fn random(seed: i64) -> f64 {
    const K: i32 = 0x45d9f3b;
    let mut x = (seed as i32 ^ K).wrapping_mul(K);
    x = (x ^ (x as u32 >> 16) as i32).wrapping_mul(K);
    (x ^ (x as u32 >> 16) as i32) as u32 as f64 / 4294967296.
}
pub struct Phrase {
    pub lead: Option<i32>,
    pub bass: i32,
    pub chord: [i32; 4],
    pub drums: Vec<bool>,
}
pub fn phrase(p: &Patch, seed: i64, evolve: bool, i: i64, harmonic_bar: Option<i64>) -> Phrase {
    let (step, bar) = ((i % 8) as usize, i / 8);
    let scale = p.scale.steps();
    let n = scale.len() as i32;
    let degree = p.steps[step];
    let pace = p.growth.as_ref().map_or(2, |g| g.pace);
    let shift = if evolve {
        [0, 3, 5, 4, 0, 5, 2, 4][(harmonic_bar.unwrap_or(bar) / pace % 8) as usize]
    } else {
        0
    };
    let pitch = |d: i32| 48 + p.root + scale[((d + shift) % n) as usize] + 12 * ((d + shift) / n);
    let mutation = p.growth.as_ref().map_or(28., |g| g.mutation) / 100.;
    let variation = if evolve && bar > 0 && random(i + seed) < mutation { 2 } else { 0 };
    Phrase {
        lead: (degree >= 0).then(|| pitch(degree + variation)),
        bass: pitch(0) - 12,
        chord: [0, 2, 4, 6].map(pitch),
        drums: p.drums.iter().map(|m| m & (1 << step) != 0).collect(),
    }
}
