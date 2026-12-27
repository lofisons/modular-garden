//! The Discman: a view that is the machine itself, in line; what moves in it is
//! where the song is. And its parts, for a bar: the song's line, a round key,
//! the screen with the signal.
use crate::{Disc, FEEL, Silk, follow, knob::{arc, at, ring}};
use rune::{Cursor, Drag, El, Key as K, KeyEvent, LineCap, Path, Phase, Shape, Tx, canvas, col, el, row, text};
use std::rc::Rc;

/// 4:05, and 1:02:09 when it is that long.
pub fn clock(seconds: f32) -> String {
    let s = seconds.max(0.) as u32;
    let (h, m) = (s / 3600, s / 60 % 60);
    if h > 0 { format!("{h}:{m:02}:{:02}", s % 60) } else { format!("{m}:{:02}", s % 60) }
}
#[derive(Copy, Clone, Debug, PartialEq)]
pub enum Play {
    Toggle,
    Stop,
    Previous,
    Next,
    Seek(f32),
    Volume(f32),
    Shuffle,
    Repeat,
    Like,
    /// The lock on its edge.
    Hold,
    Screen(usize),
}
/// The machine and what is in it. Nothing here is kept.
pub struct Playing<'a> {
    pub song: &'a str,
    pub artist: &'a str,
    pub album: &'a str,
    pub number: usize,
    pub now: f32,
    pub seconds: f32,
    pub playing: bool,
    /// How far its disc has gone round, in turns: it does not jump when the song does.
    pub turn: f32,
    pub loud: f32,
    pub volume: f32,
    pub shuffle: bool,
    pub repeat: bool,
    pub liked: bool,
    pub hold: bool,
    /// What its screen says a moment: HOLD, VOL 60.
    pub says: &'a str,
    pub screens: &'a [&'a str],
    pub screen: usize,
}
impl Silk {
    /// A whole view that is one machine: its lid, its screen, its keys, and a
    /// wheel and a lock on its edge. `show` draws what its screen shows.
    pub fn discman<S: 'static>(&self, size: [f32; 2], p: &Playing, show: impl FnOnce(f32, f32) -> El, act: impl Fn(&mut S, Play, &mut Tx) + 'static) -> El {
        let k = *self;
        let act: Rc<dyn Fn(&mut S, Play, &mut Tx)> = Rc::new(act);
        // locked, only its lock and its wheel do something
        let free: Rc<dyn Fn(&mut S, Play, &mut Tx)> = if p.hold { let a = act.clone(); Rc::new(move |s, _, tx| a(s, Play::Volume(f32::NAN), tx)) } else { act.clone() };
        let (w, h) = (size[0] - 10., size[1] - 10.);
        let inner = w - 34. - 58. - 44.;
        let lid = (inner * 0.53).min(h - 60.);
        let front = w - 58. - 34. - 44. - inner * 0.53;
        let left = 34. + (inner * 0.53 - lid) / 2.;
        let body = Shape::new();
        let mut e = el().size(size[0], size[1]);
        // hinges, then the body over them
        for x in [-104., 32.] {
            let x = left + lid / 2. + x;
            e = e.child(el().absolute(x, 1.).size(72., 12.).border(2., k.edge).radius(3.))
        }
        e = e.child(el().absolute(0., 10.).size(w, h).radius(92f32.min(h / 4.)).fill(k.ground).border(2., k.edge).shape(body)).child(el().absolute(7., 17.).size(w - 14., h - 14.).radius(83f32.min(h / 4. - 9.)).border(1., k.hair));
        let play = free.clone();
        e = e.child(self.lid(lid, p, free.clone()).absolute(left, 10. + (h - lid) / 2.));
        let screen = h - 68. - 27. - 20. - 39. - 20. - 64. - 20.;
        let said = if p.says.is_empty() { "" } else { p.says };
        let digits = |t: String| text(t).font(Self::pixel(30.)).color(k.ink);
        let px = (front - 48.) / (p.song.chars().count().max(1) as f32 * 0.86);
        let top = 126. + if screen < 230. { -14. } else { 0. };
        let lcd = el()
            .size(front, screen)
            .border(2., k.edge)
            .radius(14.)
            .clip_rounded(14.)
            .child(row().absolute(22., 16.).w(front - 44.).justify_between().items_center().child(digits(format!("{:02}", p.number))).child(text(said.to_owned()).font(Self::pixel(30.)).color(k.tone)).child(digits(clock(p.now))))
            .child(self.shadowed(text(p.song.to_uppercase()).font(Self::display(px.clamp(16., 32.))).color(k.ink).truncate(), px.clamp(16., 32.), if p.playing { p.loud } else { 0. }).absolute(22., 56.).w(front - 40.))
            .child(text(format!("{}, {}", p.artist, p.album)).font(Self::read(16., 400.)).color(k.soft).truncate().absolute(22., 98.).w(front - 44.))
            .child(el().absolute(0., top + 8.).size(front, 1.).fill(k.hair))
            .child(show(front, screen - top - 9.).absolute(0., top + 9.));
        let round = |icon: &str, label: &str, big: bool, on: Option<bool>, what: Play| {
            let act = play.clone();
            self.round(&format!("machine-{icon}"), icon, label, match (big, front < 400.) {
                (true, false) => 64.,
                (true, true) => 56.,
                (false, false) => 44.,
                _ => 38.,
            }, on, move |s: &mut S, tx| act(s, what, tx))
        };
        let gap = if front < 470. { 6. } else { 14. };
        let keys = row()
            .w(front)
            .items_center()
            .justify_between()
            .child(row().gap(gap).items_center().child(round("start", crate::said("Anterior"), false, None, Play::Previous)).child(round(if p.playing { "pause" } else { "play" }, if p.playing { crate::said("Pausar") } else { crate::said("Tocar") }, true, None, Play::Toggle)).child(round("skip", crate::said("Siguiente"), false, None, Play::Next)).child(round("stop", crate::said("Parar"), false, None, Play::Stop)))
            .child(row().gap(gap).items_center().child(round("shuffle", crate::said("Mezclar"), false, Some(p.shuffle), Play::Shuffle)).child(round("loop", crate::said("Repetir"), false, Some(p.repeat), Play::Repeat)).child(round("heart", crate::said("Me gusta"), false, Some(p.liked), Play::Like)));
        let show_it = play.clone();
        let faded = if p.hold { 0.45 } else { 1. };
        let print = row().w(front).h(27.).items_center().justify_between().child(text("RK·02").font(Self::mono(15., 600.).tracking(0.9)).color(k.ink)).child(text("ラグナロク").font(Self::display(25.)).color(rune::Color::srgb(0).alpha(0.)).text_stroke(1.2, k.soft));
        e = e.child(
            col()
                .absolute(w - 58. - front, 10. + 34.)
                .w(front)
                .gap(20.)
                .child(print)
                .child(lcd)
                .child(self.segment("machine-screen", crate::said("Pantalla"), p.screens, p.screen, front / p.screens.len().max(1) as f32, move |s: &mut S, i, tx| show_it(s, Play::Screen(i), tx)).opacity(faded))
                .child(keys.opacity(faded)),
        );
        // on its edge
        let (edge, middle) = (w - 13., 10. + h / 2.);
        let vol = act.clone();
        let volume = p.volume;
        let ridges = follow(el().absolute(2., 2.).size(16., 128.).clip_y(), volume * -130., (!k.still).then_some(FEEL.travel), move |roll, mut s| {
            let mut y = roll.rem_euclid(7.);
            while y < 128. {
                s = s.rect([0., y, 16., 1.], k.soft);
                y += 7.
            }
            s
        });
        let (keyed, wheeled) = (act.clone(), act.clone());
        e = e.child(
            el().key("machine-volume")
                .absolute(edge, middle - 66.)
                .size(20., 132.)
                .radius(4.)
                .fill(k.ground)
                .border(2., k.edge)
                .hover_border(k.awake)
                .child(ridges)
                .role("slider")
                .label(format!("{}, {:.0}", crate::said("Volumen"), volume * 100.))
                .help(crate::said("Volumen"))
                .focusable(true)
                .focus_ring(2., 3., k.ink)
                .cursor(Cursor::ResizeNs)
                .on_key(move |s: &mut S, ev: &KeyEvent, tx: &mut Tx| {
                    let by = match ev.key {
                        K::Up | K::Right => 0.05,
                        K::Down | K::Left => -0.05,
                        _ => return false,
                    };
                    keyed(s, Play::Volume((volume + by).clamp(0., 1.)), tx);
                    true
                })
                .on_wheel(move |s: &mut S, ev, tx| {
                    wheeled(s, Play::Volume((volume + ev.dy.signum() * if ev.precise { 0.01 } else { 0.04 }).clamp(0., 1.)), tx);
                    true
                })
                .on_drag(move |s: &mut S, d: &mut Drag, tx: &mut Tx| {
                    if matches!(d.phase, Phase::Down) {
                        d.data = volume
                    }
                    let off = d.cancelled() || d.escaped();
                    vol(s, Play::Volume(if off { d.data } else { (d.data - d.dy / 130.).clamp(0., 1.) }), tx)
                }),
        );
        let lock = act;
        e.child(
            el().key("machine-hold")
                .absolute(edge, middle + 92.)
                .size(20., 60.)
                .radius(4.)
                .fill(k.ground)
                .border(2., k.edge)
                .hover_border(k.awake)
                .role("switch")
                .checked(p.hold)
                .label(crate::said("Hold: bloquear las teclas"))
                .help("Hold")
                .focusable(true)
                .focus_ring(2., 3., k.ink)
                .press_on_return()
                .on_press(move |s: &mut S, tx: &mut Tx| lock(s, Play::Hold, tx))
                .child(el().absolute(4., if p.hold { 4. } else { 32. }).size(12., 24.).radius(1.).fill(if p.hold { k.tone } else { k.ink }).motion(if k.still { rune::Spring::NONE } else { FEEL.press })),
        )
        .child(text("HOLD").font(Self::mono(9., 600.).tracking(0.7)).color(k.soft).text_path(rune::TextPath::new(Path::new().move_to([edge - 14., middle + 106.]).line_to([edge - 14., middle + 160.]))).absolute(0., 0.).size(size[0], size[1]))
    }
    /// The lid: the disc in its well, and round it where the song is. Its rim is
    /// taken by a hand to go somewhere else; the disc, pressed, plays or waits.
    fn lid<S: 'static>(&self, d: f32, p: &Playing, act: Rc<dyn Fn(&mut S, Play, &mut Tx)>) -> El {
        let k = *self;
        let (c, u) = (d / 2., d / 408.);
        let (r, well) = (200. * u, 172. * u);
        let mut s = Shape::new().stroke_path(&ring(c, r), 1.8, LineCap::Butt, k.edge);
        for q in [r - 7. * u, well + 6. * u] {
            s = s.stroke_path(&ring(c, q), 1., LineCap::Butt, k.soft.alpha(0.55))
        }
        for i in 0..48 {
            let (a, b) = if i % 12 == 0 { (180., 191.) } else { (185., 190.) };
            let turn = i as f32 * 7.5;
            s = s.line(at(c, turn, a * u), at(c, turn, b * u), 1., LineCap::Butt, k.soft.alpha(0.55))
        }
        let (now, seconds) = (p.now, p.seconds.max(0.01));
        let share = (now / seconds).clamp(0., 1.);
        if share > 0.0005 {
            s = s.stroke_path(&arc(c, r - 3.5 * u, 0., share * 360.), 3.6, LineCap::Butt, k.tone)
        }
        s = s.line(at(c, share * 360., r - 18. * u), at(c, share * 360., r), 5., LineCap::Butt, k.ink);
        let spindle = {
            let u = well * 0.19 / 34.;
            let mut s = Shape::new().stroke_path(&ring(c, 9. * u), 1.5, LineCap::Butt, k.edge);
            for i in 0..3 {
                let [x, y] = at(c, i as f32 * 120., 12.5 * u);
                s = s.stroke_path(&Path::arc([x, y], 1.8 * u, 0., std::f32::consts::TAU).close(), 1.5, LineCap::Butt, k.edge)
            }
            s
        };
        let keyed = act.clone();
        el().size(d, d)
            .child(canvas(s).absolute(0., 0.).size(d, d))
            .child(self.disc(Disc { title: p.album, artist: p.artist, size: well * 2., turn: p.turn }).absolute(c - well, c - well))
            .child(canvas(spindle).absolute(0., 0.).size(d, d))
            .key("machine-lid")
            .role("slider")
            .label(format!("{}, {} / {}", crate::said("Lugar en la canción"), clock(now), clock(seconds)))
            .focusable(true)
            .focus_ring(2., 5., k.ink)
            .focus_ring_radius(d / 2. + 5.)
            .cursor(Cursor::Pointer)
            .on_key(move |s: &mut S, ev: &KeyEvent, tx: &mut Tx| {
                let Some(by) = steps(ev) else { return false };
                keyed(s, Play::Seek((now + by).clamp(0., seconds)), tx);
                true
            })
            .on_drag(move |s: &mut S, d: &mut Drag, tx: &mut Tx| {
                let turn = |x: f32, y: f32| ((y - c).atan2(x - c).to_degrees() + 90.).rem_euclid(360.) / 360.;
                let from = (d.start_x - c).hypot(d.start_y - c);
                if from < well {
                    if matches!(d.phase, Phase::Up) && !d.cancelled() && d.dx.hypot(d.dy) < 5. {
                        act(s, Play::Toggle, tx)
                    }
                    return;
                }
                if from > r + 4. {
                    return;
                }
                if matches!(d.phase, Phase::Down) {
                    d.data = now
                }
                if d.cancelled() || d.escaped() {
                    return act(s, Play::Seek(d.data), tx);
                }
                // it does not go from the end to the beginning by going on
                let mut to = turn(d.x, d.y);
                if !matches!(d.phase, Phase::Down) && (to - share).abs() > 0.5 {
                    to = if share > 0.5 { 1. } else { 0. }
                }
                act(s, Play::Seek(to * seconds), tx)
            })
    }
    /// A round key seen from above: it goes in towards its middle.
    pub fn round<S: 'static>(&self, key: &str, icon: &str, label: &str, size: f32, on: Option<bool>, act: impl Fn(&mut S, &mut Tx) + 'static) -> El {
        let inn = on == Some(true);
        let inner = size * 0.055;
        let sunk = el().absolute(inner, inner).size(size - inner * 2., size - inner * 2.).radius(size / 2.).border(1., if inn { self.soft } else { rune::Color::srgb(0).alpha(0.) }).group_border(self.awake);
        let e = el()
            .key(key.to_owned())
            .size(size, size)
            .radius(size / 2.)
            .border(1.5, self.edge)
            .hover_border(self.awake)
            .press_group()
            .center()
            .child(if inn { sunk } else { el().absolute(0., 0.) })
            .child(el().group_press().press_scale(0.82).press_motion(self.go(FEEL.press), self.go(FEEL.release)).child(self.glyph(icon, (size * 0.46).round(), if inn { self.tone } else { self.ink })))
            .role("button")
            .label(label.to_owned())
            .help(label)
            .focusable(true)
            .focus_ring(2., 3., self.ink)
            .press_on_return()
            .on_press(move |s: &mut S, tx: &mut Tx| act(s, tx));
        match on {
            Some(on) => e.a11y_selected(on),
            None => e,
        }
    }
    /// The song's line with its two times: it is where it is, with no spring.
    pub fn song_line<S: 'static>(&self, key: &str, width: f32, now: f32, seconds: f32, act: impl Fn(&mut S, f32, &mut Tx) + 'static) -> El {
        self.time_line(key, crate::said("Lugar en la canción"), width, now, seconds, &[], act)
    }
    /// The same, with what it is called and the seconds where something begins.
    #[allow(clippy::too_many_arguments)]
    pub fn time_line<S: 'static>(&self, key: &str, label: &str, width: f32, now: f32, seconds: f32, marks: &[f32], act: impl Fn(&mut S, f32, &mut Tx) + 'static) -> El {
        let k = *self;
        let rail = width - 116.;
        let x = rail * (now / seconds.max(0.01)).clamp(0., 1.);
        let act = Rc::new(act);
        let keyed = act.clone();
        let time = |t| text(clock(t)).font(Self::mono(12., 500.)).color(k.soft);
        let line = el()
            .key(key.to_owned())
            .size(rail, 32.)
            .hover_group()
            .shape(marks.iter().filter(|m| **m > 0.).fold(Shape::new().rect([0., 15., rail, 2.], k.edge.alpha(0.6)), |s, m| s.rect([rail * m / seconds.max(0.01) - 1., 10., 2., 12.], k.edge)).rect([0., 15., x, 2.], k.ink))
            .child(el().absolute(x - 2., 8.).size(4., 16.).fill(k.ink).group_fill(k.tone))
            .role("slider")
            .label(format!("{label}, {} / {}", clock(now), clock(seconds)))
            .focusable(true)
            .focus_ring(2., 2., k.ink)
            .cursor(Cursor::Pointer)
            .on_key(move |s: &mut S, ev: &KeyEvent, tx: &mut Tx| {
                let Some(by) = steps(ev) else { return false };
                keyed(s, (now + by).clamp(0., seconds), tx);
                true
            })
            .on_drag(move |s: &mut S, d: &mut Drag, tx: &mut Tx| {
                if matches!(d.phase, Phase::Down) {
                    d.data = now
                }
                act(s, if d.cancelled() || d.escaped() { d.data } else { (d.x / rail).clamp(0., 1.) * seconds }, tx)
            });
        row().items_center().gap(12.).child(row().w(46.).justify_end().child(time(now))).child(line).child(time(seconds))
    }
    /// The screen with the signal, still where it crosses the middle, and what
    /// it was a moment ago in the second ink.
    pub fn scope(&self, w: f32, h: f32, signal: &[f32]) -> El {
        let mut s = Shape::new();
        let mut y = (h / 2.) % 22.;
        while y < h {
            let mut x = (w / 2.) % 22.;
            while x < w {
                s = s.rect([x, y, 1.5, 1.5], self.hair);
                x += 22.
            }
            y += 22.
        }
        let n = (w / 2.) as usize;
        // the last crossing upwards that leaves a whole screen after it, and one before it
        let cross = |to: usize| (1..to.min(signal.len())).rev().find(|i| signal[i - 1] < 0. && signal[*i] >= 0.);
        let last = cross(signal.len().saturating_sub(n)).unwrap_or(0);
        let before = cross(last.saturating_sub(n / 3)).unwrap_or(0);
        for (from, color, wide, drop) in [(before, self.tone.alpha(0.8), 1.3, 4.), (last, self.ink, 2., 0.)] {
            let mut p = Path::new();
            for i in 0..=n {
                let v = signal.get(from + i).copied().unwrap_or(0.);
                let to = [i as f32 / n as f32 * w, h / 2. + drop - v.clamp(-1., 1.) * h * 0.42];
                p = if i == 0 { p.move_to(to) } else { p.line_to(to) }
            }
            s = s.stroke_path(&p, wide, LineCap::Round, color)
        }
        canvas(s).size(w, h).role("img").label("Onda")
    }
}
fn steps(ev: &KeyEvent) -> Option<f32> {
    let by: f32 = match ev.key {
        K::Right | K::Up => 5.,
        K::Left | K::Down => -5.,
        K::PageUp => 30.,
        K::PageDown => -30.,
        _ => return None,
    };
    Some(if ev.mods.shift { by.signum() } else { by })
}
