// A cable: points with weight, held at both ends by the length between them.
// It is drawing only. Which jacks it joins is the host's, at once.
const N = 15, H = 1 / 120, G = 2600, KEEP = 0.982;

export type End = "a" | "b";
export class Rope {
  readonly x = new Float64Array(N);
  readonly y = new Float64Array(N);
  private px = new Float64Array(N);
  private py = new Float64Array(N);
  private free = { a: false, b: false };
  private left = 0;
  private still = 0;
  private age = 0;
  /** `slack` px of cable more than the way between its ends. It starts taut, and drops. */
  slack: number;
  /** Px it goes straight on from each end before it bends: right from a and left from b, or the other way when it is under 0. */
  reach: number;
  constructor(ax: number, ay: number, bx: number, by: number, slack = 26, reach = 0) {
    this.slack = slack;
    this.reach = reach;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      this.x[i] = this.px[i] = ax + (bx - ax) * t;
      this.y[i] = this.py[i] = ay + (by - ay) * t;
    }
  }
  /** Moves an end: a plug that is carried, or a jack that is somewhere else now. */
  hold(end: End, x: number, y: number) {
    const i = end === "a" ? 0 : N - 1;
    this.free[end] = false;
    if (this.x[i] === x && this.y[i] === y) return;
    this.x[i] = this.px[i] = x;
    this.y[i] = this.py[i] = y;
    this.stir();
  }
  /** Lets an end go: it falls. With both free it never rests, and whoever draws it says when it is gone. */
  drop(end: End) {
    void this.length; // it keeps the cable it had
    this.free[end] = true;
    this.stir();
  }
  stir() {
    this.still = 0;
    this.age = 0;
  }
  get length() {
    const d = this.free.a || this.free.b ? this.last : Math.hypot(this.x[N - 1] - this.x[0], this.y[N - 1] - this.y[0]);
    this.last = d;
    return d + this.slack * Math.min(1, 0.35 + d / 300);
  }
  private last = 0;
  get resting() {
    return this.still > 12 || this.age > 6;
  }
  step(dt: number) {
    this.left = Math.min(0.06, this.left + dt);
    while (this.left >= H && !this.resting) {
      this.left -= H;
      this.tick();
    }
  }
  settle() {
    this.stir();
    while (!this.resting) this.tick();
  }
  private held(i: number) {
    const { free, reach } = this;
    return (!free.a && (i === 0 || (reach !== 0 && i === 1))) || (!free.b && (i === N - 1 || (reach !== 0 && i === N - 2)));
  }
  private tick() {
    const { x, y, px, py, free } = this, seg = this.length / (N - 1);
    let most = 0;
    if (this.reach) for (const [end, i, k, by] of [["a", 0, 1, this.reach], ["b", N - 1, N - 2, -this.reach]] as const) if (!free[end]) { x[k] = px[k] = x[i] + by; y[k] = py[k] = y[i]; }
    this.age += H;
    for (let i = 0; i < N; i++) {
      if (this.held(i)) continue;
      const vx = (x[i] - px[i]) * KEEP, vy = (y[i] - py[i]) * KEEP;
      px[i] = x[i]; py[i] = y[i];
      x[i] += vx; y[i] += vy + G * H * H;
    }
    for (let k = 0; k < 24; k++) {
      for (let i = 0; i < N - 1; i++) {
        const dx = x[i + 1] - x[i], dy = y[i + 1] - y[i], d = Math.hypot(dx, dy) || 1e-6;
        const a = this.held(i) ? 0 : 1, b = this.held(i + 1) ? 0 : 1;
        if (!(a + b)) continue;
        const off = (d - seg) / d / (a + b);
        x[i] += dx * off * a; y[i] += dy * off * a;
        x[i + 1] -= dx * off * b; y[i + 1] -= dy * off * b;
      }
    }
    for (let i = 0; i < N; i++) most = Math.max(most, Math.abs(x[i] - px[i]), Math.abs(y[i] - py[i]));
    this.still = most < 0.035 ? this.still + 1 : 0;
  }
  /** A line through its points with no corners. */
  get path() {
    const { x, y } = this, f = (n: number) => n.toFixed(1);
    let d = `M${f(x[0])} ${f(y[0])}`;
    for (let i = 1; i < N - 2; i++) d += `Q${f(x[i])} ${f(y[i])} ${f((x[i] + x[i + 1]) / 2)} ${f((y[i] + y[i + 1]) / 2)}`;
    return d + `Q${f(x[N - 2])} ${f(y[N - 2])} ${f(x[N - 1])} ${f(y[N - 1])}`;
  }
}

// ---- which cables there may be
export type Cable = { from: string; to: string };
export type Jack = { id: string; side: "out" | "in"; kind?: string };
export const joins = (a: Jack, b: Jack) => a.side !== b.side && (a.kind == null || b.kind == null || a.kind === b.kind);
/** One cable more. An input takes one: what was in it comes out. An output feeds as many as it likes. */
export const plug = (all: readonly Cable[], c: Cable): Cable[] => [...all.filter((o) => o.to !== c.to), c];
export const unplug = (all: readonly Cable[], c: Cable): Cable[] => all.filter((o) => o.from !== c.from || o.to !== c.to);
