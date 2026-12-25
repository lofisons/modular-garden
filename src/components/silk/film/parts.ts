// What the instruments share: their face, their keys, their screens and their
// controls. Nothing on them moves by itself: a key goes down because its note
// sounds, a needle goes where the song's own control was taken.
import { rise, type Film, type Part, type Played, type Shot } from "../core/film.ts";
import { flower, RINGS, rosette } from "../core/flora.ts";
import { chordName } from "./name.ts";
import type { P, Pen } from "./pen.ts";

/** `TALL` is as high as it is on an upright sheet, where each has an arrangement of its own. */
export const WIDE = 1100, HIGH = 780, TALL = 1190, IN = 530, OUT = 704;
export type Box = readonly [x: number, y: number, w: number, h: number];
export type Machine = {
  draw: (p: Pen, film: Film, t: number, still: boolean, tall?: boolean) => void;
  /** The way of a note inside, from the socket on its left. */
  route: (n: Played, film: Film, tall?: boolean) => P[];
  /** Where to look at close range. */
  near: Partial<Record<Shot, Box>>; upright: Partial<Record<Shot, Box>>;
};
export const NAMES: Record<Part, string> = { drums: "BATERÍA", bass: "BAJO", chords: "ACORDES", lead: "MELODÍA" };

export const LOW = 48, KEYS = { x: 48, y: 562, w: 1004, h: 188 }, WHITE = [0, 2, 4, 5, 7, 9, 11], N = 21, DX = KEYS.w / N;
export const fold = (p: number) => { while (p < LOW) p += 12; while (p >= LOW + 36) p -= 12; return p; };
export const isWhite = (p: number) => WHITE.includes(p % 12), slot = (p: number) => Math.floor((p - LOW) / 12) * 7 + WHITE.findIndex((w) => w >= p % 12);
export const keyAt = (p: number) => KEYS.x + (isWhite(p) ? slot(p) + 0.5 : slot(p)) * DX;
export const DRUMS = [36, 38, 42] as const, row = (p: number) => (p === 36 ? 0 : p === 38 || p === 39 ? 1 : 2);

export function face(p: Pen, name: string, kana: string, about: string, high = HIGH) {
  p.plate(WIDE, high); p.line(25, 0, 25, high, p.inks.edge, 1.5); p.line(1075, 0, 1075, high, p.inks.edge, 1.5);
  p.word(name, 48, 57, 39, { face: "loud" }); p.word(kana, 250, 53, 18, { face: "kana", color: p.inks.soft }); p.word(about, 1052, 51, 16, { align: "right", color: p.inks.soft, max: 420 }); p.line(48, 74, 1052, 74);
}

export function keys(p: Pen, film: Film, t: number, y: number = KEYS.y, h: number = KEYS.h) {
  const { fill, box, word, inks } = p, white = inks.dark ? inks.ink : inks.plate, line = inks.dark ? inks.ground : inks.ink, down = new Map<number, { d: number; n: Played }>();
  for (const part of ["bass", "chords", "lead"] as const) for (const n of film.between(part, t - 8, t)) { const k = film.key(n.pitch, t), q = fold(n.pitch); if (k && k.note === n && (down.get(q)?.d ?? -1) < k.down) down.set(q, { d: k.down, n }); }
  const one = (q: number, x: number, w: number, tall: number, high: number, color: string, side: string) => {
    const k = down.get(q), d = Math.min(1, k?.d ?? 0), foot = high * (1 - Math.max(-0.25, d) * 0.8), top = tall - foot;
    fill(x, y, w, tall, side); fill(x, y, w, top, color);
    // the ink rises as far as the key was struck
    if (k && d > 0.01) { const up = top * (0.3 + 0.62 * k.n.force) * d; fill(x, y + top - up, w, up, inks.parts[k.n.part]); fill(x, y + top - up - 3, w, 3, inks.ground); }
    box(x, y, w, tall, line, 2);
  };
  for (let i = 0; i < N; i++) { const q = LOW + Math.floor(i / 7) * 12 + WHITE[i % 7]; one(q, KEYS.x + i * DX, DX, h, 11, white, inks.dark ? inks.soft : inks.edge); if (q % 12 === 0) word("C" + (q / 12 - 1), KEYS.x + (i + 0.5) * DX, y + h - 20, 13, { align: "center", color: inks.dark ? inks.ground : inks.ink }); }
  for (let q = LOW; q < LOW + 36; q++) if (!isWhite(q)) one(q, keyAt(q) - 14, 28, h * 0.61, 9, inks.dark ? inks.cap : inks.ink, inks.dark ? inks.side : inks.soft);
  box(KEYS.x, y, KEYS.w, h, inks.edge, 2);
}
export const toKey = (n: Played, at = IN, y: number = KEYS.y): P[] => { const x = keyAt(fold(n.pitch)); return [[0, at], [x, at], [x, y]]; };

