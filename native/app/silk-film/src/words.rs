//! What is printed on the machines, in Spanish as it is drawn, and in English when the app speaks it.
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};

static ENGLISH: AtomicBool = AtomicBool::new(false);
pub fn speak(english: bool) {
    ENGLISH.store(english, Relaxed)
}
pub fn said(s: &str) -> &str {
    if !ENGLISH.load(Relaxed) {
        return s;
    }
    match s {
        "ACORDES" => "CHORDS",
        "ATAQUE" => "ATTACK",
        "BAJO" => "BASS",
        "BATERÍA" => "DRUMS",
        "BOBINA" => "REEL",
        "CAÍDA" => "DECAY",
        "CORTE" => "CUTOFF",
        "CUARTO DE CINTA" => "TAPE ROOM",
        "DA" => "GIVES",
        "DOS COMPASES" => "TWO BARS",
        "ECO" => "ECHO",
        "ENVOLVENTE" => "ENVELOPE",
        "EN VIVO" => "LIVE",
        "FILTRO" => "FILTER",
        "GRABAR" => "RECORD",
        "JARDÍN MODULAR" => "MODULAR GARDEN",
        "LO GRABADO" => "RECORDED",
        "MELODÍA" => "LEAD",
        "MEZCLA" => "MIX",
        "PUERTA" => "GATE",
        "RECIBE" => "TAKES",
        "RELOJ" => "CLOCK",
        "RESON." => "RESO.",
        "RETENER" => "HOLD",
        "RITMO" => "RHYTHM",
        "SALA" => "ROOM",
        "SALIDA" => "OUT",
        "SINTETIZADOR DE SESIÓN" => "SESSION SYNTHESIZER",
        "SOSTÉN" => "SUSTAIN",
        "SUELTA" => "RELEASE",
        "TALLER DE CORTES" => "CUTTING ROOM",
        _ => s,
    }
}
