// The beat, without a DOM: how hard each one is struck, the tempo of a hand
// that taps, and where the weight of a metronome is for each tempo.
export const LEAST = 30, MOST = 280;
/** 0 is silent, 1 a beat, 2 the first of its group. */
export type Accent = 0 | 1 | 2;
/** How a time signature is counted: "6/8" is strong, two weak, strong, two weak. */
export const accentsOf = (sign: string): Accent[] => { const [n, unit] = sign.split("/").map(Number), three = unit === 8 && n % 3 === 0 && n > 3; return Array.from({ length: n }, (_, i) => (i === 0 || (three && i % 3 === 0) ? 2 : 1)); };

const NAMES: [number, string][] = [[60, "Largo"], [76, "Adagio"], [108, "Andante"], [120, "Moderato"], [156, "Allegro"], [200, "Presto"]];
export const tempoName = (bpm: number) => NAMES.find(([most]) => bpm < most)?.[1] ?? "Prestissimo";

/** The tempo of a hand: the middle of its last steps, so that one slip does not count. A pause starts over. */
export class Taps {
  private at: number[] = [];
  /** At `ms`. It gives the tempo, once there is one. */
  tap(ms: number): number | null {
    if (ms - (this.at.at(-1) ?? ms) > 2100) this.at = [];
    this.at = [...this.at.slice(-7), ms];
    const steps = this.at.slice(1).map((t, i) => t - this.at[i]).sort((a, b) => a - b);
    if (!steps.length) return null;
    const mid = steps.length >> 1, step = steps.length % 2 ? steps[mid] : (steps[mid - 1] + steps[mid]) / 2;
    return Math.min(MOST, Math.max(LEAST, Math.round(60000 / step)));
  }
  get count() { return this.at.length; }
}
/** Where the weight is on its rod, 0 at the top: the higher, the slower. */
export const weightAt = (bpm: number, least = LEAST, most = MOST) => Math.log(Math.min(most, Math.max(least, bpm)) / least) / Math.log(most / least);
export const tempoAt = (share: number, least = LEAST, most = MOST) => Math.round(least * (most / least) ** Math.min(1, Math.max(0, share)));
/** How far the rod is at a beat, -1..1. On the beat it is in the middle, as the real one clicks. */
export const lean = (beat: number) => Math.sin(Math.PI * beat);
