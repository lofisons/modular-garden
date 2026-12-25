// What Silk's round parts are drawn from: numbers and SVG paths, all pointing
// up, round `c`.
type P = [number, number];
export type Line = [x1: number, y1: number, x2: number, y2: number];
/** The point `r` from the centre, `turn` degrees from the top. */
export const at = (c: number, turn: number, r: number): P => {
  const a = ((turn - 90) * Math.PI) / 180;
  return [c + r * Math.cos(a), c + r * Math.sin(a)];
};
const n = (x: number) => x.toFixed(2);

/** An amplifier's skirt: `lobes` round fingers, their tips at `r`. */
export function skirt(c: number, r: number, lobes = 12, depth = 0.09): string {
  const N = lobes * 8;
  const pts = Array.from({ length: N }, (_, i) => at(c, (360 * i) / N, r * (1 - (depth * (1 - Math.cos((2 * Math.PI * i) / 8))) / 2)));
  return "M" + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L") + "Z";
}

/** A chicken head: a body `r` round and a beak that reaches `tip`. */
export function beak(c: number, r: number, tip: number): string {
  // the beak leaves the body along its tangents, so its two sides are straight
  const open = (Math.acos(r / tip) * 180) / Math.PI;
  const [ax, ay] = at(c, open, r), [bx, by] = at(c, -open, r), w = tip * 0.05;
  return `M${n(ax)} ${n(ay)}A${n(r)} ${n(r)} 0 1 1 ${n(bx)} ${n(by)}L${n(c - w)} ${n(c - tip)}H${n(c + w)}Z`;
}

/** Where the k-th of `count` positions stands, in degrees from the top, over `sweep`. */
export const place = (k: number, count: number, sweep = 270) => (count < 2 ? 0 : -sweep / 2 + (sweep * k) / (count - 1));

/**
 * A detent under the hand: `x` in positions, anywhere. The part is at the
 * nearest one and leans a little towards the hand, less the nearer it is to
 * letting go, so a click is felt before it comes.
 */
export function lean(x: number, count: number, give = 0.3): { at: number; drawn: number } {
  const held = Math.min(count - 1, Math.max(0, Math.round(x)));
  const off = Math.max(-0.5, Math.min(0.5, x - held));
  return { at: held, drawn: held + give * Math.sin(off * Math.PI) * 0.5 };
}

/** A share of the travel as degrees from the top. */
export const deg = (share: number) => -135 + 270 * share;

export function arc(c: number, r: number, a: number, b: number): string {
  if (Math.abs(b - a) < 0.05) return "";
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const [x0, y0] = at(c, lo, r), [x1, y1] = at(c, hi, r);
  return `M${n(x0)} ${n(y0)}A${r} ${r} 0 ${hi - lo > 180 ? 1 : 0} 1 ${n(x1)} ${n(y1)}`;
}
const ray = (c: number, turn: number, from: number, to: number): Line => [...at(c, turn, from), ...at(c, turn, to)];

export type Finish = "teeth" | "satin" | "ivory" | "rubber";
/** A knob `S` px across. Only the needle and the teeth turn: the light stays where it is. */
export function dial(S: number, finish: Finish = "teeth") {
  const big = S > 90, c = S / 2, r = c * 0.62, rest = big ? 6 : 4, marks = S < 50 ? 10 : 30;
  const tooth = finish === "teeth" ? (big ? 6 : S > 50 ? 3.5 : 2) : 1, count = big ? 60 : S > 50 ? 32 : 20, inner = r - tooth - 2;
  const hatch: Line[] = [], lathe: string[] = [];
  if (finish === "teeth" || finish === "rubber")
    for (let d = inner * 0.28; d < inner; d += big ? 5 : 3.5) {
      const half = Math.sqrt(inner * inner - d * d), k = Math.SQRT1_2;
      hatch.push([c + (d - half) * k, c + (d + half) * k, c + (d + half) * k, c + (d - half) * k]);
    }
  if (finish === "satin") for (let q = inner; q > inner * 0.2; q -= big ? 4.5 : 3) for (const a of [20, 200]) lathe.push(arc(c, q, a, a + 62));
  return {
    S, c, r, rest, hatch, lathe,
    /** How thick the needle is. */
    width: big ? 5 : 3,
    ticks: Array.from({ length: marks + 1 }, (_, i) => ({ long: i % 5 === 0, line: ray(c, deg(i / marks), c * (i % 5 === 0 ? 0.91 : 0.95), c) })),
    teeth: finish === "teeth" ? Array.from({ length: count }, (_, i) => ray(c, (360 / count) * i, r - 1, r - tooth)) : [],
    needle: [c, c - r + tooth + 2, c, c - r * (finish === "rubber" ? 0.5 : S > 50 ? 0.12 : 0)] as Line,
    dot: { cx: c, cy: c - r * 0.6, r: Math.max(2, S * 0.035) },
    groove: arc(c, c * 0.82, -135, 135),
    travel: (from: number, to: number) => arc(c, c * 0.82, deg(from), deg(to)),
    /** The side that shows under the cap when it stands `z` px high. */
    foot: (z: number) => `M${c - r} ${c + rest - z}V${c + rest}A${r} ${r} 0 0 0 ${c + r} ${c + rest}V${c + rest - z}A${r} ${r} 0 0 1 ${c - r} ${c + rest - z}Z`,
  };
}

export type Head = "amp" | "beak" | "studio";
/** A selector `S` px across, with a place for each of its names. */
export function head(S: number, kind: Head, count: number, sweep: number) {
  const c = S / 2, r = c * 0.46, out = c - 13;
  const tip = kind === "beak" ? r * 1.2 : r - (kind === "studio" ? 8 : 3), tail = kind === "beak" ? r * 0.35 : r * (kind === "amp" ? 0.66 : 0.3);
  return {
    S, c, r, rest: 5,
    /** The cap's outline; a studio's is a circle. */
    shape: kind === "amp" ? skirt(c, r) : kind === "beak" ? beak(c, r * 0.72, r * 1.28) : null,
    hub: kind === "amp" ? r * 0.6 : 0,
    teeth: kind === "studio" ? Array.from({ length: 44 }, (_, k) => ray(c, (360 / 44) * k, r - 1, r - 5)) : [],
    needle: [c, c - tip, c, c - tail] as Line,
    places: Array.from({ length: count }, (_, k) => ({ at: at(c, place(k, count, sweep), out), line: ray(c, place(k, count, sweep), out - 11, out - 17) })),
  };
}
