// A sampler: two bars of the song itself, cut in sixteen. A pad goes down
// while its piece is the one that sounds, as hard as that piece is loud.
import { FILM, PARTS, rise, type Film, type Part } from "../core/film.ts";
import { DIALS, DRUMS, face, fader, IN, NAMES, sounds, TALL, type Machine } from "./parts.ts";

const X = 48, Y = 94, WIDE = 1004;
/** How it is arranged, lying or upright. */
const LAID = { wave: 150, size: 109, gap: 12, at: [580, 268], lane: { x: 128, y: 590, w: 412, h: 36 } } as const, STOOD = { wave: 176, size: 154, gap: 12, at: [400, 296], lane: { x: 142, y: 1008, w: 910, h: 35 } } as const;
/** The two bars that are in it, and which piece sounds. */
export function cutAt(film: Film, t: number) { const two = film.bar * 2, k = Math.floor((t - film.first) / two), from = film.first + k * two; return { from, two, piece: Math.floor(((t - from) / two) * 16), k }; }
/** From the foot, as they are played: 1 to 4 below, 13 to 16 on top. */
const place = (i: number, { at, size, gap }: typeof LAID | typeof STOOD) => [at[0] + (i % 4) * (size + gap), at[1] + (3 - Math.floor(i / 4)) * (size + gap)] as const;
type Kept = { k: number; shape: [number, number][]; loud: number[]; part: (Part | null)[] };
const kept = new WeakMap<Film, Kept>();
function pieces(film: Film, t: number): Kept {
  const { from, two, k } = cutAt(film, t), had = kept.get(film); if (had?.k === k) return had;
  const shape = film.shape(from, from + two, 512), top = Math.max(0.05, ...shape.map(([a, b]) => b - a)), part = Array.from({ length: 16 }, (_, i) => { const a = from + (i * two) / 16, b = a + two / 16; let best: Part | null = null, most = 0; for (const p of PARTS) { const v = film.between(p, a - 0.03, b - 0.03).reduce((s, n) => s + n.force * (p === "drums" ? 1.2 : p === "chords" ? 0.6 : 1), 0); if (v > most) { most = v; best = p; } } return best; });
  const out: Kept = { k, shape: shape.map(([a, b]) => [(a / top) * 2, (b / top) * 2]), part, loud: Array.from({ length: 16 }, (_, i) => shape.slice(i * 32, i * 32 + 32).reduce((m, [a, b]) => Math.max(m, (b - a) / top), 0)) };
  kept.set(film, out); return out;
}

