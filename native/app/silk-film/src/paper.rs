//! The paper under the ink, as a risograph leaves it: its tooth shows as fine
//! specks of ink on the bare sheet, and as bare specks where ink lies thin.
//! It holds still: what moves is the print, not the sheet.
use crate::pen::{Inks, Pen};
use std::{cell::RefCell, sync::Arc};
use tiny_skia::{FilterQuality, IntSize, Paint, Pattern, Pixmap, Rect, SpreadMode, Transform};

pub const TILE: usize = 512;
/// How strong the grain is in a film.
const GRAIN: f32 = 0.5;

/// A tile of paper that repeats without a seam, the same one every time: RGBA, not premultiplied.
pub fn paper_bytes(n: usize, ink: u32, ground: u32, dark: bool) -> Vec<u8> {
    let mut seed = 0x9e37_79b9u32;
    let mut rand = || {
        seed ^= seed << 13;
        seed ^= seed >> 17;
        seed ^= seed << 5;
        seed as f64 / 4294967296.
    };
    let mut field = |cells: usize| {
        let v: Vec<f64> = (0..cells * cells).map(|_| rand() as f32 as f64).collect();
        let ease = |k: f64| k * k * (3. - 2. * k);
        move |x: usize, y: usize| {
            let (u, w) = (x as f64 / n as f64 * cells as f64, y as f64 / n as f64 * cells as f64);
            let (i, j) = (u as usize, w as usize);
            let (a, b) = (ease(u - i as f64), ease(w - j as f64));
            let at = |x: usize, y: usize| v[y % cells * cells + x % cells];
            (at(i, j) * (1. - a) + at(i + 1, j) * a) * (1. - b) + (at(i, j + 1) * (1. - a) + at(i + 1, j + 1) * a) * b
        }
    };
    // how thick the ink was laid (wide), and the fibres that take it (narrow)
    // (light ink on a dark sheet: a dark speck weighs more on it, so it is fainter)
    let most = if dark { 0.42 } else { 1. };
    let (laid, fibre) = (field(9), field(n / 2));
    let mut out = Vec::with_capacity(n * n * 4);
    for y in 0..n {
        for x in 0..n {
            let f = 0.55 * fibre(x, y) + 0.45 * rand();
            let bare = f * (0.6 + 0.4 * laid(x, y)) > 0.51;
            let (c, a) = if bare { (ground, (0.2 + 0.5 * rand()) * most) } else { (ink, (0.42 - f).max(0.) * 0.62) };
            out.extend([(c >> 16) as u8, (c >> 8) as u8, c as u8, (a * 255.).round() as u8])
        }
    }
    out
}
/// The tile in a palette's own ink and ground, and the sheet it makes at the
/// size of the picture: both are kept while they are the ones in use.
#[derive(Default)]
pub struct Paper(RefCell<Option<Tile>>, RefCell<Option<Laid>>);
type Key = (u32, u32, bool);
type Tile = (Key, Arc<Pixmap>);
type Laid = ((Key, (u32, u32), [u32; 6]), Pixmap);
impl Paper {
    fn tile(&self, i: &Inks) -> Arc<Pixmap> {
        let key = (i.ink, i.ground, i.dark);
        let mut kept = self.0.borrow_mut();
        if let Some((_, tile)) = kept.as_ref().filter(|k| k.0 == key) {
            return tile.clone();
        }
        let mut all = paper_bytes(TILE, i.ink, i.ground, i.dark);
        for p in all.as_chunks_mut::<4>().0 {
            let a = p[3] as u32;
            for c in &mut p[..3] {
                *c = ((*c as u32 * a + 127) / 255) as u8
            }
        }
        let size = IntSize::from_wh(TILE as u32, TILE as u32).expect("a tile");
        let tile = Arc::new(Pixmap::from_vec(all, size).expect("as many bytes as it takes"));
        *kept = Some((key, tile.clone()));
        tile
    }
    /// Lays it over what is drawn, in the sheet's own units: a preview and its export have the same grain.
    pub fn lay(&self, p: &mut Pen, w: f64, h: f64) {
        let (i, at, size) = (p.inks, p.place(), p.size());
        let key = ((i.ink, i.ground, i.dark), size, [at.sx, at.kx, at.ky, at.sy, at.tx, at.ty].map(f32::to_bits));
        let mut kept = self.1.borrow_mut();
        if kept.as_ref().is_none_or(|k| k.0 != key) {
            let Some(mut sheet) = Pixmap::new(size.0, size.1) else { return };
            let tile = self.tile(&i);
            let shader = Pattern::new(tile.as_ref().as_ref(), SpreadMode::Repeat, FilterQuality::Bilinear, GRAIN, Transform::identity());
            if let Some(r) = Rect::from_xywh(0., 0., w as f32, h as f32) {
                sheet.fill_rect(r, &Paint { shader, anti_alias: false, ..Paint::default() }, at, None)
            }
            *kept = Some((key, sheet))
        }
        if let Some((_, sheet)) = kept.as_ref() {
            p.over(sheet.data())
        }
    }
}
