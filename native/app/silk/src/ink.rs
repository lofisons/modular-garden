//! What everything is printed with: a palette's colours, the faces and the signs.
use crate::{glyphs::GLYPHS, palettes::PALETTES};
use rune::{Color, El, Family, TextStyle, text};

/// One of the accents a person can choose, and the two that step aside for it.
#[derive(Copy, Clone, Debug)]
pub struct Accent {
    pub id: &'static str,
    pub name: &'static str,
    pub tone: u32,
    pub live: u32,
    pub drift: u32,
}
/// A palette as it was worked out by `core/palettes.ts`.
#[derive(Copy, Clone, Debug)]
pub struct Palette {
    pub id: &'static str,
    pub name: &'static str,
    pub dark: bool,
    pub ground: u32,
    pub plate: u32,
    pub well: u32,
    pub cap: u32,
    pub ink: u32,
    pub soft: u32,
    pub side: u32,
    pub edge: u32,
    pub hair: u32,
    pub stop: u32,
    pub channels: [u32; 8],
    pub bands: &'static [u32],
    pub accents: &'static [Accent],
}
/// The inks of a view, and whether what it draws may move.
#[derive(Copy, Clone)]
pub struct Silk {
    /// Behind everything.
    pub ground: Color,
    /// What the parts stand on.
    pub plate: Color,
    /// Sunk: a groove, a window, a field.
    pub well: Color,
    /// The top of what is pressed or turned.
    pub cap: Color,
    pub ink: Color,
    pub soft: Color,
    /// The side of a thing that stands.
    pub side: Color,
    /// An outline at rest, and where the hand is.
    pub edge: Color,
    pub awake: Color,
    pub hair: Color,
    /// What the hand sets; what sounds; what something else moves; what is in danger.
    pub tone: Color,
    pub live: Color,
    pub drift: Color,
    pub stop: Color,
    pub channels: [Color; 8],
    pub dark: bool,
    pub still: bool,
}
impl Silk {
    /// A palette or an accent nobody knows is the first: Plata, and orange.
    pub fn new(palette: &str, accent: &str, still: bool) -> Self {
        let p = PALETTES.iter().find(|p| p.id == palette).unwrap_or(&PALETTES[0]);
        let a = p.accents.iter().find(|a| a.id == accent).unwrap_or(&p.accents[0]);
        let c = Color::srgb;
        Self {
            ground: c(p.ground),
            plate: c(p.plate),
            well: c(p.well),
            cap: c(p.cap),
            ink: c(p.ink),
            soft: c(p.soft),
            side: c(p.side),
            edge: c(p.edge),
            awake: c(p.ink),
            hair: c(p.hair),
            tone: c(a.tone),
            live: c(a.live),
            drift: c(a.drift),
            stop: c(p.stop),
            channels: p.channels.map(c),
            dark: p.dark,
            still,
        }
    }
    /// The interface's voice: figures of one width, a little open.
    pub fn mono(size: f32, weight: f32) -> TextStyle {
        TextStyle::new(size, weight).family(Family::Named("Geist Mono"))
    }
    pub fn read(size: f32, weight: f32) -> TextStyle {
        TextStyle::new(size, weight).family(Family::Named("Geist"))
    }
    /// A view's one loud word.
    pub fn display(size: f32) -> TextStyle {
        TextStyle::new(size, 400.).family(Family::Named("Dela Gothic One"))
    }
    /// A figure that is read at a glance.
    pub fn pixel(size: f32) -> TextStyle {
        TextStyle::new(size, 400.).family(Family::Named("Geist Pixel"))
    }
    /// The word over a control.
    pub fn legend(&self, word: &str) -> El {
        text(word.to_uppercase()).font(Self::mono(11., 600.).tracking(0.88)).color(self.soft).truncate()
    }
    pub fn glyph(&self, name: &str, size: f32, color: Color) -> El {
        let sign = GLYPHS.iter().find(|g| g.name == name);
        debug_assert!(sign.is_some(), "no sign is called {name}");
        rune::icon(sign.unwrap_or(&GLYPHS[0]), size).color(color)
    }
}
