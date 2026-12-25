// A whole disc as one groove, without a DOM: every second of every song has a
// place on it. `u` counts turns from the hub outwards; a song starts some whole
// turns after the last one ended, so that going from one to the next is not a
// jump for whoever turns it.
import { RADII } from "./disc.ts";

/** Turns left bare between two songs: its name goes there. */
export const GAP = 3;
export type Cut = { from: number; to: number; seconds: number };
export type Spot = { index: number; seconds: number };

export class Groove {
  readonly cuts: Cut[];
  readonly turns: number;
  /** Seconds a turn holds. */
  readonly turn: number;
  constructor(songs: readonly { seconds: number }[], turn: number) {
    this.turn = turn;
    // the first name needs its place too
    let at = GAP;
    this.cuts = songs.map(({ seconds }) => { const from = at, to = from + seconds / turn; at = to + GAP; return { from, to, seconds }; });
    this.turns = Math.max(1, (this.cuts.at(-1)?.to ?? 1) + 0.4);
  }
  at(index: number, seconds: number) { const c = this.cuts[index]; return c ? c.from + Math.max(0, Math.min(c.seconds, seconds)) / this.turn : 0; }
  /** What is written there; in a gap, the nearest end of a song. */
  spot(u: number): Spot | null {
    let best: Spot | null = null, far = Infinity;
    this.cuts.forEach((c, index) => { const d = u < c.from ? c.from - u : u > c.to ? u - c.to : 0; if (d < far) { far = d; best = { index, seconds: Math.max(0, Math.min(c.seconds, (u - c.from) * this.turn)) }; } });
    return best;
  }
  /** Whether a song is written at that turn. */
  has(u: number) { return this.cuts.some((c) => u >= c.from && u <= c.to); }
  /** Over the disc's radius. */
  radius(u: number) { return RADII.mirror + this.pitch * u; }
  get pitch() { return (RADII.data - RADII.mirror) / this.turns; }
  /** The turn at a point: `r` over the radius, `angle` as the screen turns, from where the groove begins. It is wound against the clock, so that a disc that turns with it plays forward. */
  nearest(r: number, angle: number) { const f = part(-angle / (2 * Math.PI)); return Math.round((r - RADII.mirror) / this.pitch - f) + f; }
}
export const part = (v: number) => v - Math.floor(v);

/** A song as it is cut: how loud and which way, `rate` times a second. */
export type Engraving = { rate: number; peak: Uint8Array; wave: Int8Array };
export function engrave(left: Float32Array, right: Float32Array, from: number, rate = 340): Engraving {
  const n = Math.floor((left.length / from) * rate), step = from / rate, peak = new Uint8Array(n), wave = new Int8Array(n);
  let top = 0.0001;
  const p = new Float32Array(n), w = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let m = 0, sum = 0; const a = Math.floor(i * step), b = Math.min(left.length, Math.floor((i + 1) * step));
    for (let k = a; k < b; k++) { const v = (left[k] + right[k]) / 2; m = Math.max(m, Math.abs(v)); sum += v; }
    p[i] = m; w[i] = sum / Math.max(1, b - a); top = Math.max(top, m);
  }
  // its loudness goes up at once and falls slowly, as a cutter's does
  let held = 0;
  for (let i = 0; i < n; i++) { held = Math.max(p[i] / top, held * 0.965); peak[i] = Math.round(held ** 0.8 * 255); wave[i] = Math.round(Math.max(-1, Math.min(1, w[i] / top)) * 127); }
  return { rate, peak, wave };
}

/** The disc as a picture, a row a turn: which way, and how loud. 0 is bare; a song not heard yet is a thin line. */
export function plate(g: Groove, songs: readonly (Engraving | null | undefined)[], wide = 4096) {
  const rows = Math.ceil(g.turns) + 1, out = new Uint8Array(wide * rows * 2);
  for (let i = 0; i < out.length; i += 2) out[i] = 128;
  g.cuts.forEach((c, i) => {
    const e = songs[i], a = Math.ceil(c.from * wide), b = Math.floor(c.to * wide);
    for (let x = a; x < b; x++) {
      if (!e) { out[x * 2 + 1] = 30; continue; }
      // a long turn has many of its samples in one place: the loudest is the one seen
      const k = Math.min(e.peak.length - 1, Math.floor((x / wide - c.from) * g.turn * e.rate)), to = Math.min(e.peak.length, k + Math.max(1, Math.floor((g.turn * e.rate) / wide)));
      let top = 30, way = 0; for (let j = k; j < to; j++) { top = Math.max(top, e.peak[j]); if (Math.abs(e.wave[j]) > Math.abs(way)) way = e.wave[j]; }
      out[x * 2] = 128 + way; out[x * 2 + 1] = top;
    }
  });
  return { wide, rows, data: out };
}

/** A push that goes to its place by its own weight. */
export type Push = { x: number; v: number; to: number };
export const push = (x = 0): Push => ({ x, v: 0, to: x });
export function carry(p: Push, dt: number, omega: number, zeta: number) {
  for (let left = dt; left > 1e-6; left -= 1 / 240) { const h = Math.min(left, 1 / 240); p.v += (omega * omega * (p.to - p.x) - 2 * zeta * omega * p.v) * h; p.x += p.v * h; }
  if (Math.abs(p.x - p.to) < 1e-4 && Math.abs(p.v) < 1e-3) { p.x = p.to; p.v = 0; }
}
