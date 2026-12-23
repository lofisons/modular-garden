//! Clothes for the sound. A look changes the voices, their contour, the space
//! and the sleigh bells. The notes, the tempo and the harmony stay.
use garden_core::{
    music::{Env, Patch, Timbre},
    rhythm::Clip,
};
use serde::Deserialize;
use std::sync::LazyLock;

/// How a carol wears it: who sings the second time, and the beat.
#[derive(Deserialize)]
pub struct Carol {
    pub second: String,
    pub swing: i32,
    pub level: i32,
    /// Kick, snare, hat and the sleigh bells.
    pub drums: [String; 4],
}
#[derive(Deserialize)]
pub struct Look {
    pub name: String,
    pub title: String,
    pub about: String,
    pub timbres: Vec<Timbre>,
    env: Env,
    pub cutoff: f64,
    q: f64,
    pub echo: f64,
    pub room: f64,
    pub levels: Vec<f64>,
    pub carol: Carol,
}
#[derive(Deserialize)]
struct Wardrobe {
    bell: Clip,
    looks: Vec<Look>,
}
static WARDROBE: LazyLock<Wardrobe> = LazyLock::new(|| serde_json::from_str(include_str!("../../../src/looks.json")).expect("the wardrobe"));
pub fn looks() -> &'static [Look] {
    &WARDROBE.looks
}
pub fn look(name: &str) -> Option<&'static Look> {
    looks().iter().find(|l| l.name == name)
}
const SHAKER: usize = 7;
impl Look {
    /// What does not glide: the voices, their contour and the bells, unless
    /// the shaker already plays a sample of somebody's.
    pub fn wear(&self, p: &mut Patch) {
        p.timbres = Some(self.timbres.clone());
        p.env = self.env;
        p.q = self.q;
        let row = &mut p.kit_mut().rows[SHAKER];
        if row.clip.is_none() {
            row.clip = Some(WARDROBE.bell.clone())
        }
    }
    /// The level of a voice. One that is silent stays silent.
    pub fn level(&self, p: &Patch, id: usize) -> Option<f64> {
        (id != 3 && p.level(id) != 0.).then(|| self.levels[id])
    }
    /// Everything at once, for a hand.
    pub fn put_on(&self, p: &mut Patch) {
        self.wear(p);
        let to: Vec<f64> = (0..5).map(|i| self.level(p, i).unwrap_or(p.level(i))).collect();
        p.levels = to;
        (p.cutoff, p.echo, p.room) = (self.cutoff, self.echo, self.room)
    }
    pub fn worn(&self, p: &Patch) -> bool {
        p.timbres.as_ref() == Some(&self.timbres) && p.env == self.env
    }
}
