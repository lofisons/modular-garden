// Musical time. Everything stands on whole ticks, 48 to a beat; seconds and
// pixels are worked out where they are needed. Nothing here has a DOM.

export const BEAT = 48;
export const BAR = BEAT * 4;
export type Span = { id: string; start: number; length: number };

/** A time signature, in ticks. */
export type Meter = { bar: number; beat: number };
export const FOUR: Meter = { bar: BAR, beat: BEAT };
/** "6/8" → six beats of an eighth. */
export function meter(sign: string): Meter {
  const [n, unit] = sign.split("/").map(Number), beat = BAR / unit;
  return { bar: n * beat, beat };
}

export const snap = (tick: number, grid: number) => Math.round(tick / grid) * grid;
/** Bar, beat and ticks as a reader counts them: "3.2.24". */
export function place(tick: number, { bar, beat }: Meter = FOUR): string {
  const t = Math.max(0, Math.floor(tick + 1e-6));
  return `${Math.floor(t / bar) + 1}.${Math.floor((t % bar) / beat) + 1}.${String((t % bar) % beat).padStart(2, "0")}`;
}
/** Minutes, seconds and thousandths: "00:04.250". */
export function clock(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  return `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
}
/** A length as a musician says it: "1/8", "1 1/2 compases". */
export function long(ticks: number, { bar }: Meter = FOUR): string {
  const bars = ticks / bar;
  if (bars >= 1) return `${Number(bars.toFixed(2))} ${bars === 1 ? "compás" : "compases"}`;
  const n = BAR / ticks;
  return Number.isInteger(n) ? `1/${n}` : `${ticks} ticks`;
}

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export const pitchName = (p: number) => NAMES[((p % 12) + 12) % 12] + (Math.floor(p / 12) - 1);
export const sharp = (p: number) => [1, 3, 6, 8, 10].includes(((p % 12) + 12) % 12);

// ---- together: several things move or stretch as one

/** How far these may go, so that none leaves: a chord keeps its shape at the edge. */
export function reachOf(spans: readonly Span[], total: number): [number, number] {
  return [-Math.min(...spans.map((s) => s.start)), Math.min(...spans.map((s) => total - s.start - s.length))];
}
/** What one of them allows: its shortest, its longest, and how much there is before its start. */
export type Limits = { least?: number; most?: number; before?: number };
/** How far an edge of all of them may go. */
export function edgeReach(spans: readonly Span[], edge: "start" | "end", total: number, limits: (s: Span) => Limits = () => ({})): [number, number] {
  let lo = -Infinity, hi = Infinity;
  for (const s of spans) {
    const { least = 6, most = Infinity, before = Infinity } = limits(s), short = Math.min(least, s.length);
    if (edge === "end") { lo = Math.max(lo, short - s.length); hi = Math.min(hi, most - s.length, total - s.start - s.length); }
    else { lo = Math.max(lo, -s.start, -before); hi = Math.min(hi, s.length - short); }
  }
  return [lo, Math.max(lo, hi)];
}
/** Past its end a thing still gives a little under the hand. */
export const elastic = (x: number, [lo, hi]: [number, number]) => (x < lo ? lo + (x - lo) * 0.15 : x > hi ? hi + (x - hi) * 0.15 : x);

/** Towards the grid, by `strength` (1 all the way). */
export const quantized = <T extends Span>(all: readonly T[], ids: readonly string[], grid: number, strength = 1): T[] =>
  all.map((s) => (ids.includes(s.id) ? { ...s, start: Math.max(0, Math.round(s.start + (snap(s.start, grid) - s.start) * strength)) } : s));

// ---- clips on a lane

export type Clip = Span & { lane: string; /** Where in its own material it begins. */ offset: number; /** How long it takes to come in, and to go. */ fadeIn?: number; fadeOut?: number };

/** A clip without what is before or after a tick of the song. */
export const from = <T extends Clip>(c: T, tick: number): T => ({ ...c, start: tick, length: c.start + c.length - tick, offset: c.offset + tick - c.start, ...(c.fadeIn && { fadeIn: 0 }) });
export const until = <T extends Clip>(c: T, tick: number): T => ({ ...c, length: tick - c.start, ...(c.fadeOut && { fadeOut: 0 }) });

/** What has just landed covers what was there: it is trimmed, cut in two or gone. */
export function land<T extends Clip>(clips: readonly T[], ids: readonly string[], name: () => string): T[] {
  let rest = [...clips]; // each keeps its turn in the list, so nothing on the page is taken out and put back
  const top = clips.filter((c) => ids.includes(c.id));
  for (const t of top) {
    const end = t.start + t.length;
    rest = rest.flatMap((c) => {
      const last = c.start + c.length;
      if (ids.includes(c.id) || c.lane !== t.lane || last <= t.start || c.start >= end) return [c];
      const left = c.start < t.start ? [until(c, t.start)] : [], right = last > end ? [{ ...from(c, end), ...(left.length && { id: name() }) }] : [];
      return [...left, ...right];
    });
  }
  return rest;
}
/** One clip in two, at a tick inside it. */
export const cut = <T extends Clip>(clips: readonly T[], id: string, tick: number, name: () => string): T[] =>
  clips.flatMap((c) => (c.id === id && tick > c.start && tick < c.start + c.length ? [until(c, tick), { ...from(c, tick), id: name() }] : [c]));

// ---- a sound, drawn

/** The outline of a sound between two samples, `width` points across, its middle at 0 and full scale at ±1: the top from left to right, then the bottom back. */
export function outline(data: ArrayLike<number>, from: number, to: number, width: number, gain: (share: number) => number = () => 1): [number, number][] {
  const up: [number, number][] = [], down: [number, number][] = [], step = (to - from) / width;
  for (let x = 0; x <= width; x++) {
    const a = from + (x - 0.5) * step, i0 = Math.max(0, Math.floor(a)), i1 = Math.min(data.length - 1, Math.max(i0, Math.ceil(a + step) - 1));
    let hi = -1, lo = 1;
    // so many samples to a point that some can be passed by
    const skip = Math.max(1, Math.floor((i1 - i0) / 160));
    for (let i = i0; i <= i1; i += skip) { const v = data[i]; if (v > hi) hi = v; if (v < lo) lo = v; }
    if (hi < lo) hi = lo = 0;
    const g = gain(x / width);
    up.push([x, hi * g]);
    down.push([x, lo * g]);
  }
  return [...up, ...down.reverse()];
}
export const path = (points: readonly [number, number][], half: number) => points.map(([x, v], i) => `${i ? "L" : "M"}${x} ${(half - v * half).toFixed(2)}`).join("") + "z";

/** The nearest place where the sound crosses nothing, no further than `within` samples: a cut there does not click. */
export function quiet(data: ArrayLike<number>, at: number, within: number): number {
  const i = Math.round(at), crosses = (k: number) => k > 0 && k < data.length && data[k - 1] <= 0 !== data[k] <= 0;
  for (let d = 0; d <= within; d++) {
    if (crosses(i - d)) return i - d;
    if (crosses(i + d)) return i + d;
  }
  return Math.min(data.length, Math.max(0, i));
}
