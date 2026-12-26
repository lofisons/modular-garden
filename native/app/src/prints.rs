// SPDX-License-Identifier: GPL-3.0-only
//! What an audience sees is printed by Silk: any of its palettes, the four
//! that were born in the garden, or one's own three colours, with an accent
//! over it. The window itself is Kinu's, and never reaches it.
use crate::born::BORN;
use silk::{PALETTES, Palette};
use silk_film::{
    Inks,
    tint::{Tint, contrast, mended, tinted},
};

/// The palette of one's own.
pub const OWN: &str = "propia";
/// The accent that is the palette's.
pub const ITS: &str = "propio";
pub const MINE: Tint = Tint { paper: 0xfffaee, ink: 0x2a1fd0, tone: 0xff6d1f };

#[derive(Clone, PartialEq, Debug)]
pub struct Colours {
    pub palette: String,
    /// One of Silk's accents, or `propio`.
    pub accent: String,
    pub mix: Tint,
    /// The grain of the sheet.
    pub paper: bool,
}
impl Default for Colours {
    fn default() -> Self {
        Self { palette: PALETTES[0].id.into(), accent: "naranja".into(), mix: MINE, paper: true }
    }
}
/// What a picture is printed with.
#[derive(Clone, Copy, PartialEq)]
pub struct Print {
    pub inks: Inks,
    /// It snows.
    pub feast: bool,
    pub paper: bool,
}
pub fn palettes() -> impl Iterator<Item = &'static Palette> {
    PALETTES.iter().chain(&BORN)
}
fn of(id: &str) -> Option<&'static Palette> {
    palettes().find(|p| p.id == id)
}
/// A palette's name in words.
pub fn called(id: &str) -> &'static str {
    of(id).map_or("Tu mezcla", |p| p.name)
}
pub fn known(id: &str) -> bool {
    id == OWN || of(id).is_some()
}
impl Colours {
    pub fn print(&self) -> Print {
        Print { inks: self.inks(&self.accent), feast: matches!(&*self.palette, "navidad" | "nochebuena"), paper: self.paper }
    }
    /// The same palette with another accent on.
    pub fn inks(&self, accent: &str) -> Inks {
        let Some(p) = of(&self.palette) else {
            return if self.palette == OWN { tinted(mended(self.mix), accent) } else { Self::default().inks(accent) };
        };
        let a = p.accents.iter().find(|a| a.id == accent).unwrap_or(&p.accents[0]);
        Inks { ground: p.ground, plate: p.plate, well: p.well, cap: p.cap, ink: p.ink, soft: p.soft, side: p.side, edge: p.edge, hair: p.hair, tone: a.tone, live: a.live, drift: a.drift, channels: p.channels, dark: p.dark }
    }
    /// The accents there are over it: its own is the last, where it has one.
    pub fn accents(&self) -> Vec<(&'static str, &'static str)> {
        match of(&self.palette) {
            Some(p) => p.accents.iter().map(|a| (a.id, a.name)).collect(),
            None => silk_film::tint::ACCENTS.iter().map(|a| (a.0, a.1)).chain([(ITS, "El de la paleta")]).collect(),
        }
    }
    /// What an agent asks for: `nord`, or `nord:light`. It comes with its own accent.
    pub fn ask(&mut self, text: &str) {
        let (name, mode) = text.split_once(':').unwrap_or((text, ""));
        if let Some(id) = named(name, mode) {
            (self.palette, self.accent) = (id.into(), ITS.into())
        }
    }
    pub fn text(&self) -> [String; 4] {
        let Tint { paper, ink, tone } = self.mix;
        [self.palette.clone(), [paper, ink, tone].map(hex).join(" "), self.accent.clone(), if self.paper { "papel" } else { "liso" }.into()]
    }
    /// What was kept. The prints of before Silk are found by their old names.
    pub fn read<'a>(mut lines: impl Iterator<Item = &'a str>) -> Self {
        let mut c = Self::default();
        let palette = lines.next().unwrap_or("");
        let mix: Option<Vec<u32>> = lines.next().unwrap_or("").split_whitespace().map(unhex).collect();
        if let Some([paper, ink, tone]) = mix.as_deref() {
            c.mix = Tint { paper: *paper, ink: *ink, tone: *tone }
        }
        match lines.next() {
            Some(accent) => {
                if known(palette) {
                    c.palette = palette.into()
                }
                if c.accents().iter().any(|a| a.0 == accent) {
                    c.accent = accent.into()
                }
                c.paper = lines.next() != Some("liso")
            }
            None if palette == "custom" => (c.palette, c.accent) = (OWN.into(), ITS.into()),
            // the one everybody had without choosing it
            None if palette == "lofisons" => (),
            None => c.ask(&if palette.contains(':') { palette.to_owned() } else { format!("{palette}:light") }),
        }
        c
    }
}
/// Whether words can be read on this paper.
pub fn reads(t: Tint) -> bool {
    contrast(t.ink, t.paper) >= 4.5
}
/// A palette by its first name, in the light that is asked for or the first it has.
fn named(name: &str, mode: &str) -> Option<&'static str> {
    if name == "navidad" && mode == "dark" {
        return Some("nochebuena");
    }
    let has = |id: &str| of(id).map(|p| p.id);
    has(name).or_else(|| [mode, "light", "dark"].iter().find_map(|m| has(&format!("{name}-{m}"))))
}
/// The names an agent can ask for.
pub fn names() -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for p in palettes() {
        let name = p.id.trim_end_matches("-dark").trim_end_matches("-light");
        if !out.iter().any(|n| n == name) {
            out.push(name.into())
        }
    }
    out
}
pub fn hex(c: u32) -> String {
    format!("#{c:06x}")
}
pub fn unhex(v: &str) -> Option<u32> {
    let v = v.trim().trim_start_matches('#');
    (v.len() == 6 && v.bytes().all(|b| b.is_ascii_hexdigit())).then(|| u32::from_str_radix(v, 16).ok())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(text: &str) -> Colours {
        Colours::read(text.lines())
    }
    #[test]
    fn finds_what_was_kept() {
        assert_eq!(read(""), Colours::default());
        assert_eq!(read("lofisons\n#f8ebd5 #2119c4 #fb542e").palette, "plata");
        for (old, new) in [("nord:dark", "nord-dark"), ("nord", "nord-light"), ("navidad:dark", "nochebuena"), ("softcarbon", "softcarbon"), ("monochrome:amoled", "monochrome-amoled"), ("nada", "plata")] {
            assert_eq!(read(&format!("{old}\n#f8ebd5 #2119c4 #fb542e")).palette, new)
        }
        let mine = read("custom\n#102030 #d0e0f0 #30c0a0");
        assert_eq!((mine.palette.as_str(), mine.accent.as_str(), mine.mix.paper), (OWN, ITS, 0x102030));
        let c = Colours { palette: "gruvbox-dark".into(), accent: "menta".into(), paper: false, ..mine };
        assert_eq!(read(&c.text().join("\n")), c)
    }
    #[test]
    fn every_palette_prints() {
        assert_eq!(palettes().count(), 40);
        for p in palettes() {
            let c = Colours { palette: p.id.into(), ..Default::default() };
            assert!(contrast(c.print().inks.ink, c.print().inks.ground) >= 4., "{}", p.id);
            assert_eq!(c.accents().len(), p.accents.len())
        }
        assert_eq!(names().len(), 25)
    }
}