/** The light of a screen: a dot pattern that a kick runs through. */
export function dots({ g, inks }: Pen, film: Film, t: number, [x, y, w, h]: Box, still: boolean) {
  const gap = 11, kicks = still ? [] : film.between("drums", t - 1.1, t).filter((n) => n.pitch === 36), mx = x + w / 2, my = y + h / 2, live = new Path2D(), rest = new Path2D();
  for (let j = y + gap; j < y + h - 4; j += gap) for (let i = x + gap; i < x + w - 4; i += gap) {
    let r = 0; const d = Math.hypot(i - mx, j - my);
    for (const k of kicks) { const age = t - k.at, off = (d - age * 420) / 34; if (off > -3 && off < 3) r += k.force * Math.exp(-age * 2.4 - off * off) * 3.4; }
    r > 0.35 ? (live.moveTo(i + r, j), live.arc(i, j, Math.min(4.4, 0.8 + r), 0, 7)) : rest.rect(i - 0.7, j - 0.7, 1.4, 1.4);
  }
  g.fillStyle = inks.edge; g.fill(rest); g.fillStyle = inks.side === inks.tone ? inks.tone : inks.edge; g.fill(live);
}
export const FINE = RINGS * 420, A = new Float32Array(FINE * 2), B = new Float32Array(FINE * 2);
/** What the chord looks like. One becomes the next: the line itself goes. */
export function figure(p: Pen, film: Film, t: number, [x, y, w, h]: Box, kind: "rosette" | "flower", still: boolean) {
  const { g, inks } = p, c = film.chordAt(t), e = Math.min(1, film.energy(t) * 1.1), k = still ? 1 : rise(c.age, { omega: 8, zeta: 0.8 }), shape = (l?: { pitches: number[] }) => (l ? l.pitches.map((n) => n - l.pitches[0]) : [0]), R = Math.min(w, h) / 2 - 12, mx = x + w / 2, my = y + h / 2, first = c.now ? (c.was ? 1 : k) : 0;
  const make = (out: Float32Array, s: number[], phase: number) => (kind === "flower" ? flower(out, Math.max(3, s.length + 1), e, phase) : rosette(out, s, e, phase));
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.lineJoin = "round";
  const late = still ? 1 : 4;
  for (let j = late - 1; j >= 0; j--) {
    const phase = 0.4 + film.spent(t) * 1.5 - j * 0.07 * e; make(A, shape(c.now), phase);
    if (k < 1 && c.was) { make(B, shape(c.was), phase); for (let i = 0; i < A.length; i++) A[i] = B[i] + (A[i] - B[i]) * k; }
    g.beginPath(); for (let i = 0; i < FINE; i++) { const u = mx + A[i * 2] * R * first * (kind === "flower" ? 1.12 : 1), v = my + A[i * 2 + 1] * R * first * (kind === "flower" ? 1.06 : 1); (kind === "flower" ? i : i % (FINE / RINGS)) ? g.lineTo(u, v) : g.moveTo(u, v); }
    g.strokeStyle = j ? inks.tone : inks.ink; g.globalAlpha = j ? 0.7 - j * 0.16 : 1; g.lineWidth = j ? 1.4 : kind === "flower" ? 3 : 2; g.stroke(); g.globalAlpha = 1;
  }
  g.restore();
}
export function screen(p: Pen, film: Film, t: number, b: Box, kind: "rosette" | "flower", still: boolean) {
  const [x, y, w, h] = b, { box, word, inks } = p, c = film.chordAt(t);
  box(x, y, w, h, inks.edge, 3, inks.well); dots(p, film, t, b, still); figure(p, film, t, [x, y + 14, w, h - 20], kind, still);
  const tag = (s: string, x: number, align: CanvasTextAlign, face: "pixel" | "read", size: number) => { p.g.font = `${face === "read" ? 600 : 400} ${size}px ${p.faces[face]}`; const long = p.g.measureText(s).width; if (s) p.fill(align === "left" ? x - 5 : x - long - 5, y + 9, long + 10, 25, inks.well); word(s, x, y + 28, size, { align, face, color: face === "read" ? inks.soft : inks.ink }); };
  tag(c.now ? chordName(c.now.pitches) : "", x + 14, "left", "pixel", 22); tag((film.section(t)?.name ?? "").toUpperCase(), x + w - 14, "right", "read", 14);
}

