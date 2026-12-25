// It remembers what was just played, without anybody asking it to record. The
// clock is the host's, in ticks; what it gives back begins on a bar.
export type Kept = { pitch: number; start: number; length: number; force: number };

export class Memory {
  /** All of it, in order; the ones still held have no end yet. */
  readonly notes: (Kept & { held?: boolean })[] = [];
  private readonly heard = new Set<() => void>();
  readonly bar: number;
  readonly most: number;
  /** `most`: how many bars it remembers. */
  constructor(bar: number, most = 32) { this.bar = bar; this.most = most; }
  subscribe(f: () => void) { this.heard.add(f); return () => void this.heard.delete(f); }
  private say() { for (const f of this.heard) f(); }
  on(pitch: number, force: number, at: number) {
    this.off(pitch, at, true);
    this.notes.push({ pitch, force, start: at, length: 0, held: true });
    const old = at - this.most * this.bar;
    while (this.notes.length && this.notes[0].start + this.notes[0].length < old && !this.notes[0].held) this.notes.shift();
    this.say();
  }
  off(pitch: number, at: number, quiet = false) {
    const n = this.notes.findLast((n) => n.held && n.pitch === pitch);
    if (!n) return;
    n.length = Math.max(1, at - n.start);
    delete n.held;
    if (!quiet) this.say();
  }
  clear() { this.notes.length = 0; this.say(); }
  /** The bar line that closes what was played. */
  end(now: number) {
    const last = this.notes.reduce((m, n) => Math.max(m, n.held ? now : n.start + Math.min(n.length, this.bar / 8)), 0);
    return Math.ceil(last / this.bar - 1e-6) * this.bar;
  }
  /** How many bars there are to keep, from the first note. */
  bars(now: number) { return this.notes.length ? Math.max(1, (this.end(now) - Math.floor(this.notes[0].start / this.bar) * this.bar) / this.bar) : 0; }
  /** The last bars, from their own beginning. What was already sounding there begins with them. */
  last(bars: number, now: number): Kept[] {
    const to = this.end(now), from = to - bars * this.bar;
    return this.notes.flatMap((n) => {
      const a = Math.max(n.start, from), b = Math.min(n.held ? now : n.start + n.length, to);
      return b > a && (n.start >= from || b - from > this.bar / 8) ? [{ pitch: n.pitch, force: n.force, start: a - from, length: b - a }] : [];
    });
  }
}
/** Each beginning on its grid, and as long as it was. The last ones never fall past the end. */
export const snapped = (notes: readonly Kept[], grid: number, total: number): Kept[] =>
  notes.map((n) => { const start = Math.min(total - grid, Math.round(n.start / grid) * grid); return { ...n, start, length: Math.min(Math.max(grid / 2, n.length), total - start) }; });
