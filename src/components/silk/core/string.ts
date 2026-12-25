// A string that was plucked: it swings where it is, wide at first, and comes to
// rest by itself. `at` is how far its middle is from its place, -1..1.
export class Pluck {
  private wide = 0;
  private t = 0;
  /** How fast it is seen to swing and how soon it dies: a thick string is slower and lasts longer. */
  readonly speed: number;
  readonly last: number;
  constructor(thick = 0.5) { this.speed = 74 - thick * 26; this.last = 0.32 + thick * 0.3; }
  get at() { return this.wide * Math.cos(this.t * this.speed); }
  get resting() { return this.wide < 0.02; }
  strike(force: number) { this.wide = Math.min(1, Math.max(this.wide * 0.4, 0.3 + 0.7 * force)); this.t = 0; }
  settle() { this.wide = 0; }
  step(dt: number) { this.t += dt; this.wide *= Math.exp(-dt / this.last); if (this.resting) this.wide = 0; }
}
/** The string from `a` to `b` along x, swinging `d` px at its widest: it moves only past `from`, the finger that stops it. */
export const swung = (a: number, b: number, y: number, d: number, from = a) => (Math.abs(d) < 0.05 ? `M${a} ${y}H${b}` : `M${a} ${y}H${from.toFixed(1)}Q${((from + b) / 2).toFixed(1)} ${(y + d * 2).toFixed(2)} ${b} ${y}`);
