// What moves by itself along the time: points, and the way from each to the
// next. Values are shares, 0..1; who draws or hears them gives them a unit.

/** `at` in ticks. `bend`, -1..1, is how the way to the next one curves: over 0 it hurries first, under 0 it waits. */
export type AutoPoint = { id: string; at: number; value: number; bend?: number };

const power = (bend: number) => 2 ** (-3 * bend);
/** How far the way has gone at a share of its time. */
export const curved = (t: number, bend = 0) => (bend ? t ** power(bend) : t);
/** The bend that takes the middle of a way through a share of it. */
export const bendFor = (middle: number) => Math.min(1, Math.max(-1, -Math.log2(Math.log2(1 / Math.min(0.999, Math.max(0.001, middle)))) / 3));

/** What it is worth at a tick. Before the first point and after the last it stays; without points it is `base`. Two points on one tick are a jump. */
export function valueAt(points: readonly AutoPoint[], tick: number, base = 0): number {
  if (!points.length) return base;
  if (tick < points[0].at) return points[0].value;
  let lo = 0, hi = points.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (points[m].at <= tick) lo = m; else hi = m - 1; }
  const a = points[lo], b = points[lo + 1];
  return b ? a.value + (b.value - a.value) * curved((tick - a.at) / (b.at - a.at), a.bend) : a.value;
}

const share = (v: number) => Math.min(1, Math.max(0, v));
/** One more, in its place. */
export const added = (points: readonly AutoPoint[], p: AutoPoint): AutoPoint[] => {
  const i = points.findIndex((x) => x.at > p.at);
  return i < 0 ? [...points, p] : [...points.slice(0, i), p, ...points.slice(i)];
};
/** One somewhere else. It does not pass the ones beside it; on the same tick, they jump. */
export function shifted(points: readonly AutoPoint[], id: string, at: number, value: number, total = Infinity): AutoPoint[] {
  const i = points.findIndex((p) => p.id === id), before = points[i - 1]?.at ?? 0, after = points[i + 1]?.at ?? total;
  return points.map((p, k) => (k === i ? { ...p, at: Math.min(after, Math.max(before, at)), value: share(value) } : p));
}
export const without = (points: readonly AutoPoint[], id: string): AutoPoint[] => points.filter((p) => p.id !== id);
export const bent = (points: readonly AutoPoint[], id: string, bend: number): AutoPoint[] => points.map((p) => (p.id === id ? { ...p, bend: Math.min(1, Math.max(-1, bend)) } : p));

// ---- written with a hand

/** What a hand did, as [tick, value]. */
export type Trail = readonly (readonly [number, number])[];
/** The fewest of its points that stay within `slack` of what was done. */
export function thinned(trail: Trail, slack = 0.012): Trail {
  if (trail.length < 3) return trail;
  const keep = new Set([0, trail.length - 1]), todo: [number, number][] = [[0, trail.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop()!, [x0, y0] = trail[a], [x1, y1] = trail[b];
    let far = slack, at = -1;
    for (let i = a + 1; i < b; i++) { const [x, y] = trail[i], on = x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0), d = Math.abs(y - on); if (d > far) { far = d; at = i; } }
    if (at >= 0) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return trail.filter((_, i) => keep.has(i));
}
/** What was written takes the place of what was there; outside it nothing changes. */
export function written(points: readonly AutoPoint[], trail: Trail, name: () => string, slack?: number): AutoPoint[] {
  if (!trail.length) return [...points];
  const from = trail[0][0], to = trail[trail.length - 1][0], made = thinned(trail, slack).map(([at, value]) => ({ id: name(), at, value: share(value) }));
  const before = points.filter((p) => p.at < from), after = points.filter((p) => p.at > to);
  // the curves that are cut keep their value up to the cut, and take it up again after
  const lead = before.length ? [{ id: name(), at: from, value: valueAt(points, from) }] : [], tail = after.length && points.length ? [{ id: name(), at: to, value: valueAt(points, to) }] : [];
  return [...before, ...lead, ...made, ...tail, ...after];
}