export const sampler: Machine = {
  draw(p, film, t, still, tall) {
    const set = tall ? STOOD : LAID, { wave: HIGH, size: SIZE, lane: LANE } = set, big = SIZE / 109, { g, inks, box, fill, line, word, knob, cap } = p, { from, two, piece, k } = cutAt(film, t), all = pieces(film, t), live = t < film.end + 0.1 && k >= 0, share = (t - from) / two;
    face(p, "SP–16", "サンプラー", "TALLER DE CORTES", tall ? TALL : undefined);
    // the two bars, with their cuts
    box(X, Y, WIDE, HIGH, inks.edge, 3, inks.well); const mid = Y + HIGH / 2, half = HIGH / 2 - 12, dx = (WIDE - 4) / 512, wave = (a: number, b: number, color: string, dy = 0) => { const q = new Path2D(); for (let i = a; i < b; i++) { const [lo, hi] = all.shape[i]; q.rect(X + 2 + i * dx, mid - hi * half + dy, dx * 0.62, Math.max(1.5, (hi - lo) * half)); } g.fillStyle = color; g.fill(q); };
    const now = Math.max(0, Math.min(512, Math.floor(share * 512)));
    if (live && piece >= 0) { fill(X + 2 + piece * 32 * dx, Y + 2, 32 * dx, HIGH - 4, inks.cap); if (!still) { g.save(); g.translate(2.5, 0); wave(piece * 32, now, inks.tone, 3); g.restore(); } }
    wave(0, now, inks.ink); wave(now, 512, inks.edge);
    for (let i = 1; i < 16; i++) line(X + 2 + i * 32 * dx, Y + 2, X + 2 + i * 32 * dx, Y + HIGH - 2, i % 4 ? inks.hair : inks.edge, 1.5);
    if (live) { const x = X + 2 + share * 512 * dx; line(x, Y - 6, x, Y + HIGH + 6, inks.tone, 3); }
    // the pads: square, each with its own piece of the wave
    for (let i = 0; i < 16; i++) {
      const [x, y] = place(i, set), a = from + (i * two) / 16, on = live && !still ? rise(t - a, FILM.press) - rise(t - a - (two / 16) * 0.8, FILM.back) : live && i === piece ? 1 : 0, down = on * (0.35 + 0.65 * all.loud[i]), hot = live && i === piece, part = all.part[i], top = cap(x, y, SIZE, SIZE, 10 * (1 - down * 0.85), 10, hot ? inks.well : inks.cap, hot ? inks.ink : inks.edge, 2.4);
      const q = new Path2D(); for (let j = 0; j < 32; j++) { const [lo, hi] = all.shape[i * 32 + j]; q.rect(x + (9 + j * 2.85) * big, top + (58 - hi * 30) * big, 1.8 * big, Math.max(1.2, (hi - lo) * 30 * big)); } g.fillStyle = hot ? (part ? inks.parts[part] : inks.ink) : inks.soft; g.fill(q);
      word(String(i + 1).padStart(2, "0"), x + 9, top + 20 * big, 14 * big, { face: "pixel", color: hot ? inks.ink : inks.soft }); if (part) fill(x + SIZE - 19 * big, top + 9 * big, 10 * big, 10 * big, inks.parts[part]);
    }
    DIALS.forEach(([key, name], i) => { const x = tall ? 122 + (i % 2) * 150 : 91 + (i % 3) * 88, y = tall ? 348 + Math.floor(i / 2) * 134 : 316 + Math.floor(i / 3) * 122; knob(x, y, tall ? 88 : 70, film.control(key, t), key === "cutoff" ? sounds(film, t, key, film.level("lead", t) * 0.24) : undefined); word(name, x, y + (tall ? 64 : 52), tall ? 13 : 12, { align: "center" }); });
    PARTS.forEach((part, i) => fader(p, tall ? 78 + i * 80 : 350 + i * 58, tall ? 766 : 302, tall ? 170 : 172, film.control(part, t, 0.7), film.level(part, t), "", inks.parts[part]));
    // the notes of those two bars, a line for each part
    line(48, tall ? 974 : IN + 16, tall ? 1052 : 556, tall ? 974 : IN + 16); word("DOS COMPASES", 48, LANE.y - 14, 13, { color: inks.soft }); word(k >= 0 ? `${String(k * 2 + 1).padStart(2, "0")}–${String(k * 2 + 2).padStart(2, "0")}` : "", LANE.x + LANE.w, LANE.y - 13, 17, { align: "right", face: "pixel", color: inks.soft });
    PARTS.forEach((part, j) => {
      const y = LANE.y + j * (LANE.h + 5); word(NAMES[part], 48, y + 23, 12.5, { max: 74 }); box(LANE.x, y, LANE.w, LANE.h, inks.edge, 1.5, inks.well); const list = film.between(part, from - 1e-3, from + two - 1e-3), high = Math.max(...list.map((n) => n.pitch)), low = Math.min(...list.map((n) => n.pitch));
      for (const n of list) { const x = LANE.x + 2 + ((n.at - from) / two) * (LANE.w - 4), row = part === "drums" ? 1 - (n.pitch === DRUMS[0] ? 0 : n.pitch === DRUMS[2] ? 1 : 0.5) : high > low ? (high - n.pitch) / (high - low) : 0.5, w = Math.max(4, Math.min(LANE.x + LANE.w - 3 - x, (n.long / two) * (LANE.w - 4) - 1)), heard = t >= n.at; fill(x, y + 5 + row * (LANE.h - 15), part === "drums" ? 5 : w, 5, heard && t < n.at + n.long + 0.08 ? inks.parts[part] : heard ? inks.soft : inks.edge); }
    });
    if (live) { const x = LANE.x + 2 + share * (LANE.w - 4); line(x, LANE.y - 4, x, LANE.y + 4 * LANE.h + 19, inks.tone, 2); }
  },
  route(n, film, tall) {
    const set = tall ? STOOD : LAID, [x, y] = place(Math.max(0, Math.min(15, cutAt(film, n.at + film.bar / 48).piece)), set), top = tall ? 283 : IN, side = set.at[0] - 12, mid = x + set.size / 2;
    return [[0, top], [side, top], [side, y - set.gap / 2], [mid, y - set.gap / 2], [mid, y + 2]];
  },
  near: { screen: [36, 80, 1028, 180], beat: [566, 254, 500, 506], keys: [36, 540, 520, 222] },
  upright: { screen: [36, 80, 1028, 206], beat: [386, 282, 680, 680], keys: [36, 968, 1028, 210] },
};
