// What a meter says, without a DOM. A digital one is the signal as it is; a
// needle has a weight, and that weight is the standard, not an adornment.
import { Spring } from "./spring.ts";

/** What a signal is now: peaks in dBFS by channel, and if known their RMS and how alike the two sides are. */
export type Reading = { levels: readonly number[]; rms?: readonly number[]; phase?: number };
export type ReadingSource = { getSnapshot: () => Reading; subscribe: (listener: () => void) => () => void };

const db = (x: number) => (x > 1e-6 ? 20 * Math.log10(x) : -120);

/** Reads two sides of a signal. `phase`: 1 alike, 0 unrelated, −1 opposed; 0 in silence. */
export function read(l: ArrayLike<number>, r: ArrayLike<number>): Required<Reading> {
  let pl = 0, pr = 0, ll = 0, rr = 0, lr = 0;
  for (let i = 0; i < l.length; i++) {
    const a = l[i], b = r[i];
    pl = Math.max(pl, Math.abs(a));
    pr = Math.max(pr, Math.abs(b));
    ll += a * a;
    rr += b * b;
    lr += a * b;
  }
  const n = l.length || 1;
  return { levels: [db(pl), db(pr)], rms: [db(Math.sqrt(ll / n)), db(Math.sqrt(rr / n))], phase: ll * rr > 1e-16 ? lr / Math.sqrt(ll * rr) : 0 };
}

// ---- the needle

export const VU_MARKS = [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3];
/** Where a VU sits on the dial, 0..1: even in volts, which crowds the low ones together. */
export const vuShare = (vu: number) => 10 ** ((vu - 3) / 20);
/** VU from an RMS in dBFS, where a sine that peaks at `zero` dBFS reads 0 VU. */
export const toVu = (rms: number, zero = -18) => rms + 3.0103 - zero;

/** A VU needle: 99 % of the way in 300 ms, and past it by 1 to 1.5 %. */
export class Needle {
  private s = new Spring(0, { omega: 13.4, zeta: 0.81 });
  /** To a share of the dial. It has a stop past its end. */
  to(share: number) { this.s.set(Math.min(1.08, Math.max(0, share)) * 1000); }
  get at() { return Math.min(1.08, Math.max(0, this.s.value / 1000)); }
  get resting() { return this.s.resting; }
  settle() { this.s.snap(this.s.target); }
  step(dt: number) { this.s.step(dt); }
}

// ---- the mark that stays

/** The highest of the last moment: it waits `hold` seconds, then falls `fall` dB a second. */
export class Hold {
  private since = 0;
  private last = 0;
  private hold: number;
  private fall: number;
  at = -120;
  constructor(hold = 1.2, fall = 24) {
    this.hold = hold;
    this.fall = fall;
  }
  /** `now` in seconds. */
  see(level: number, now: number) {
    const dt = Math.max(0, now - this.last);
    this.last = now;
    if (level >= this.at) { this.at = level; this.since = now; }
    else if (now - this.since > this.hold) this.at = Math.max(level, this.at - this.fall * dt);
    return this.at;
  }
}

/** Where row `i` stands while the one at `from` is held over `to`: the others make room. */
export const room = (i: number, from: number, to: number) => (i === from ? to : i > from && i <= to ? i - 1 : i < from && i >= to ? i + 1 : i);

/** A list with one thing taken to another place. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}
