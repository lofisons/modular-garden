//! A disc: an outline with its name over the hub and who it is by under it, in
//! katakana. It turns by where its song is; the lines round it stay put.
use crate::{Silk, katakana, knob::ring};
use rune::{El, LineCap, Shape, TextAnchor, TextPath, TextStyle, canvas, el, text};
use std::f32::consts::{FRAC_PI_2, TAU};

const MIRROR: f32 = 0.383;
const DATA: f32 = 0.965;
pub struct Disc<'a> {
    pub title: &'a str,
    pub artist: &'a str,
    pub size: f32,
    /// How far it has gone, in turns.
    pub turn: f32,
}
impl Silk {
    pub fn disc(&self, d: Disc) -> El {
        let (c, u) = (d.size / 2., d.size / 100.);
        let mut s = Shape::new().stroke_path(&ring(c, c - 1.), 1.5, LineCap::Butt, self.edge);
        for f in [DATA, MIRROR, 0.295, 0.275, 0.22] {
            s = s.stroke_path(&ring(c, f * c), 1., LineCap::Butt, self.hair)
        }
        s = s.stroke_path(&ring(c, 0.125 * c), 1.5, LineCap::Butt, self.edge);
        let e = el().size(d.size, d.size).role("img").label(format!("{}, {}", d.title, d.artist)).child(canvas(s).absolute(0., 0.).size(d.size, d.size));
        if d.size < 120. {
            return e;
        }
        let (title, kana) = (d.title.to_uppercase(), katakana(d.artist));
        let turn = if self.still { 0. } else { d.turn.fract() * TAU };
        // written on the circle itself, the name over the hub and the katakana under it
        let round = |words: String, style: TextStyle, r: f32, over: bool| {
            let mid = if over { -FRAC_PI_2 } else { FRAC_PI_2 } + turn;
            let half = if over { FRAC_PI_2 } else { -FRAC_PI_2 };
            text(words).font(style).color(self.ink).text_path(TextPath::arc([c, c], r * u, mid - half, mid + half).anchor(TextAnchor::Middle).start_offset_frac(0.5)).absolute(0., 0.).size(d.size, d.size)
        };
        let name = Silk::mono((78. / title.chars().count().max(1) as f32).min(5.3) * u, 600.);
        let under = Silk::display((100. / (kana.chars().count().max(1) as f32 * 1.15)).min(5.3) * u);
        e.child(round(title, name.tracking(name.size * 0.08), 31.4, true)).child(round(kana, under.tracking(under.size * 0.13), 38.7, false))
    }
}
