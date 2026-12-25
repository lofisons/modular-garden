// Two versions of an idea, note against note: which stay, which move, which
// come and which go. A note that moved is one note with two places, so it can
// be drawn on its way from one to the other.
export type Struck = { pitch: number; start: number; length: number; /** 0 to 1. */ force?: number };
export type Pair = { a?: Struck; b?: Struck; kind: "same" | "moved" | "new" | "gone" };

const near = (a: Struck, b: Struck) => Math.abs(a.start - b.start) / 24 + Math.abs(a.pitch - b.pitch) * 0.45 + Math.abs(a.length - b.length) / 96;
/** At most this far apart they are still the same note: half a bar, or half an octave. */
const FAR = 4;
export function paired(a: readonly Struck[], b: readonly Struck[]): Pair[] {
  const all = a.flatMap((x, i) => b.map((y, j) => ({ i, j, d: near(x, y) }))).filter((p) => p.d <= FAR).sort((p, q) => p.d - q.d || p.i - q.i || p.j - q.j);
  const ofA = new Map<number, number>(), usedB = new Set<number>();
  for (const { i, j } of all) if (!ofA.has(i) && !usedB.has(j)) { ofA.set(i, j); usedB.add(j); }
  const out: Pair[] = a.map((x, i) => { const y = b[ofA.get(i) ?? -1]; return y ? { a: x, b: y, kind: x.pitch === y.pitch && x.start === y.start && x.length === y.length ? "same" : "moved" } : { a: x, kind: "gone" }; });
  b.forEach((y, j) => { if (!usedB.has(j)) out.push({ b: y, kind: "new" }); });
  return out;
}
export const tallied = (pairs: readonly Pair[]) => pairs.reduce((n, p) => (n[p.kind]++, n), { same: 0, moved: 0, new: 0, gone: 0 });
