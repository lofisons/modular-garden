// SPDX-License-Identifier: GPL-3.0-only
//! A small garden inside a link. The links are those of the web, so whoever
//! gets one needs nothing but a browser.
use garden_core::project::{Book, PROJECT_LIMIT, decode, encode};
use rune_deflate::{compress_zlib, decompress_zlib_limit};

const HOME: &str = "https://lofisons.com/modular-garden/app/";
const MARK: &str = "#garden=";
const LETTERS: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

fn letters(data: &[u8]) -> String {
    let mut out = String::new();
    for c in data.chunks(3) {
        let n = c.iter().fold(0u32, |n, b| n << 8 | *b as u32) << (8 * (3 - c.len()));
        for i in 0..=c.len() {
            out.push(LETTERS[(n >> (18 - 6 * i) & 63) as usize] as char)
        }
    }
    out
}
fn bytes(text: &str) -> Option<Vec<u8>> {
    let (mut out, mut n, mut bits) = (vec![], 0u32, 0);
    for b in text.bytes() {
        let v = LETTERS.iter().position(|l| *l == b)?;
        n = n << 6 | v as u32;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((n >> bits) as u8);
            n &= (1 << bits) - 1
        }
    }
    Some(out)
}
pub fn share(book: &Book) -> Result<String, String> {
    let mut patches = std::iter::once(&book.patch).chain(book.scenes.iter().map(|s| &s.patch));
    if patches.any(|p| p.kit.iter().any(|k| k.rows.iter().any(|r| r.clip.is_some()))) {
        return Err("Hay muestras locales. Exporta un .garden si tienes permiso para compartirlas.".into());
    }
    let packed = compress_zlib(encode(book)?.as_bytes(), 9);
    if packed.len() > 5500 {
        return Err("Semilla extensa. Compártela como archivo .garden.".into());
    }
    Ok(format!("{HOME}{MARK}{}", letters(&packed)))
}
/// The garden of a link, whatever surrounds it.
pub fn open(text: &str) -> Result<Book, String> {
    let bad = || "Este enlace no trae una semilla.".to_owned();
    if let Some((_, name)) = text.split_once("#seed=") {
        let name = name.split(|c: char| !c.is_alphanumeric()).next().unwrap_or("");
        let i = garden_core::examples::SEEDS.iter().position(|s| *s == name).ok_or_else(bad)?;
        return Ok(garden_core::examples::examples()[i].clone());
    }
    let (_, code) = text.split_once(MARK).ok_or_else(bad)?;
    let code: String = code.chars().take_while(|c| c.is_ascii_alphanumeric() || "-_".contains(*c)).collect();
    if code.is_empty() || code.len() > 7400 {
        return Err(bad());
    }
    let data = bytes(&code).ok_or_else(bad)?;
    let plain = decompress_zlib_limit(&data, PROJECT_LIMIT).map_err(|_| "El enlace llegó incompleto. Pide que lo copien otra vez.".to_owned())?;
    decode(std::str::from_utf8(&plain).map_err(|_| bad())?).map_err(|_| "Semilla inválida o incompatible.".into())
}
