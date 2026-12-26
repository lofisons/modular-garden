//! The fader, its marks and the level beside it. A level is the signal as it
//! is: it has no spring, ever.
use crate::{FEEL, Range, Silk, follow, hand::{self, Gesture, Travel}};
use rune::{El, LineCap, Shape, Tx, col, el, row, text};

const PAD: f32 = 23.;
impl Silk {
    /// A fader `length` tall. `marks` are values and what each says; `level`,
    /// from 0 to 1 and with its peak, is drawn beside it.
    pub fn fader<S: 'static>(&self, key: &str, label: &str, length: f32, r: Range, marks: &[(f32, &str)], level: Option<(f32, f32)>, act: impl Fn(&mut S, Gesture, &mut Tx) + 'static) -> El {
        let k = *self;
        let held = hand::held(key);
        let way = length - 2. * PAD;
        let mut scale = Shape::new();
        let mut words = Vec::new();
        for (v, word) in marks {
            let (y, zero) = (PAD + way * (1. - r.share(*v)), Some(*v) == r.anchor);
            scale = scale.line([38., y], [if zero { 45. } else { 43. }, y], 1., LineCap::Butt, if zero { k.ink } else { k.edge });
            words.push(text((*word).to_owned()).font(Self::mono(10., 500.)).color(if zero { k.ink } else { k.soft }).absolute(48., y - 6.5));
        }
        let rail = el().size(66., length).press_group().hover_group().shape(scale).children(words).child(self.runner(length, r.share(r.value), held));
        let rail = hand::on(rail, key, label, &r, Travel::Up(PAD), act).focus_ring(2., 3., self.ink);
        let pair = row().gap(6.).child(rail).children(level.map(|(now, peak)| self.level(length, now, peak)));
        col().items_center().gap(4.).child(self.legend(label)).child(pair).child(self.figure(&r.text()))
    }
    /// The rail alone, 36 wide, its cap at `share`: for a host with gestures
    /// of its own, which makes it a press group.
    pub fn runner(&self, length: f32, share: f32, held: bool) -> El {
        let k = *self;
        let way = length - 2. * PAD;
        let line = if held { k.awake } else { k.edge };
        let slow = (!k.still).then_some(FEEL.register);
        let quick = (!k.still && !held).then_some(FEEL.travel);
        let slot = Shape::new().rect([15., PAD, 6., way], k.edge).rect([16., PAD + 1., 4., way - 2.], k.well);
        let run = follow(el().absolute(0., 0.).size(36., length), share, slow, move |p, s| s.rect([17., PAD + way * (1. - p), 2., way * p], k.tone));
        let ghost = follow(el().absolute(0., 0.).size(36., length), share, slow, move |p, s| s.rect([0., PAD + way * (1. - p) - 2., 36., 4.], k.tone));
        // foot and cap go together; pressed, the cap goes down to its foot
        let block = move |p: f32, s: Shape, fill, up: f32| {
            let y = way * (1. - p) - up;
            s.rect([0., y, 36., 46.], line).rect([2., y + 2., 32., 42.], fill)
        };
        let foot = follow(el().absolute(0., 0.).size(36., length), share, quick, move |p, s| block(p, s, k.side, 0.));
        let cap = follow(self.sinks(el().absolute(0., 0.).size(36., length), 4.), share, quick, move |p, s| {
            let mut s = block(p, s, k.cap, 5.);
            let y = way * (1. - p) - 5.;
            for from in [6., 31.] {
                for i in 0..3 {
                    s = s.rect([2., y + from + i as f32 * 4., 32., 1.], k.edge)
                }
            }
            s.rect([2., y + 21., 32., 4.], k.ink)
        });
        el().size(36., length).shape(slot).child(run).child(ghost).child(foot).child(cap)
    }
    /// What sounds, from 0 to 1, and how far it went. Over 1 it is in danger.
    pub fn level(&self, length: f32, now: f32, peak: f32) -> El {
        let inner = length - 2.;
        let mut s = Shape::new();
        for i in 0..(inner * now.clamp(0., 1.) / 4.).round() as usize {
            s = s.rect([1., 1. + inner - (i as f32 + 1.) * 4. + 1., 8., 3.], self.live)
        }
        if peak > 0. {
            s = s.rect([1., 1. + (inner - 2.) * (1. - peak.min(1.)), 8., 2.], if peak >= 1. { self.stop } else { self.ink })
        }
        el().size(10., length).fill(self.well).border(1., self.edge).shape(s)
    }
}
