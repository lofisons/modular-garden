// The hand that draws a film: Silk's inks and its few strokes, on any 2D canvas.
import { dial as shape } from "../core/caps.ts";
import type { Part } from "../core/film.ts";
import { nearest, type Palette } from "../core/palettes.ts";
import { said } from "./words.ts";

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type P = readonly [x: number, y: number];
export type Inks = Record<"ground" | "plate" | "well" | "cap" | "ink" | "soft" | "side" | "edge" | "hair" | "tone" | "live" | "drift", string> & { channels: readonly string[]; dark: boolean; /** The colour of each part, on its cable and on its keys. */ parts: Record<Part, string> };
export type Faces = { read: string; loud: string; kana: string; pixel: string };
export const FACES: Faces = { read: '"Geist Mono", monospace', loud: "Dela, sans-serif", kana: '"Dela Kana", Dela, sans-serif', pixel: '"Geist Pixel", "Geist Mono", monospace' };

const NAMES = ["ground", "plate", "well", "cap", "ink", "soft", "side", "edge", "hair", "tone", "live", "drift"] as const;
/** The same four in every palette, by their hue: orange, blue, pink and green, or what it has nearest. */
const parted = (all: string[]) => { const out = {} as Record<Part, string>, taken: string[] = []; for (const [part, hue] of [["drums", 24], ["bass", 205], ["lead", 145], ["chords", 325]] as const) taken.push((out[part] = nearest(all, hue, taken))); return out; };
/** The inks of a palette, in one of its accents. */
export function inksOf(p: Pick<Palette, "tokens" | "channels" | "accents" | "dark">, accent?: string): Inks {
  const a = p.accents.find((a) => a.id === accent) ?? p.accents[0], all = { ...p.tokens, ...(a && { tone: a.tone, live: a.live, drift: a.drift }) } as Record<string, string>;
  return { ...(Object.fromEntries(NAMES.map((n) => [n, all[n]])) as Record<(typeof NAMES)[number], string>), channels: p.channels, dark: p.dark, parts: parted(p.channels) };
}
/** The inks a page is dressed in. */
export function inksAt(n: Element): Inks {
  const c = getComputedStyle(n), get = (k: string) => c.getPropertyValue("--" + k).trim();
  const channels = Array.from({ length: 8 }, (_, i) => get("channel-" + i));
  return { ...(Object.fromEntries(NAMES.map((k) => [k, get(k)])) as Record<(typeof NAMES)[number], string>), channels, parts: parted(channels), dark: !c.colorScheme.includes("light") };
}
/** Everything in one ink: the first pass of a print. */
export const single = (i: Inks): Inks => ({ ...i, plate: i.ground, well: i.ground, cap: i.ground, side: i.tone, ink: i.tone, soft: i.tone, edge: i.tone, hair: i.tone, live: i.tone, drift: i.tone, channels: i.channels.map(() => i.tone), parts: { drums: i.tone, bass: i.tone, chords: i.tone, lead: i.tone } });

