//! The sound. `Synth` turns timed commands into samples and knows nothing about
//! music. `Rack` turns the musical plan into commands. The same pair plays live
//! and bounces a file.
mod compressor;
mod dsp;
mod drums;
pub mod platter;
pub mod rack;
pub mod reverb;
pub mod synth;
pub mod tape;
mod waves;
pub mod wav;

pub use rack::{Played, Rack, bounce};
pub use synth::{Cmd, Synth};
pub use tape::Tape;
