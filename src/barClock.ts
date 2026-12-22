// The scheduler can plan the next bar before it is audible. Keep the actual
// sixteenth-note boundaries, including tempo changes, until the player asks
// for the last N whole bars. Unfinished bars never shift a cut by half a beat.
export type BarCut = {
  bars: number;
  from: number;
  to: number;
  edges: number[];
};
const epsilon = 1e-6;
export class BarClock {
  private bars: number[][] = [];
  private open: number[] = [];
  pulse(index: number, at: number, duration: number) {
    const slot = index % 16;
    if (!slot) this.open = [at];
    // A scene can interrupt a bar, or a suspended tab can miss a tick.
    // Never splice together two portions of a bar across a gap.
    if (
      this.open.length !== slot + 1 ||
      Math.abs(this.open[slot] - at) > epsilon
    ) {
      this.open = [];
      return;
    }
    this.open.push(at + duration);
    if (slot === 15) {
      this.bars.push(this.open);
      if (this.bars.length > 34) this.bars.shift();
      this.open = [];
    }
  }
  cut(count: number, now: number, oldest: number): BarCut | undefined {
    const back: number[][] = [];
    for (
      let i = this.bars.length - 1;
      i >= 0 && back.length < Math.min(32, count);
      i--
    ) {
      const bar = this.bars[i];
      if (bar[16] > now + epsilon) continue;
      if (bar[0] < oldest - epsilon) break;
      const next = back.at(-1);
      if (next && Math.abs(next[0] - bar[16]) > epsilon) break;
      back.push(bar);
    }
    if (!back.length) return;
    const to = back[0][16];
    const edges = back.reverse().flatMap((b) => b.slice(0, 16));
    edges.push(to);
    return { bars: back.length, from: edges[0], to, edges };
  }
}

// In editable copies keep the musical position and swing of each note,
// even when the original was played across several tempos.
export function toStep(cut: BarCut, time: number) {
  const { edges, from, to } = cut;
  if (time <= from) return 0;
  if (time >= to) return edges.length - 1;
  let lo = 0,
    hi = edges.length - 1;
  while (hi > lo + 1) {
    const mid = (lo + hi) >>> 1;
    if (edges[mid] <= time) lo = mid;
    else hi = mid;
  }
  const step = lo + (time - edges[lo]) / (edges[hi] - edges[lo]);
  const whole = Math.round(step);
  return Math.abs(step - whole) < epsilon ? whole : step;
}
