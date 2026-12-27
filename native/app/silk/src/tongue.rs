//! The few words the parts say by themselves, in Spanish as they are written, and in English when
//! the app speaks it: the names of palettes and accents, and the player's keys for whoever listens.
use std::{cell::Cell, collections::HashMap, sync::OnceLock};

// of the thread that draws the window: an app says it at the head of its view
thread_local!(static ENGLISH: Cell<bool> = const { Cell::new(false) });
const WORDS: [(&str, &str); 20] = [
    ("Naranja", "Orange"),
    ("Menta", "Mint"),
    ("Obsidiana", "Obsidian"),
    ("Miel", "Honey"),
    ("Cielo", "Sky"),
    ("Rosa", "Rose"),
    ("El de la paleta", "The palette's own"),
    ("Anterior", "Previous"),
    ("Pausar", "Pause"),
    ("Tocar", "Play"),
    ("Siguiente", "Next"),
    ("Parar", "Stop"),
    ("Mezclar", "Shuffle"),
    ("Repetir", "Repeat"),
    ("Me gusta", "Like"),
    ("Pantalla", "Screen"),
    ("Volumen", "Volume"),
    ("Hold: bloquear las teclas", "Hold: lock the keys"),
    ("Lugar en la canción", "Place in the song"),
    ("Letra", "Lyrics"),
];

pub fn speak(english: bool) {
    ENGLISH.set(english)
}
/// A word of the parts, or a palette's name, in the language the app speaks.
pub fn said(word: &'static str) -> &'static str {
    if ENGLISH.get() { in_english(word) } else { word }
}
fn in_english(word: &'static str) -> &'static str {
    static ALL: OnceLock<HashMap<&str, String>> = OnceLock::new();
    let all = ALL.get_or_init(|| {
        let palettes = crate::PALETTES.iter().map(|p| (p.name, p.name.replace(" claro", " light").replace(" oscuro", " dark")));
        WORDS.iter().map(|w| (w.0, w.1.to_owned())).chain(palettes).collect()
    });
    all.get(word).map_or(word, String::as_str)
}

#[cfg(test)]
mod tests {
    use super::in_english;
    #[test]
    fn no_palette_nor_accent_stays_in_spanish() {
        for p in &crate::PALETTES {
            assert!(![" claro", " oscuro"].iter().any(|s| in_english(p.name).ends_with(s)));
            for a in p.accents {
                assert!(a.name == "Plata" || in_english(a.name) != a.name, "{}", a.name)
            }
        }
        assert_eq!((in_english("lofisons claro"), in_english("Orchid")), ("lofisons light", "Orchid"))
    }
}
