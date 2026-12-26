//! Silk's films: a song as a moving print. The same second is always the same
//! picture, so a preview and its export are one, and pictures can be made in
//! any order, on as many threads as there are.
//!
//! ```
//! use silk_film::{film::{Film, Music}, machines::Machine, pen::Inks, stage::{Look, Stage}};
//! # let inks = Inks { ground: 0x101216, plate: 0x191c22, well: 0x0b0d10, cap: 0x272b34, ink: 0xf4f1ea, soft: 0x9aa0ab, side: 0x05060a, edge: 0x4b515e, hair: 0x2b303a, tone: 0xff6d1f, live: 0x97dbab, drift: 0x8e76ec, channels: [0xf6af7e, 0x97dbab, 0x8e76ec, 0xe58c95, 0x7fb8e6, 0xf2d38b, 0xd59be0, 0x8fd6d2], dark: true };
//! let film = Film::live("Azotea", "lofisons", "ロフィソンズ".into(), 82., 60.);
//! let mut picture = tiny_skia::Pixmap::new(480, 270).unwrap();
//! Stage::default().draw(picture.as_mut(), &film, 0., &Look::new(inks, Machine::Patchbay));
//! ```
pub mod analog;
pub mod deck;
pub mod film;
pub mod letters;
pub mod machines;
pub mod paper;
pub mod parts;
pub mod pen;
pub mod sampler;
pub mod stage;
pub mod tape;
pub mod tint;
pub mod words;
pub use {
    deck::{Cover, Label, Print},
    film::{Control, Film, Music, Part, Played, Section, Shot, Sound},
    letters::{Face, Letters},
    machines::{MACHINES, Machine},
    pen::{Inks, Pen, W},
    stage::{Brand, Camera, Crew, FORMATS, Format, Look, Sheet, Stage, Turn},
    tiny_skia,
};
