// How loud something is to an ear: ITU-R BS.1770 and EBU R 128. The last 400
// ms, the last 3 s, the whole of it, how much it varies and its true peak.

export type Loud = {
  /** LUFS of the last 400 ms and of the last 3 s. Null until that much has been heard, and in silence. */
  moment: number | null; short: number | null;
  /** LUFS of all of it, without its silences. */
  whole: number | null;
  /** How far apart its soft and its loud parts are, in LU. */
  range: number | null;
  /** The highest it gets between samples, in dBTP. */
  peak: number | null;
  /** The last 400 ms and the last 3 s, each tenth of a second. */
  trace: readonly (readonly [number | null, number | null])[];
};
export type LoudSource = { getSnapshot: () => Loud; subscribe: (listener: () => void) => () => void };

/** Two filters in a row: the head's lift of the highs, and the deaf lows. */
function weighted(rate: number) {
  const stage = (f: number, q: number, b: (k: number) => [number, number, number]) => {
    const k = Math.tan((Math.PI * f) / rate), a0 = 1 + k / q + k * k, [b0, b1, b2] = b(k), a1 = (2 * (k * k - 1)) / a0, a2 = (1 - k / q + k * k) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return (x: number) => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = Math.abs(y) < 1e-20 ? 0 : y; return y; };
  };
  const Q = 0.7071752369554196, high = 10 ** (3.999843853973347 / 20), band = high ** 0.4996667741545416;
  const lift = stage(1681.974450955533, Q, (k) => { const a0 = 1 + k / Q + k * k; return [(high + (band * k) / Q + k * k) / a0, (2 * (k * k - high)) / a0, (high - (band * k) / Q + k * k) / a0]; });
  const deaf = stage(38.13547087602444, 0.5003270373238773, () => [1, -2, 1]);
  return (x: number) => deaf(lift(x));
}

/** Three values between each two samples: twelve taps of a windowed sinc. */
const TAPS = 12, BETWEEN = [1, 2, 3].map((p) => {
  const h = Array.from({ length: TAPS }, (_, i) => { const x = i - TAPS / 2 + p / 4, w = 0.5 + 0.5 * Math.cos((Math.PI * x) / (TAPS / 2)); return x ? (Math.sin(Math.PI * x) / (Math.PI * x)) * w : 1; }), sum = h.reduce((a, b) => a + b);
  return h.map((v) => v / sum);
});
function topped() {
  const past = new Float64Array(TAPS * 2);
  let at = 0, top = 0;
  return (x: number) => {
    at = (at + 1) % TAPS;
    past[at] = past[at + TAPS] = x;
    top = Math.max(top, Math.abs(x));
    // only near its top can there be a higher one between samples
    if (Math.abs(x) > top * 0.5) for (const h of BETWEEN) { let v = 0; for (let i = 0; i < TAPS; i++) v += h[i] * past[at + TAPS - i]; if (Math.abs(v) > top) top = Math.abs(v); }
    return top;
  };
}

const lufs = (power: number) => (power > 0 ? -0.691 + 10 * Math.log10(power) : -Infinity);
const heard = (v: number) => (v > -70 ? v : null);
const LOW = -70, STEP = 0.1, BINS = 800;
/** Blocks by how loud they are, so that hours take no more room than a minute. */
class Tally {
  private count = new Float64Array(BINS);
  private power = new Float64Array(BINS);
  add(p: number) { const l = lufs(p); if (l <= LOW) return; const i = Math.min(BINS - 1, Math.floor((l - LOW) / STEP)); this.count[i]++; this.power[i] += p; }
  /** The mean power of what is over a bin, and how many there are. */
  private over(from: number) { let n = 0, p = 0; for (let i = Math.max(0, from); i < BINS; i++) { n += this.count[i]; p += this.power[i]; } return { n, p: n ? p / n : 0 }; }
  private gate(under: number) { return Math.floor((lufs(this.over(0).p) - under - LOW) / STEP); }
  get whole() { const { n, p } = this.over(this.gate(10)); return n ? lufs(p) : null; }
  get range() {
    const from = Math.max(0, this.gate(20)), { n } = this.over(from);
    if (n < 2) return null;
    const at = (share: number) => { let k = 0; for (let i = from; i < BINS; i++) { k += this.count[i]; if (k > share * (n - 1)) return LOW + (i + 0.5) * STEP; } return 0; };
    return at(0.95) - at(0.1);
  }
}

const NOTHING: Loud = { moment: null, short: null, whole: null, range: null, peak: null, trace: [] };
/** Give it the sound as it goes; ten times a second it says how loud it is. */
export class Loudness implements LoudSource {
  private now = NOTHING;
  private ears = new Set<() => void>();
  private rate: number;
  private each: number;
  private left!: { weigh: (x: number) => number; top: (x: number) => number }[];
  private sum = 0;
  private n = 0;
  private tenths: number[] = [];
  private blocks!: Tally;
  private shorts!: Tally;
  private trace: [number | null, number | null][] = [];
  private high = 0;
  constructor(rate: number) { this.rate = rate; this.each = Math.round(rate / 10); this.reset(); }
  getSnapshot = () => this.now;
  subscribe = (f: () => void) => { this.ears.add(f); return () => void this.ears.delete(f); };
  /** Forgets all it has heard. */
  reset() {
    this.left = [0, 1].map(() => ({ weigh: weighted(this.rate), top: topped() }));
    this.sum = this.n = this.high = 0; this.tenths = []; this.trace = []; this.blocks = new Tally(); this.shorts = new Tally(); this.now = NOTHING;
    for (const f of this.ears) f();
  }
  /** Both sides. One alone sounds in the two. */
  push(l: ArrayLike<number>, r: ArrayLike<number> = l) {
    const [a, b] = this.left;
    let told = false;
    for (let i = 0; i < l.length; i++) {
      const x = a.weigh(l[i]), y = b.weigh(r[i]);
      this.sum += x * x + y * y;
      this.high = Math.max(a.top(l[i]), b.top(r[i]));
      if (++this.n < this.each) continue;
      this.tenths.push(this.sum / this.n);
      if (this.tenths.length > 30) this.tenths.shift();
      this.sum = this.n = 0;
      this.tenth();
      told = true;
    }
    if (told) for (const f of this.ears) f();
  }
  private tenth() {
    const t = this.tenths, mean = (n: number) => t.slice(-n).reduce((s, x) => s + x, 0) / n, moment = t.length >= 4 ? mean(4) : null, short = t.length >= 30 ? mean(30) : null;
    if (moment != null) this.blocks.add(moment);
    if (short != null) this.shorts.add(short);
    const s = short == null ? null : heard(lufs(short)), m = moment == null ? null : heard(lufs(moment));
    this.trace.push([m, s]);
    this.now = { moment: m, short: s, whole: this.blocks.whole, range: this.shorts.range, peak: this.high > 1e-5 ? 20 * Math.log10(this.high) : null, trace: this.trace };
  }
}
/** A whole recording at once. */
export function loudnessOf(rate: number, l: ArrayLike<number>, r: ArrayLike<number> = l): Loud { const m = new Loudness(rate); m.push(l, r); return m.getSnapshot(); }

