// SPDX-License-Identifier: GPL-3.0-only
//! The window in English. The instrument is written in Spanish and Spanish is
//! the key of every text, as on the web: a text without a translation shows as
//! it was written. The words are the web's (`src/english.json`) and those only
//! the window and its agents say (`native/english.json`).
//!
//! In a key `{}` stands for anything, `{n}` for a figure or a note and `{who}`
//! for a voice, a deck or a row of the drums. What a slot holds is translated too.
use rune::El;
use std::{
    cell::RefCell,
    collections::HashMap,
    sync::{OnceLock, atomic::{AtomicBool, Ordering::Relaxed}},
};

static ENGLISH: AtomicBool = AtomicBool::new(false);
#[cfg(test)]
thread_local! { static HERE: std::cell::Cell<bool> = const { std::cell::Cell::new(false) }; }

pub fn english() -> bool {
    #[cfg(test)]
    return HERE.get() || ENGLISH.load(Relaxed);
    #[cfg(not(test))]
    ENGLISH.load(Relaxed)
}
/// A test speaks for its own thread, and leaves the pictures of the others alone.
pub fn speak(english: bool) {
    #[cfg(test)]
    HERE.set(english);
    #[cfg(not(test))]
    aloud(english)
}
/// Every thread at once, the one that paints the picture on air too.
pub fn aloud(english: bool) {
    silk_film::words::speak(english);
    ENGLISH.store(english, Relaxed)
}
/// What the computer is set to: Spanish if it says so, and English otherwise.
pub fn system() -> bool {
    if cfg!(test) {
        return false;
    }
    #[cfg(windows)]
    {
        #[link(name = "kernel32")]
        unsafe extern "system" {
            fn GetUserDefaultUILanguage() -> u16;
        }
        // SAFETY: it takes nothing and gives a number.
        unsafe { GetUserDefaultUILanguage() & 0x3ff != 0x0a }
    }
    #[cfg(not(windows))]
    {
        let set = ["LC_ALL", "LC_MESSAGES", "LANG"].iter().find_map(|k| std::env::var(k).ok().filter(|v| !v.is_empty()));
        // A window opened from the Finder has no LANG.
        let asked = || std::process::Command::new("defaults").args(["read", "-g", "AppleLocale"]).output().ok();
        let set = if cfg!(target_os = "macos") { asked().map(|o| String::from_utf8_lossy(&o.stdout).into_owned()).or(set) } else { set };
        !set.unwrap_or_default().starts_with("es")
    }
}

const WHO: [&str; 16] = [
    "lead", "pad", "bajo", "batería", "drums", "aire", "plato A", "plato B", "kick", "snare", "clap", "hat", "open", "rim", "tom", "shaker",
];
#[derive(Clone, Copy, PartialEq)]
enum Slot {
    Any,
    Short,
    Who,
}
struct Phrase {
    /// The words around the slots: one more than them.
    said: Vec<String>,
    slots: Vec<Slot>,
    english: Vec<String>,
}
fn cut(v: &str) -> (Vec<String>, Vec<Slot>) {
    let (mut words, mut slots, mut rest) = (vec![], vec![], v);
    while let Some((slot, at, len)) = [("{}", Slot::Any), ("{n}", Slot::Short), ("{who}", Slot::Who)]
        .into_iter()
        .filter_map(|(k, s)| rest.find(k).map(|at| (s, at, k.len())))
        .min_by_key(|x| x.1)
    {
        words.push(rest[..at].to_owned());
        slots.push(slot);
        rest = &rest[at + len..]
    }
    words.push(rest.to_owned());
    (words, slots)
}
struct Book {
    words: HashMap<String, String>,
    loud: HashMap<String, String>,
    phrases: Vec<Phrase>,
}
fn book() -> &'static Book {
    static BOOK: OnceLock<Book> = OnceLock::new();
    BOOK.get_or_init(|| {
        let read = |raw: &str| serde_json::from_str::<HashMap<String, String>>(raw).expect("a dictionary");
        let mut words = read(include_str!("../../../src/english.json"));
        words.extend(read(include_str!("../../english.json")));
        let mut phrases: Vec<_> = words
            .iter()
            .filter(|(k, _)| k.contains('{'))
            .map(|(k, v)| {
                let (said, slots) = cut(k);
                Phrase { said, slots, english: cut(v).0 }
            })
            .collect();
        // The one with the most words of its own is the one that was meant.
        phrases.sort_by_key(|p| {
            let own = p.said.iter().map(|w| w.chars().count()).sum::<usize>();
            let named = p.slots.contains(&Slot::Who);
            (std::cmp::Reverse(own + if named { 9 } else { 0 }), p.said.clone())
        });
        words.retain(|k, _| !k.contains('{'));
        let loud = words.iter().map(|(k, v)| (k.to_uppercase(), v.to_uppercase())).collect();
        Book { words, loud, phrases }
    })
}
impl Phrase {
    fn read(&self, v: &str) -> Option<String> {
        let mut rest = v.strip_prefix(&*self.said[0])?;
        let mut all = vec![];
        for (i, slot) in self.slots.iter().enumerate() {
            let next = &self.said[i + 1];
            let at = if i + 1 == self.slots.len() {
                rest.strip_suffix(&**next)?.len()
            } else {
                rest.find(&**next)?
            };
            let held = &rest[..at];
            let fits = match slot {
                Slot::Any => !held.is_empty(),
                Slot::Short => held.len() < 7 && (held.chars().count() == 1 || held.contains(|c: char| c.is_ascii_digit())),
                Slot::Who => WHO.iter().any(|w| w.to_lowercase() == held.to_lowercase()),
            };
            if !fits {
                return None;
            }
            all.push(held);
            rest = &rest[at + next.len()..]
        }
        let mut out = self.english[0].clone();
        for (i, held) in all.into_iter().enumerate() {
            // What is quoted is a name somebody gave.
            out += &if self.said[i].ends_with('«') { plain(held) } else { find(held) };
            out += &self.english[i + 1]
        }
        Some(out)
    }
}
/// Marks a name that somebody gave, so it is never taken for one of ours.
pub fn own(name: &str) -> String {
    if english() { format!("{OWN}{name}") } else { name.to_owned() }
}
const OWN: char = '\u{2060}';
fn plain(v: &str) -> String {
    v.replace(OWN, "")
}
fn find(v: &str) -> String {
    let core = v.trim();
    if core.starts_with(OWN) && !core.contains(" · ") || !core.contains(char::is_alphabetic) {
        return plain(v);
    }
    let known = || {
        let b = book();
        if let Some(e) = b.words.get(core).or_else(|| b.loud.get(core)) {
            return Some(e.clone());
        }
        if let Some((sign, rest)) = core.split_once(' ')
            && !sign.contains(char::is_alphanumeric)
            && sign != "«"
            && let Some(e) = b.words.get(rest)
        {
            return Some(format!("{sign} {e}"));
        }
        if let Some(e) = b.phrases.iter().find_map(|p| p.read(core)) {
            return Some(e);
        }
        // A row and its step: Bombo 3.
        if let Some((name, n)) = core.rsplit_once(' ')
            && n.bytes().all(|c| c.is_ascii_digit())
            && let Some(e) = b.words.get(name)
        {
            return Some(format!("{e} {n}"));
        }
        core.contains(" · ").then(|| core.split(" · ").map(find).collect::<Vec<_>>().join(" · "))
    };
    match known() {
        Some(e) => {
            let mut e = plain(&v.replacen(core, &e, 1));
            for many in ["bars", "beats", "steps", "hits", "notes"] {
                if let Some(at) = e.find(&format!("1 {many}"))
                    && !e[..at].ends_with(|c: char| c.is_ascii_digit() || ".,/".contains(c))
                {
                    e.remove(at + 1 + many.len());
                }
            }
            e
        }
        None => {
            #[cfg(test)]
            MISSED.with_borrow_mut(|m| m.insert(core.to_owned()));
            plain(v)
        }
    }
}
#[cfg(test)]
thread_local! { pub static MISSED: RefCell<std::collections::BTreeSet<String>> = const { RefCell::new(std::collections::BTreeSet::new()) }; }

