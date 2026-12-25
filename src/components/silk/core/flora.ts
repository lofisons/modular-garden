// Two figures that sound draws, from Modular Garden and Lowkey. The flower opens
// with how loud it is; the rosette is the chord itself, each interval drawn by two
// pendulums, so a plain one has few petals and a tense one many. Both come out
// as points in -1..1, x and y one after the other.

export function flower(out: Float32Array, petals: number, energy: number, phase: number) {
  const n = out.length / 2 - 1;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2, r = 0.62 + 0.09 * energy + (0.2 + 0.05 * energy) * Math.cos(petals * t + phase), a = t + 0.39 * Math.sin(petals * t - phase * 0.7) + phase * 0.32;
    out[i * 2] = r * Math.cos(a); out[i * 2 + 1] = r * Math.sin(a);
  }
  return out;
}

const JUST: [number, number][] = [[1, 1], [15, 16], [8, 9], [5, 6], [4, 5], [3, 4], [5, 7], [2, 3], [5, 8], [3, 5], [4, 7], [8, 15]];
/** The plain proportion of an interval, in semitones: a fifth is 2 to 3. */
export const ratio = (semis: number): [number, number] => { const [a, b] = JUST[((semis % 12) + 12) % 12], up = Math.max(0, Math.floor(semis / 12)); return semis && semis % 12 === 0 ? [1, 2 ** up] : [a, b]; };
/** How many figures there are at most, one inside another: each interval over the root has its own. */
export const RINGS = 4;
/** Each interval is two pendulums going round against each other: 2 to 3 closes in five petals, 8 to 15 in twenty-three. `out` holds `RINGS` lines, one after the other. */
export function rosette(out: Float32Array, shape: readonly number[], energy: number, phase: number) {
  const n = out.length / 2 / RINGS, all = shape.length > 1 ? shape.slice(1, RINGS + 1) : [12], size = [1, 0.7, 0.46, 0.28];
  for (let k = 0; k < RINGS; k++) {
    const on = k < all.length, [p, q] = on ? ratio(all[k]) : [1, 1], swing = 0.24 + 0.14 * energy, r = on ? size[k] : 0, turn = phase * (k % 2 ? -0.22 : 0.22);
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * Math.PI * 2, a = p * t + turn, b = -q * t + turn - phase * 0.3 * (k % 2 ? -1 : 1), j = (k * n + i) * 2;
      out[j] = r * ((1 - swing) * Math.cos(a) + swing * Math.cos(b)); out[j + 1] = r * ((1 - swing) * Math.sin(a) + swing * Math.sin(b));
    }
  }
  return out;
}