export function fader(p: Pen, x: number, y: number, h: number, v: number, level: number, name: string, color: string) {
  const { line, fill, word, inks, cap } = p;
  fill(x - 19, y - 28, 48, 5, color); line(x, y, x, y + h, inks.edge, 3);
  for (let k = 0; k <= 10; k++) line(x - (k % 5 ? 12 : 17), y + (k * h) / 10, x - 7, y + (k * h) / 10, k % 5 ? inks.hair : inks.edge, 1.3);
  line(x, y + h * (1 - v), x, y + h, inks.tone, 3);
  const n = Math.floor(h / 7); for (let k = 0; k < n; k++) fill(x + 21, y + h - 5 - k * 7, 9, 4.8, k < level * n ? (k > n * 0.88 ? inks.tone : inks.live) : inks.hair);
  const top = cap(x - 14, y + h * (1 - v) - 9, 28, 19, 5, 5); line(x - 13, top + 7, x + 13, top + 7, inks.ink, 2); word(name, x + 5, y + h + 27, 12.5, { align: "center", max: 62 });
}
export const DIALS = [["cutoff", "CORTE"], ["q", "RESON."], ["attack", "ATAQUE"], ["decay", "CAÍDA"], ["sustain", "SOSTÉN"], ["release", "SUELTA"]] as const;
/** The envelope of the melody, and where its last note is on it. */
export function contour({ g, inks, box, round }: Pen, film: Film, t: number, [x, y, w, h]: Box) {
  const c = (k: string) => film.control(k, t), a = 0.04 + 0.2 * c("attack"), d = 0.06 + 0.24 * c("decay"), s = 0.12 + 0.76 * c("sustain"), r = 0.08 + 0.26 * c("release"), X = (u: number) => x + 8 + u * (w - 16), Y = (v: number) => y + h - 8 - v * (h - 18), hold = 1 - r, all: [number, number][] = [[0, 0], [a, 1], [a + d, s], [hold, s], [1, 0]];
  box(x, y, w, h, inks.edge, 2, inks.well); const path = new Path2D(); for (const [u, v] of all) path.lineTo(X(u), Y(v)); g.strokeStyle = inks.tone; g.lineWidth = 2.5; g.lineJoin = "round"; g.stroke(path);
  for (const [u, v] of all.slice(1, 4)) { g.fillStyle = inks.ink; g.fillRect(X(u) - 3, Y(v) - 3, 6, 6); }
  const n = film.between("lead", t - 4, t).at(-1); if (!n) return;
  const age = t - n.at, u = age < n.long ? Math.min(hold, age * 1.1) : hold + (age - n.long) * 1.4; if (u >= 1) return;
  const i = all.findIndex((q, i) => i > 0 && u <= q[0]), k = (u - all[i - 1][0]) / Math.max(1e-6, all[i][0] - all[i - 1][0]); round(X(u), Y(all[i - 1][1] + (all[i][1] - all[i - 1][1]) * k), 6, inks.ground, 2, inks.parts.lead);
}
export const sounds = (film: Film, t: number, control: string, by: number) => { const v = film.control(control, t); return Math.max(0, Math.min(1, v + by)); };

/** Knobs in a row, with their names. */
export function knobs(p: Pen, x: number, y: number, size: number, all: readonly (readonly [value: number, name: string, live?: number])[]) { all.forEach(([v, name, live], i) => { p.knob(x + i * (size + 14), y, size, v, live); p.word(name, x + i * (size + 14), y + size * 0.72, 12.5, { align: "center", color: p.inks.soft }); }); }
