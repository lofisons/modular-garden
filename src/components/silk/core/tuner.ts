// What a tuner hears, without a DOM: the pitch in a stretch of sound (YIN, as
// Chordination has it) and how far it is from the string it is nearest to.
export const midiOf = (hz: number, a4 = 440) => 69 + 12 * Math.log2(hz / a4);
export const hzOf = (midi: number, a4 = 440) => a4 * 2 ** ((midi - 69) / 12);

/** The pitch in it, in Hz; null when it is silence or noise. `low` is as deep as it looks. */
export function heardPitch(s: Float32Array, rate: number, low = 28, high = 1400): number | null {
  let rms = 0;
  for (const v of s) rms += v * v;
  if (Math.sqrt(rms / s.length) < 0.006) return null;
  const most = Math.min(Math.floor(rate / low), Math.floor(s.length / 2)), least = Math.max(2, Math.floor(rate / high)), span = s.length - most, d = new Float32Array(most + 1);
  d[0] = 1;
  let run = 0;
  for (let t = 1; t <= most; t++) {
    let sum = 0;
    for (let i = 0; i < span; i++) { const x = s[i] - s[i + t]; sum += x * x; }
    run += sum;
    d[t] = run ? (sum * t) / run : 1;
  }
  for (let t = least; t <= most; t++) {
    if (d[t] >= 0.12) continue;
    while (t < most && d[t + 1] < d[t]) t++;
    const a = d[t - 1], b = d[t], c = d[t + 1] ?? b, k = a + c - 2 * b;
    return rate / (k ? t + (a - c) / (2 * k) : t);
  }
  return null;
}

export type Tuned = { /** Which string. */ string: number; /** How far from it, in cents: under 0 it is flat. */ cents: number; exact: boolean };
/** This near is in tune. */
export const EXACT = 3;
export function against(hz: number, strings: readonly number[], { a4 = 440, locked = null }: { a4?: number; locked?: number | null } = {}): Tuned {
  const m = midiOf(hz, a4);
  let string = locked ?? 0;
  if (locked == null) strings.forEach((s, i) => { if (Math.abs(s - m) < Math.abs(strings[string] - m)) string = i; });
  const cents = (m - strings[string]) * 100;
  return { string, cents, exact: Math.abs(cents) <= EXACT };
}
