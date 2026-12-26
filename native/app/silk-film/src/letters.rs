//! Words as shapes: the four faces of a film, and whatever else can write what they cannot.
use rustybuzz::{
    UnicodeBuffer,
    ttf_parser::{GlyphId, OutlineBuilder, Tag},
};
use std::{cell::RefCell, collections::HashMap, sync::Arc};
use tiny_skia::{Path, PathBuilder};

#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash)]
pub enum Face {
    /// What is read: figures of one width.
    Read,
    /// A title.
    Loud,
    Kana,
    /// A figure on a screen.
    Pixel,
}
struct Font {
    face: rustybuzz::Face<'static>,
    glyphs: RefCell<HashMap<u16, Option<Arc<Path>>>>,
}
impl Font {
    fn new(bytes: &'static [u8], index: u32) -> Option<Self> {
        Some(Self { face: rustybuzz::Face::from_slice(bytes, index)?, glyphs: RefCell::default() })
    }
    fn has(&self, c: char) -> bool {
        self.face.glyph_index(c).is_some()
    }
}
struct Outline(PathBuilder);
impl OutlineBuilder for Outline {
    fn move_to(&mut self, x: f32, y: f32) {
        self.0.move_to(x, -y)
    }
    fn line_to(&mut self, x: f32, y: f32) {
        self.0.line_to(x, -y)
    }
    fn quad_to(&mut self, a: f32, b: f32, x: f32, y: f32) {
        self.0.quad_to(a, -b, x, -y)
    }
    fn curve_to(&mut self, a: f32, b: f32, c: f32, d: f32, x: f32, y: f32) {
        self.0.cubic_to(a, -b, c, -d, x, -y)
    }
    fn close(&mut self) {
        self.0.close()
    }
}
/// A glyph where it goes: its shape, at one unit an em, and its place in ems.
pub struct Mark {
    pub shape: Option<Arc<Path>>,
    pub scale: f32,
    pub x: f32,
    pub y: f32,
}
pub struct Line {
    pub marks: Vec<Mark>,
    /// Its width, in ems.
    pub wide: f64,
}
pub struct Letters {
    own: [Font; 3],
    others: Vec<Font>,
    lines: RefCell<HashMap<(Face, String), Arc<Line>>>,
}
impl Default for Letters {
    fn default() -> Self {
        Self::new()
    }
}
impl Letters {
    pub fn new() -> Self {
        let mut mono = Font::new(include_bytes!("../../silk/assets/Mono.ttf"), 0).expect("Geist Mono");
        mono.face.set_variation(Tag::from_bytes(b"wght"), 600.);
        let dela = Font::new(include_bytes!("../../silk/assets/Dela.ttf"), 0).expect("Dela Gothic One");
        let pixel = Font::new(include_bytes!("../../silk/assets/Pixel.ttf"), 0).expect("Geist Pixel");
        Self { own: [mono, dela, pixel], others: Vec::new(), lines: RefCell::default() }
    }
    /// A face for what the others have no letters for, such as one of the system's.
    pub fn add(&mut self, bytes: &'static [u8], index: u32) {
        self.others.extend(Font::new(bytes, index));
        self.lines.borrow_mut().clear()
    }
    /// The first letter that no face can write.
    pub fn lacks(&self, s: &str) -> Option<char> {
        s.chars().find(|c| !c.is_whitespace() && !self.own.iter().chain(&self.others).any(|f| f.has(*c)))
    }
    fn font(&self, face: Face, c: char) -> &Font {
        let first = &self.own[[0, 1, 1, 2][face as usize]];
        std::iter::once(first).chain(&self.own).chain(&self.others).find(|f| f.has(c)).unwrap_or(first)
    }
    pub fn line(&self, face: Face, s: &str) -> Arc<Line> {
        let key = (face, s.to_owned());
        if let Some(l) = self.lines.borrow().get(&key) {
            return l.clone();
        }
        let (mut marks, mut x) = (Vec::new(), 0f32);
        let mut write = |font: &Font, run: &str| {
            let mut b = UnicodeBuffer::new();
            b.push_str(run);
            b.guess_segment_properties();
            let (out, k) = (rustybuzz::shape(&font.face, &[], b), 1. / font.face.units_per_em() as f32);
            for (g, p) in out.glyph_infos().iter().zip(out.glyph_positions()) {
                let shape = font.glyphs.borrow_mut().entry(g.glyph_id as u16).or_insert_with(|| {
                    let mut o = Outline(PathBuilder::new());
                    font.face.outline_glyph(GlyphId(g.glyph_id as u16), &mut o)?;
                    o.0.finish().map(Arc::new)
                }).clone();
                marks.push(Mark { shape, scale: k, x: x + p.x_offset as f32 * k, y: -p.y_offset as f32 * k });
                x += p.x_advance as f32 * k
            }
        };
        // each stretch in the first face that can write it
        let mut run: Option<(&Font, String)> = None;
        for c in s.chars() {
            let f = self.font(face, c);
            match &mut run {
                Some((g, text)) if std::ptr::eq(*g, f) || c.is_whitespace() => text.push(c),
                _ => {
                    if let Some((g, text)) = run.replace((f, c.into())) {
                        write(g, &text)
                    }
                }
            }
        }
        if let Some((g, text)) = run {
            write(g, &text)
        }
        let line = Arc::new(Line { marks, wide: x as f64 });
        let mut kept = self.lines.borrow_mut();
        // clocks and counters write new words all the time
        if kept.len() > 600 {
            kept.clear()
        }
        kept.insert(key, line.clone());
        line
    }
}
