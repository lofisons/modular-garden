// SPDX-License-Identifier: GPL-3.0-only
//! Modular Garden, native. The instrument is drawn with Kinu; what an
//! audience sees, with lofisounds.
#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
mod app;
mod audio;
mod controls;
mod drums;
mod export;
mod flora;
mod frame;
mod garden;
mod grow;
mod hands;
mod icons;
mod kinu;
mod kit;
mod letters;
mod library;
mod live;
mod memory;
mod parts;
mod pieces;
mod prints;
#[cfg(test)]
mod qa;
mod riso;
mod roll;
mod seeds;
mod session;
mod shelf;
mod sound;
mod take;
#[cfg(test)]
mod tests;

use app::Studio;
use rune::{AppSpec, WindowEvent};
use session::{Session, Shared, lock};
use std::sync::{Arc, Mutex};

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
pub fn spec() -> AppSpec<Studio> {
    let mut spec = AppSpec::new("Modular Garden", (1440., 940.), fresh, frame::view);
    spec.min_size = Some((1130., 600.));
    spec.fonts = &[
        include_bytes!("../assets/Mono.ttf"),
        include_bytes!("../assets/Body.ttf"),
        include_bytes!("../assets/Dela.ttf"),
        include_bytes!("../assets/Pixel.ttf"),
    ];
    spec.families = ("Geist", "Geist Mono");
    spec.setup = Some(app::setup);
    spec.poll = Some(app::poll);
    spec.on_key = Some(app::key);
    spec
}
fn main() {
    let shared = session(false);
    let last = shared.clone();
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
    #[cfg(windows)]
    let app = app.cpu_first(rune::CpuFirst::Auto);
    app.run();
    // What changed a moment ago reaches the disk before the window is gone.
    let mut g = lock(&last);
    g.seal();
    if let Some(book) = g.due(true) {
        let _ = g.library.autosave(&book);
    }
}
