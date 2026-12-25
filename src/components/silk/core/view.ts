// The part of a time that is in sight. It lives outside React: every part that
// looks through the same one moves with it, and none is rendered again.
import { sleep, wake } from "./clock.ts";
import { Spring } from "./spring.ts";

export type Sight = { from: number; span: number };

export class View {
  private now: Sight;
  private heard = new Set<() => void>();
  private moving: Parameters<typeof wake>[0] | null = null;
  total: number;
  least: number;
  /** `total` long, never closer than `least`. */
  constructor(total: number, least: number, sight: Partial<Sight> = {}) {
    this.total = total;
    this.least = Math.min(least, total);
    this.now = this.fit(sight.from ?? 0, sight.span ?? total);
  }
  getSnapshot = () => this.now;
  subscribe = (f: () => void) => { this.heard.add(f); return () => void this.heard.delete(f); };
  private fit(from: number, span: number): Sight {
    const s = Math.min(this.total, Math.max(this.least, span));
    return { from: Math.min(this.total - s, Math.max(0, from)), span: s };
  }
  private put(from: number, span: number) {
    const s = this.fit(from, span);
    if (s.from === this.now.from && s.span === this.now.span) return;
    this.now = s;
    for (const f of this.heard) f();
  }
  /** Stops where it is. */
  hold() { if (this.moving) sleep(this.moving); this.moving = null; }
  /** There at once, as a hand asks. */
  set(from: number, span = this.now.span) { this.hold(); this.put(from, span); }
  /** Closer (under 1) or further, keeping what is at `share` of the view in its place. */
  zoom(by: number, share = 0.5, glide = false) {
    const { from, span } = this.now, s = Math.min(this.total, Math.max(this.least, span * by));
    this[glide ? "go" : "set"](from + share * (span - s), s);
  }
  /** Travels there. */
  go(from: number, span = this.now.span) {
    this.hold();
    const to = this.fit(from, span), p = new Spring(0, { omega: 26, zeta: 1 }), was = this.now;
    p.set(1000);
    // the two together, or what one looks at would wander on the way
    const draw = () => { const k = p.value / 1000; p.resting ? this.put(to.from, to.span) : this.put(was.from + (to.from - was.from) * k, was.span + (to.span - was.span) * k); };
    wake((this.moving = { step: (dt) => p.step(dt), settle: () => p.snap(1000), get resting() { return p.resting; } }), draw);
  }
  /** Let go at `speed` a second: it glides and comes to rest. */
  fling(speed: number) {
    this.hold();
    let v = speed, at = this.now.from;
    const slow = this.now.span * 0.02;
    wake((this.moving = { step: (dt) => { at += v * dt; v *= Math.exp(-4.2 * dt); if (at <= 0 || at >= this.total - this.now.span) v = 0; }, settle: () => { v = 0; }, get resting() { return Math.abs(v) < slow; } }), () => this.put(at, this.now.span));
  }
  /** Goes on with what has just left by itself, from `was` to `at`: never with what the hand has left behind. */
  follow(at: number, was: number) {
    const { from, span } = this.now, seen = (t: number) => t >= from && t < from + span;
    if (seen(was) && !seen(at)) this.go(at - span * 0.04);
  }
}
