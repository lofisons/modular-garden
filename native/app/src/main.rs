// SPDX-License-Identifier: GPL-3.0-only
//! Modular Garden, native. The instrument is drawn with Silk; what an
//! audience sees, with Silk.
#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
mod air;
mod app;
mod audio;
mod born;
mod controls;
mod drums;
mod export;
mod feast;
mod film;
mod flora;
mod frame;
mod garden;
mod grow;
mod hands;
mod icons;
mod kana;
mod kit;
mod library;
mod links;
mod live;
mod manual;
mod memory;
mod mp4;
mod parts;
mod pen;
mod pieces;
mod plates;
mod prints;
#[cfg(test)]
mod qa;
mod roll;
mod screen;
mod seeds;
mod session;
mod shelf;
mod sleeves;
mod sound;
mod stage;
mod take;
mod teller;
mod tongue;
#[cfg(test)]
mod tests;

use app::Studio;
use rune::{AppSpec, WindowEvent};
use session::{Session, Shared, lock};
use std::{
    sync::{Arc, Mutex},
    time::Duration,
};

/// Where agents knock. The same door the web laboratory had.
pub fn port() -> u16 {
    std::env::var("GARDEN_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(47822)
}
fn fresh() -> Studio {
    Studio::new(session(false))
}
fn session(silent: bool) -> Shared {
    Arc::new(Mutex::new(Session::new(audio::open(silent), library::Library::open())))
}
pub const FAMILIES: (&str, &str) = ("Geist", "Geist Mono");
pub const FONTS: &[&[u8]] = &[
    include_bytes!("../assets/Mono.ttf"),
    include_bytes!("../assets/Body.ttf"),
    include_bytes!("../assets/Dela.ttf"),
    include_bytes!("../assets/Pixel.ttf"),
];
pub fn spec() -> AppSpec<Studio> {
    let mut spec = AppSpec::new("Modular Garden", (1440., 940.), fresh, frame::view);
    spec.min_size = Some((1130., 600.));
    spec.fonts = FONTS;
    spec.families = FAMILIES;
    spec.setup = Some(app::setup);
    spec.poll = Some(app::poll);
    spec.on_key = Some(app::key);
    spec
}
fn main() {
    let shared = session(false);
    #[cfg(windows)]
    rune::set_app_icon_resource(1);
    #[cfg(not(windows))]
    {
        let _ = rune::set_app_icon(include_bytes!("../assets/icon.png").to_vec());
    }
    let app = spec().with_init(move || Studio::new(shared)).app_id("com.lofisons.modulargarden").maximized(true).on_window_event(|s, e, _| {
        if matches!(e, WindowEvent::Focused(false)) && !s.keys.is_empty() {
            s.quiet()
        }
        false
    });
    // Nothing after `run` is sure to happen: Rune ends the program itself.
    let app = app.on_quit(keep).on_quit_cleanup(Duration::from_secs(600), |_, done, _| {
        std::thread::spawn(move || {
            film::leave();
            done.finish()
        });
    });
    #[cfg(windows)]
    let app = app.cpu_first(rune::CpuFirst::Auto);
    app.run()
}
/// What changed a moment ago reaches the disk before the window is gone.
fn keep(s: &mut Studio, _: &mut rune::Tx) {
    s.with(|g| {
        g.seal();
        if let Some(book) = g.due(true) {
            g.library.later(book)
        }
    });
    // Whoever was writing ends first, and what is on the disk is the last.
    let library = lock(&s.shared).library.clone();
    let _ = library.settle();
}