/// The text in the language of the window.
pub fn tr(v: impl Into<String>) -> String {
    thread_local! { static SEEN: RefCell<HashMap<String, String>> = RefCell::default(); }
    let v = v.into();
    if !english() || v.is_empty() {
        return v;
    }
    SEEN.with_borrow_mut(|seen| {
        if let Some(e) = seen.get(&v) {
            return e.clone();
        }
        // Figures change all the time; what was said long ago is let go.
        if seen.len() > 4000 {
            seen.clear()
        }
        let e = find(&v);
        seen.insert(v, e.clone());
        e
    })
}
/// Rune's text, in the language of the window.
pub fn text(v: impl Into<String>) -> El {
    rune::text(tr(v))
}
/// What an element is called for whoever listens, and what it says on hover.
pub trait Told {
    fn named(self, v: impl Into<String>) -> Self;
    fn hint(self, v: impl Into<String>) -> Self;
}
impl Told for El {
    fn named(self, v: impl Into<String>) -> Self {
        self.label(tr(v))
    }
    fn hint(self, v: impl Into<String>) -> Self {
        self.help(tr(v))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn says_it_in_english() {
        speak(true);
        for (es, en) in [
            ("Sesión", "Session"),
            ("SESIÓN", "SESSION"),
            ("▶ Tocar", "▶ Play"),
            ("Vídeo guardado en /a/b · 3 MB", "Video saved in /a/b · 3 MB"),
            ("batería entra en 4 compases", "drums comes in over 4 bars"),
            ("batería Polvo", "drums Dust"),
            ("no se hizo · plato A gira", "not done · deck A spins"),
            ("«Sesión» se acerca", "“Sesión” draws near"),
            ("Bajo la lluvia", "Bajo la lluvia"),
            ("Dm7", "Dm7"),
            ("Modo Bajo", "Bass mode"),
            ("Caja 5", "Snare 5"),
            ("· Centro", "· Center"),
            ("Bombo 3, acento 42 %, con condición, 2 golpes", "Kick 3, accent 42 %, with a condition, 2 hits"),
            ("tempo.set · mix.set · en 1 comp.", "tempo.set · mix.set · in 1 bar"),
        ] {
            assert_eq!(tr(es), en)
        }
        assert_eq!(tr(format!("Escena · {}", own("Menta"))), "Scene · Menta");
        assert_eq!(tr(format!("{} · filtro abre a 900 Hz en 1 compás", own("NEBLINA"))), "NEBLINA · filter opens to 900 Hz over 1 bar");
        assert_eq!(tr(own("Menta")), "Menta");
        speak(false);
        assert_eq!(tr("Sesión"), "Sesión")
    }
    /// A phrase keeps its slots, and in the same order.
    #[test]
    fn phrases_keep_their_slots() {
        for raw in [include_str!("../../english.json"), include_str!("../../../src/english.json")] {
            for (k, v) in serde_json::from_str::<HashMap<String, String>>(raw).unwrap() {
                assert!(cut(&k).1.len() == cut(&v).1.len(), "{k} · {v}")
            }
        }
    }
}
