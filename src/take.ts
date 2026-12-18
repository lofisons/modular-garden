import type { Take, Change, Chord } from "./roots";

export const MAX_BARS = 32;
export const MAX_EVENTS = 1024;
export const sameChord = (a: Chord, b: Chord) =>
  a.root === b.root && a.bass === b.bass && a.notes.join() === b.notes.join();

// An overdub replaces only the part that was played over. Keep both ends of a long note.
export function overlay(events: Change[], next: Change) {
  const left = next.at,
    right = left + next.len;
  const output: Change[] = [];
  for (const e of events) {
    const end = e.at + e.len;
    if (end <= left || e.at >= right) output.push(e);
    else {
      if (e.at < left) output.push({ ...e, len: left - e.at });
      if (end > right) output.push({ ...e, at: right, len: end - right });
    }
  }
  output.push(next);
  return output.sort((a, b) => a.at - b.at);
}

export function snapTake(input: Take, grid: number) {
  if (!grid) return input;
  const quant = (n: number) => Math.round(n / grid) * grid;
  const events: Change[] = [];
  for (const e of input.events) {
    const at = Math.min(16 * input.bars - grid, quant(e.at));
    const len = Math.max(grid, quant(e.at + e.len) - at);
    const previous = events.at(-1);
    if (previous && previous.at === at) events.pop();
    else if (previous) previous.len = Math.min(previous.len, at - previous.at);
    events.push({ ...e, at, len });
  }
  return { ...input, events };
}

// Advance from AudioContext time, never a paint or UI timer. One harmony at a time.
export class Recorder {
  private open?: { at: number; chord: Chord };
  private started?: number;
  private events: Change[] = [];
  constructor(
    readonly bpm: number,
    readonly layer?: Take,
    readonly phase = 0,
    readonly clockAt?: number,
  ) {}
  get limit() {
    return (this.layer?.bars ?? MAX_BARS) * 16;
  }
  get ready() {
    return this.started === undefined;
  }
  position(now: number) {
    return this.started === undefined
      ? 0
      : Math.max(0, ((now - this.started) * this.bpm) / 15);
  }
  full(now: number) {
    return this.position(now) >= this.limit || this.events.length >= MAX_EVENTS;
  }
  play(now: number, chord?: Chord) {
    if (this.started === undefined) {
      if (!chord?.notes.length) return;
      this.started = now;
    }
    const at = Math.min(this.position(now), this.limit);
    if (this.open) {
      const len = at - this.open.at;
      if (len >= 0.012) this.events.push({ ...this.open, len });
    }
    this.open =
      chord?.notes.length && !this.full(now) ? { at, chord } : undefined;
  }
  finish(now: number, grid = 0): Take | undefined {
    this.play(now);
    if (!this.events.length) return;
    // A small grace period on Stop avoids a whole empty bar from a late click.
    const bars =
      this.layer?.bars ??
      Math.max(
        1,
        Math.ceil((Math.min(this.position(now), this.limit) - 0.3) / 16),
      );
    const size = bars * 16;
    const raw: Change[] = [];
    for (const e of this.events) {
      const at = this.layer
        ? (e.at +
            this.phase +
            (this.clockAt === undefined
              ? 0
              : ((this.started! - this.clockAt) * this.bpm) / 15)) %
          size
        : e.at;
      if (at >= size) continue;
      const len = Math.min(e.len, size - at);
      raw.push({ ...e, at, len });
      if (this.layer && len < e.len)
        raw.push({ ...e, at: 0, len: e.len - len });
    }
    const take = snapTake(
      { bars, events: raw.sort((a, b) => a.at - b.at) },
      grid,
    );
    if (!this.layer) return take;
    return { bars, events: take.events.reduce(overlay, this.layer.events) };
  }
}
