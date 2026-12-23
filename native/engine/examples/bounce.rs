//! cargo run --release --example bounce -- in.json out.f32 bars · for compare.mjs
use std::sync::Arc;
fn main() {
    let args: Vec<String> = std::env::args().collect();
    let text = std::fs::read_to_string(&args[1]).unwrap();
    let book = garden_core::project::decode(&text).unwrap();
    let start = std::time::Instant::now();
    let out = garden_engine::bounce(&[(Arc::new(book.patch), args[3].parse().unwrap())], 44100.);
    let seconds = out.len() as f64 / 44100.;
    eprintln!("{:.0}x real time", seconds / start.elapsed().as_secs_f64());
    let bytes: Vec<u8> = out.iter().flatten().flat_map(|x| x.to_le_bytes()).collect();
    std::fs::write(&args[2], bytes).unwrap();
}