const TAU = Math.PI * 2;
export type Pen = ReturnType<typeof pen>;
export function pen(g: Ctx, inks: Inks, faces: Faces = FACES) {
  const fill = (x: number, y: number, w: number, h: number, color = inks.ink) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const box = (x: number, y: number, w: number, h: number, color = inks.edge, weight = 2, inside = "") => { if (inside) fill(x, y, w, h, inside); g.strokeStyle = color; g.lineWidth = weight; g.strokeRect(x, y, w, h); };
  const line = (x: number, y: number, a: number, b: number, color = inks.edge, weight = 2) => { g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); g.strokeStyle = color; g.lineWidth = weight; g.stroke(); };
  const round = (x: number, y: number, r: number, stroke = inks.edge, weight = 2, inside = "") => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); if (inside) { g.fillStyle = inside; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = weight; g.stroke(); } };
  const bow = (x: number, y: number, r: number, a: number, b: number, color: string, weight: number) => { g.beginPath(); g.arc(x, y, r, Math.min(a, b), Math.max(a, b)); g.strokeStyle = color; g.lineWidth = weight; g.stroke(); };
  function word(text: string, x: number, y: number, size = 15, { align = "left", color = inks.ink, face = "read", max = 0 }: { align?: CanvasTextAlign; color?: string; face?: keyof Faces; max?: number } = {}) {
    const s = said(text), set = (z: number) => { g.font = `${face === "read" ? 600 : 400} ${z}px ${faces[face]}`; };
    g.textAlign = align; g.textBaseline = "alphabetic"; g.fillStyle = color; set(size);
    if (max) { const w = g.measureText(s).width; if (w > max) set(Math.max(size * 0.45, (size * max) / w)); }
    g.fillText(s, x, y);
  }
  const at = (x: number, y: number, k: number, draw: () => void) => { g.save(); g.translate(x, y); g.scale(k, k); draw(); g.restore(); };
  /** A thing with a body: `up` px of the `high` it can stand. */
  function cap(x: number, y: number, w: number, h: number, up: number, high: number, face = inks.cap, edge = inks.edge, weight = 2) {
    const z = Math.max(0, Math.min(high * 1.3, up)), top = y + high - z, bottom = y + h;
    fill(x, top, w, bottom - top, inks.side); box(x, top, w, h - high, edge, weight, face); line(x, bottom, x + w, bottom, edge, weight); line(x, top, x, bottom, edge, weight); line(x + w, top, x + w, bottom, edge, weight);
    return top;
  }
  /** Words round a circle; `under` reads from below. */
  function ringed(s: string, r: number, size: number, turn: number, face: keyof Faces, color: string, under = false) {
    g.font = `400 ${size}px ${faces[face]}`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = color;
    const all = [...s].map((c) => g.measureText(c).width + size * 0.05), long = all.reduce((a, b) => a + b, 0), way = under ? -1 : 1, base = under ? r + size * 0.72 : r;
    let a = turn - (way * long) / r / 2;
    [...s].forEach((c, i) => { a += (way * all[i]) / r / 2; g.save(); g.rotate(a); g.translate(0, under ? base : -base); g.fillText(c, 0, 0); g.restore(); a += (way * all[i]) / r / 2; });
  }
  /** A knob: orange is where the hand left it; `live`, what something else makes of it. */
  function knob(x: number, y: number, size: number, v: number, live?: number) {
    const d = shape(size), a = (s: number) => (-225 + 270 * s) * (Math.PI / 180), R = d.c * 0.82, needle = (s: number, color: string, w: number) => line(x + Math.cos(a(s)) * d.r * 0.2, y + Math.sin(a(s)) * d.r * 0.2, x + Math.cos(a(s)) * (d.r - 5), y + Math.sin(a(s)) * (d.r - 5), color, w);
    for (const t of d.ticks) line(x - d.c + t.line[0], y - d.c + t.line[1], x - d.c + t.line[2], y - d.c + t.line[3], t.long ? inks.edge : inks.hair, 1.2);
    bow(x, y, R, a(0), a(1), inks.hair, 2.5); bow(x, y, R, a(0), a(v), inks.tone, 3.5);
    if (live != null) bow(x, y, R - 4.5, a(Math.min(v, live)), a(Math.max(v, live)), inks.drift, 3.5);
    g.beginPath(); g.arc(x, y + 5, d.r, 0, Math.PI); g.lineTo(x - d.r, y); g.lineTo(x + d.r, y); g.fillStyle = inks.side; g.fill(); g.strokeStyle = inks.edge; g.lineWidth = 2; g.stroke();
    round(x, y, d.r, inks.edge, 2, inks.cap);
    for (let i = 0; i < 32; i++) { const b = a(v) + (i * TAU) / 32; line(x + Math.cos(b) * (d.r - 1), y + Math.sin(b) * (d.r - 1), x + Math.cos(b) * (d.r - 4), y + Math.sin(b) * (d.r - 4), inks.edge, 1); }
    needle(v, inks.ink, 3);
  }
  /** A stretch of a line, between two distances from its start. */
  function stretch(way: Way, from: number, to: number, weight: number, color: string) {
    const { points: p, far } = way; let i = 1;
    if (to <= from) return;
    while (i < far.length - 1 && far[i] < from) i++;
    const spot = (i: number, d: number): P => { const k = (d - far[i - 1]) / Math.max(1e-6, far[i] - far[i - 1]); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k]; };
    g.beginPath(); g.moveTo(...spot(i, from));
    while (i < far.length - 1 && far[i] < to) { g.lineTo(...p[i]); i++; }
    g.lineTo(...spot(i, Math.min(to, far[far.length - 1]))); g.strokeStyle = color; g.lineWidth = weight; g.lineCap = g.lineJoin = "round"; g.stroke(); g.lineCap = "butt"; g.lineJoin = "miter";
  }
  /** A cable. Where a note goes through, it is barely thicker, and it closes softly behind. */
  function vein(way: Way, from: number, to: number, weight: number, rim: number, color: string, notes: readonly { at: number; force: number }[]) {
    const { points: p, far } = way, side: P[] = [], step = 5, n = Math.max(2, Math.ceil((to - from) / step)); let i = 1;
    const spots = Array.from({ length: n + 1 }, (_, j) => { const d = from + ((to - from) * j) / n; while (i < far.length - 1 && far[i] < d) i++; const q = p[i - 1], r = p[i], long = Math.max(1e-6, far[i] - far[i - 1]), k = (d - far[i - 1]) / long; let up = 0; for (const o of notes) { const u = (d - o.at) / (weight * 2.6); if (u > -3 && u < 3) up += o.force * Math.exp(-u * u); } return { x: q[0] + (r[0] - q[0]) * k, y: q[1] + (r[1] - q[1]) * k, u: -(r[1] - q[1]) / long, v: (r[0] - q[0]) / long, half: (weight / 2) * (1 + 0.3 * Math.min(1, up)) }; });
    for (const [more, c] of [[rim, inks.edge], [0, color]] as const) { side.length = 0; g.beginPath(); for (const o of spots) { g.lineTo(o.x + o.u * (o.half + more), o.y + o.v * (o.half + more)); side.push([o.x - o.u * (o.half + more), o.y - o.v * (o.half + more)]); } for (const o of side.reverse()) g.lineTo(...o); g.closePath(); g.fillStyle = c; g.fill(); }
  }
  /** Its four screws, and its outline. */
  function plate(w: number, h: number) {
    box(0, 0, w, h, inks.edge, 3, inks.plate);
    for (const x of [15, w - 15]) for (const y of [15, h - 15]) { round(x, y, 4.5, inks.edge, 1.5); line(x - 3, y + 3, x + 3, y - 3, inks.edge, 1.2); }
  }
  return { g, inks, faces, fill, box, line, round, bow, word, at, cap, ringed, knob, stretch, vein, plate };
}

/** A line with the distance of each of its points from the first. */
export type Way = { points: P[]; far: number[]; long: number };
export function way(points: P[]): Way { const far = [0]; for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])); return { points, far, long: far[far.length - 1] }; }
/** A curve from `a` to `b` that leaves each by its handle. */
export function curve(a: P, ha: P, hb: P, b: P, n = 36): P[] {
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [k[0] * a[0] + k[1] * ha[0] + k[2] * hb[0] + k[3] * b[0], k[0] * a[1] + k[1] * ha[1] + k[2] * hb[1] + k[3] * b[1]] as P; });
}
