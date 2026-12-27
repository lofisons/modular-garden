//! Silk's parts for Rune: the same laws, springs, palettes and signs as the
//! web's (`../core`, `../react`), drawn by Rune.
//!
//! A view makes one [`Silk`] from the palette, the accent and whether things
//! may move, and asks it for its parts. A part never keeps a value: it shows
//! the host's and says what the hand wants.
mod body;
mod disc;
mod glyphs;
pub mod hand;
pub mod ink;
mod kana;
mod keys;
mod knob;
mod page;
mod music;
mod palettes;
mod reel;
mod roll;
mod play;
mod player;
mod sheet;
mod shelf;
mod tint;
mod tongue;
mod words;
mod envelope;
mod fader;

pub use disc::Disc;
pub use envelope::stages;
pub use body::{FEEL, Way, follow};
pub use glyphs::GLYPHS;
pub use hand::Range;
pub use ink::{Accent, Palette, Silk};
pub use kana::katakana;
pub use keys::{Key, Size, Voice};
pub use music::{Beats, Heard, Neck, Said, Tab};
pub use page::Row;
pub use palettes::PALETTES;
pub use play::{Ivory, MOUSE, Strike, key_at};
pub use player::{Play, Playing, clock};
pub use roll::{Bar, Roll, Touch};
pub use sheet::Entry;
pub use tongue::{said, speak};
pub use tint::{Card, shade, unshade};
pub use shelf::{Shelf, Shown, Turn, initial};
pub use words::{Sung, Verse, line_at};

/// The faces, to give to `AppSpec::fonts`, and the two an app reads by default.
pub const FONTS: &[&[u8]] = &[
    include_bytes!("../assets/Mono.ttf"),
    include_bytes!("../assets/Body.ttf"),
    include_bytes!("../assets/Dela.ttf"),
    include_bytes!("../assets/Pixel.ttf"),
];
pub const FAMILIES: (&str, &str) = ("Geist", "Geist Mono");
