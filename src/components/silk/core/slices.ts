// A sound in pieces: where its hits are, or as many even ones as are wanted.
// Cuts are the samples where each piece begins; it lasts until the next.
import { quiet } from "./time.ts";

/** `count` pieces of the same length. */
export const even = (length: number, count: number): number[] => Array.from({ length: count }, (_, i) => Math.round((i * length) / count));

/** How much each stretch of about 5 ms brings that the one before did not have. */
function rises(data: ArrayLike<number>, rate: number) {
  const hop = Math.max(1, Math.round(rate * 0.005)), n = Math.floor(data.length / hop), out = new Float32Array(n), loud = new Float32Array(n);
  let was = 0, slow = -60;
  for (let k = 0; k < n; k++) {
    let e = 0;
    // the highs count for more: a hit begins with them
    for (let i = k * hop; i < (k + 1) * hop; i++) { const v = data[i], d = v - was; was = v; e += v * v * 0.2 + d * d; }
    const db = 10 * Math.log10(e / hop + 1e-7);
    loud[k] = db;
    out[k] = Math.max(0, db - slow);
    slow += (db - slow) * (db > slow ? 0.5 : 0.12);
  }
  return { hop, out, loud, top: loud.reduce((a, b) => Math.max(a, b), -Infinity) };
}
/** Where its hits begin. `sense`, 0..1: at 1 the faintest too. At most `most`, the strongest. */
export function hits(data: ArrayLike<number>, rate: number, sense = 0.5, most = 16): number[] {
  const { hop, out, loud, top: loudest } = rises(data, rate), least = 24 - 20 * sense, faint = loudest - 14 - 40 * sense, gap = Math.round(0.055 / 0.005), found: { at: number; by: number }[] = [];
  for (let k = 0; k < out.length; k++) {
    if (out[k] < least || Math.max(loud[k], loud[k + 1] ?? -99) < faint) continue;
    let top = true;
    for (let j = Math.max(0, k - gap); j <= Math.min(out.length - 1, k + 3); j++) if (out[j] > out[k] || (j < k && out[j] === out[k])) { top = false; break; }
    if (top) found.push({ at: quiet(data, Math.max(0, k * hop), Math.round(rate * 0.004)), by: loud[k] });
  }
  return found.sort((a, b) => b.by - a.by).slice(0, most).map((f) => f.at).sort((a, b) => a - b).filter((c, i, all) => !i || c - all[i - 1] > rate * 0.03);
}

/** From where to where each piece goes. */
export const pieces = (cuts: readonly number[], length: number): [number, number][] => cuts.map((c, i) => [c, cuts[i + 1] ?? length]);
/** Which piece a sample is in; -1 before the first. */
export function pieceAt(cuts: readonly number[], sample: number): number {
  let i = -1;
  while (i + 1 < cuts.length && cuts[i + 1] <= sample) i++;
  return i;
}
/** One cut somewhere else, never nearer than `least` to another. */
export const slid = (cuts: readonly number[], i: number, to: number, length: number, least: number): number[] =>
  cuts.map((c, k) => (k === i ? Math.max(i ? cuts[i - 1] + least : 0, Math.min((cuts[i + 1] ?? length) - least, Math.round(to))) : c));
/** One more. The same list when there is no room for it there. */
export function split(cuts: readonly number[], at: number, length: number, least: number): readonly number[] {
  const s = Math.round(at);
  if (s < 0 || s > length - least || cuts.some((c) => Math.abs(c - s) < least)) return cuts;
  return [...cuts, s].sort((a, b) => a - b);
}
