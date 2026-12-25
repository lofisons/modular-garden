// What the sound's parts draw, as numbers. Each curve is the one that is
// heard: the same formulas as the filters, the compressor and the envelope.

// ---- the equaliser (the Web Audio filters, after Bristow-Johnson)
export type BandKind = "lowcut" | "lowshelf" | "bell" | "highshelf" | "highcut";
export type Band = { kind: BandKind; hz: number; db: number; q: number; on: boolean };
export const NODE: Record<BandKind, string> = { lowcut: "highpass", lowshelf: "lowshelf", bell: "peaking", highshelf: "highshelf", highcut: "lowpass" };
export const cuts = (k: BandKind) => k === "lowcut" || k === "highcut";

/** What a band does to a frequency, in dB. */
export function bandDb({ kind, hz, db, q, on }: Band, at: number, rate = 48000): number {
  if (!on) return 0;
  const w = (2 * Math.PI * Math.min(hz, rate * 0.499)) / rate, cos = Math.cos(w), sin = Math.sin(w), A = 10 ** (db / 40);
  let b: number[], a: number[];
  if (cuts(kind)) {
    const s = sin / Math.SQRT2, n = kind === "lowcut" ? (1 + cos) / 2 : (1 - cos) / 2; // Q of a Butterworth
    b = [n, kind === "lowcut" ? -(1 + cos) : 1 - cos, n]; a = [1 + s, -2 * cos, 1 - s];
  } else if (kind === "bell") {
    const s = sin / (2 * q);
    b = [1 + s * A, -2 * cos, 1 - s * A]; a = [1 + s / A, -2 * cos, 1 - s / A];
  } else {
    const s = Math.SQRT1_2 * sin * 2 * Math.sqrt(A), m = kind === "lowshelf" ? 1 : -1, p = A + 1, n = A - 1;
    b = [A * (p - m * n * cos + s), m * 2 * A * (n - m * p * cos), A * (p - m * n * cos - s)];
    a = [p + m * n * cos + s, -m * 2 * (n + m * p * cos), p + m * n * cos - s];
  }
  const v = (2 * Math.PI * at) / rate, size = (c: number[]) => (c[0] + c[1] * Math.cos(v) + c[2] * Math.cos(2 * v)) ** 2 + (c[1] * Math.sin(v) + c[2] * Math.sin(2 * v)) ** 2;
  return 10 * Math.log10(Math.max(1e-12, size(b)) / size(a));
}
export const bandsDb = (bands: readonly Band[], at: number, rate?: number) => bands.reduce((sum, b) => sum + bandDb(b, at, rate), 0);
export const hertz = (hz: number) => (hz >= 9950 ? `${(hz / 1000).toFixed(1).replace(".0", "")} kHz` : hz >= 1000 ? `${(hz / 1000).toFixed(2).replace(/0$/, "").replace(".0", "")} kHz` : `${Math.round(hz)} Hz`).replace(".", ",");

// ---- the compressor
export type Squeeze = { threshold: number; ratio: number };
export const squeezed = (db: number, { threshold: t, ratio }: Squeeze) => (db <= t ? db : t + (db - t) / ratio);
/** Web Audio's compressor turns itself up; this is by how much, in dB, to take it back. */
export const makeup = ({ threshold, ratio }: Squeeze) => -(threshold - threshold / ratio) * 0.6;

// ---- the envelope
/** A stage's share of its travel as seconds: fine at the short end. */
export const stageTime = (share: number, most = 4) => 0.002 + share ** 3 * most;
export const seconds = (s: number) => (s < 0.1 ? `${Math.max(1, Math.round(s * 1000))} ms` : `${s.toFixed(2).replace(".", ",")} s`);

// ---- FM: who bends whom. A source only reaches the ones before it, so nothing goes round.
/** `links[to][from]`; the last row is what is heard. */
export type Links = readonly (readonly number[])[];
export const reaches = (to: number, from: number, n: number) => to === n || from > to;
/** How far from what is heard each operator is: 0 is heard itself, null reaches nothing. */
export function depths(links: Links): (number | null)[] {
  const n = links.length - 1, out: (number | null)[] = [];
  for (let from = 0; from < n; from++) {
    let far: number | null = links[n][from] ? 0 : null;
    for (let to = 0; to < from; to++) if (links[to][from] && out[to] != null) far = Math.max(far ?? 0, out[to]! + 1);
    out.push(far);
  }
  return out;
}

// ---- wavetables
/** The table between two of its frames. */
export function between(frames: readonly (readonly number[])[], at: number): number[] {
  const i = Math.min(frames.length - 1, Math.max(0, at)), a = Math.floor(i), k = i - a;
  return k ? frames[a].map((v, x) => v + (frames[a + 1][x] - v) * k) : [...frames[a]];
}
/** A cycle's partials, for the oscillator: cosines and sines from 0 up. */
export function partials(cycle: readonly number[], many = 48): { real: Float32Array<ArrayBuffer>; imag: Float32Array<ArrayBuffer> } {
  const n = cycle.length, m = Math.min(many, n / 2 - 1), real = new Float32Array(m + 1), imag = new Float32Array(m + 1);
  for (let h = 1; h <= m; h++) for (let i = 0; i < n; i++) { const p = (2 * Math.PI * h * i) / n; real[h] += (2 / n) * cycle[i] * Math.cos(p); imag[h] += (2 / n) * cycle[i] * Math.sin(p); }
  return { real, imag };
}
/** The table seen from the side, the first frame in front: where a frame's line starts, and its width and height. */
export function shelf(at: number, count: number, w: number, h: number) {
  const d = count > 1 ? at / (count - 1) : 0;
  return { x: 14 + d * w * 0.14, y: h * 0.76 - d * h * 0.46, width: (w - 44) * 0.86 * (1 - d * 0.14), tall: h * 0.2 * (1 - d * 0.14) };
}
export const line = (cycle: readonly number[], p: { x: number; y: number; width: number; tall: number }) => cycle.map((v, i) => `${i ? "L" : "M"}${(p.x + (i / (cycle.length - 1)) * p.width).toFixed(1)} ${(p.y - v * p.tall).toFixed(1)}`).join("");
/** Where on its height a frame rests, 0 to 1 from the foot: what a hand on the shelf holds. */
export const shelfAt = (y: number, count: number) => Math.min(count - 1, Math.max(0, ((y - 0.24) / 0.46) * (count - 1)));
