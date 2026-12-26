//! The physics, with the web's own numbers (`core/body.ts`): how a part goes
//! down and comes back, and how the second ink finds its place again.
use crate::Silk;
use rune::{Anim, El, Shape, Spring};

pub struct Feel {
    /// Down under a finger: about 65 ms and no ringing.
    pub press: Spring,
    /// Back up, a hair past.
    pub release: Spring,
    /// To a value nobody is dragging.
    pub travel: Spring,
    /// The second ink, finding its place again.
    pub register: Spring,
}
pub const FEEL: Feel = Feel {
    press: Spring::from_omega_zeta(62., 1.),
    release: Spring::from_omega_zeta(30., 0.62),
    travel: Spring::from_omega_zeta(30., 0.72),
    register: Spring::from_omega_zeta(17., 0.78),
};
impl Silk {
    /// A spring, or in place at once for whoever asked for no movement.
    pub fn go(&self, spring: Spring) -> Anim {
        if self.still { Anim::INSTANT } else { spring.into() }
    }
}
/// Draws `at` as it arrives. With no spring it is there at once. The host's
/// value never waits for this: it is only where the ink is on the way.
pub fn follow(e: El, at: f32, spring: Option<Spring>, draw: impl Fn(f32, Shape) -> Shape + 'static) -> El {
    let e = e.shape_between_morph([], at, spring.unwrap_or(FEEL.travel), |a, b, t| a + (b - a) * t, move |_, pose, s| {
        draw(pose.copied().unwrap_or(at), s)
    });
    match spring {
        Some(spring) => e.reflow_motion(spring),
        None => e.instant_changes(),
    }
}
/// A place that goes to where it is told, for a host that has to know where it
/// is on the way: a wheel, a page of words. The host carries it in its `poll`.
#[derive(Copy, Clone, Debug)]
pub struct Way {
    pub at: f32,
    to: f32,
    v: f32,
    feel: (f32, f32),
}
impl Way {
    pub fn new(at: f32) -> Self {
        Self { at, to: at, v: 0., feel: (30., 0.72) }
    }
    /// `feel`: how quick, and how much it rings.
    pub fn to(&mut self, to: f32, feel: (f32, f32)) {
        self.to = to;
        self.feel = feel;
    }
    /// A hand has it: it is there.
    pub fn hold(&mut self, at: f32) {
        *self = Self { at, to: at, v: 0., ..*self };
    }
    pub fn resting(&self) -> bool {
        self.at == self.to && self.v == 0.
    }
    /// Goes on `dt` seconds. Gives whether it has moved.
    pub fn step(&mut self, dt: f32, still: bool) -> bool {
        if self.resting() {
            return false;
        }
        if still {
            self.hold(self.to);
            return true;
        }
        let (w, z) = self.feel;
        let dt = dt.clamp(0., 0.05);
        let n = (dt * 480.).ceil().max(1.);
        for _ in 0..n as u32 {
            self.v += (w * w * (self.to - self.at) - 2. * z * w * self.v) * dt / n;
            self.at += self.v * dt / n;
        }
        if (self.to - self.at).abs() < 0.0008 && self.v.abs() < 0.01 {
            self.hold(self.to)
        }
        true
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_way_arrives_and_rests() {
        let mut way = Way::new(0.);
        way.to(12., (30., 0.72));
        let steps = (0..240).take_while(|_| way.step(1. / 60., false)).count();
        assert!(way.at == 12. && steps > 5 && steps < 60, "{steps}");
        way.to(3., (17., 0.78));
        assert!(way.step(0.016, true) && way.at == 3.)
    }
}
