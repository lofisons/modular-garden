import type { Patch } from "./music";
import type { Voice } from "./score";
import { drumTime } from "./percussion";

export const releaseTime = (p: Patch, id: number) =>
  0.05 + (id === 4 ? 0.96 : p.env.release) ** 2 * 2.3;
export const maxPolyphony = 256;

// Count the release tails as well as the held notes. The scheduler is allowed
// to look ahead, so calls can request a swung note before an earlier note.
// The same clock is used to preflight offline renders before allocating nodes.
export class VoiceBudget {
  private ends: number[] = [];
  begin(at: number) {
    let live = 0;
    for (const end of this.ends) if (end > at) this.ends[live++] = end;
    this.ends.length = live;
  }
  reserve(p: Patch, e: Voice, at: number) {
    if (!e.v) return true;
    if (this.ends.length >= maxPolyphony) return false;
    const seconds = 15 / p.bpm;
    const duration =
      e.id === 3
        ? drumTime(e.n, e.tune, e.decay, p.kit?.rows[e.n]?.clip)
        : Math.max(0.003, e.len * seconds) + 1.5 * releaseTime(p, e.id);
    this.ends.push(at + e.at * seconds + duration);
    return true;
  }
}
