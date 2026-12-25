// The two that every scene has: the turntable, whose groove is the song
// itself, and the master, which is what is heard.
import { FILM, rise, type Film } from "../core/film.ts";
import type { Pen } from "./pen.ts";

const TAU = Math.PI * 2, C = [220, 240] as const, PIVOT = [461, 103] as const, ARM = 262, FAR = Math.hypot(PIVOT[0] - C[0], PIVOT[1] - C[1]), TO = Math.atan2(PIVOT[1] - C[1], PIVOT[0] - C[0]);
/** Where round the disc the needle touches a groove `r` from the middle. */
const touch = (r: number) => TO + Math.acos((FAR * FAR + r * r - ARM * ARM) / (2 * FAR * r));
/** `kind` line: words on its label. Flower: its song has opened it. */
export type Side = "line" | "flower";
const ROOM = { line: [100, 190], flower: [152, 190] } as const;

type Cut = { turn: number; rings: { path: Path2D; from: number }[]; radius: (s: number) => number; angle: (s: number) => number; loud: (s: number) => number };
const cuts = new WeakMap<Film, Partial<Record<Side, Cut>>>();
/** The song as a groove: as wide as each moment is loud. */
function cut(film: Film, side: Side): Cut {
  const kept = cuts.get(film) ?? {}; cuts.set(film, kept);
  if (kept[side]) return kept[side]!;
  const [inner, outer] = ROOM[side], gap = side === "line" ? 3.6 : 2.5, long = film.music.seconds, turn = Math.max(1.8, (long * gap) / (outer - inner)), pitch = ((outer - inner) * turn) / long;
  const radius = (s: number) => outer - (Math.max(0, Math.min(long, s)) / turn) * Math.min(pitch, gap * 1.4), angle = (s: number) => touch(radius(s)) - (s / turn) * TAU, loud = (s: number) => film.energy(s);
  const rings = Array.from({ length: Math.ceil(long / turn) }, (_, k) => { const from = k * turn; return { from, path: ribbon({ radius, angle, loud }, from, Math.min(long, from + turn), gap) }; });
  return (kept[side] = { turn, rings, radius, angle, loud });
}
function ribbon({ radius, angle, loud }: Pick<Cut, "radius" | "angle" | "loud">, from: number, to: number, gap: number) {
  const n = Math.max(2, Math.ceil(((to - from) / 1.8) * 170)), p = new Path2D(), out: [number, number][] = [], back: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const s = from + ((to - from) * i) / n, a = angle(s), r = radius(s), w = gap * (0.1 + 0.3 * loud(s)); out.push([Math.cos(a) * (r + w), Math.sin(a) * (r + w)]); back.push([Math.cos(a) * (r - w), Math.sin(a) * (r - w)]); }
  for (const q of [...out, ...back.reverse()]) p.lineTo(...q);
  p.closePath(); return p;
}

/** Down before the first note, up after the last. */
export const lowered = (film: Film, t: number) => { const slow = { omega: 7, zeta: 1 }; return (film.first < 0.7 ? 1 : rise(t - film.first + 1, slow)) - rise(t - film.end - 0.2, slow); };

export function deck(p: Pen, film: Film, t: number, side: Side, still: boolean, words?: Label) {
  const { g, inks, line, round, word, plate, box, fill } = p, c = cut(film, side), down = lowered(film, t), playing = t > 0.02 && t < film.music.seconds - 0.02, gap = side === "line" ? 3.6 : 2.5;
  plate(536, 480);
  round(...C, 205, inks.edge, 2, inks.well);
  g.save(); g.translate(...C); g.rotate(still ? 0 : (t / c.turn) * TAU);
  for (let i = 0; i < 120; i++) { const a = (i * TAU) / 120, k = i % 5 ? 201 : 198.5; line(Math.cos(a) * k, Math.sin(a) * k, Math.cos(a) * 203.5, Math.sin(a) * 203.5, i % 5 ? inks.hair : inks.edge, 1.5); }
  g.restore();
  g.save(); g.translate(...C);
  round(0, 0, 195, inks.edge, 2, inks.plate);
  g.rotate((t / c.turn) * TAU);
  for (const r of c.rings) { g.fillStyle = r.from + c.turn <= t ? inks.ink : inks.edge; if (!(r.from < t && t < r.from + c.turn)) g.fill(r.path); else { g.fill(r.path); g.fillStyle = inks.ink; g.fill(ribbon(c, r.from, t, gap)); } }
  g.restore();
  g.save(); g.translate(...C); g.rotate(still ? 0 : (t / c.turn) * TAU);
  if (side === "flower") bloom(p, film, t); else label(p, film, words);
  g.restore();
  // the arm: its needle is where the song is
  const r = c.radius(t), a = touch(r), aim = Math.atan2(C[1] + Math.sin(a) * r - PIVOT[1], C[0] + Math.cos(a) * r - PIVOT[0]), turn = 1.47 + (aim - 1.47) * down, up = (1 - down) * 8 + (still ? 0 : Math.max(0, film.shaken("drums", t, FILM.knock, 36)) * 1.4);
  round(...PIVOT, 38, inks.edge, 2, inks.plate); round(...PIVOT, 30, inks.hair, 1.5); fill(484, 236, 20, 10, inks.cap); box(484, 236, 20, 10);
  const tube = (dy: number, solid: boolean) => {
    g.save(); g.translate(PIVOT[0], PIVOT[1] + dy); g.rotate(turn);
    if (!solid) { line(0, 0, ARM, 0, inks.side, 9); g.restore(); return; }
    line(-58, 0, ARM - 26, 0, inks.edge, 12); line(-58, 0, ARM - 27, 0, inks.cap, 8); box(-62, -16, 26, 32, inks.edge, 2, inks.cap); for (let i = 0; i < 5; i++) line(-57 + i * 4, -15, -57 + i * 4, 15, inks.edge, 1);
    round(0, 0, 18, inks.edge, 2, inks.cap); round(0, 0, 6, "", 0, inks.edge);
    g.translate(ARM - 28, 0); box(-6, -11, 40, 22, inks.edge, 2, inks.cap); fill(20, -6, 9, 12, playing && down > 0.5 ? inks.tone : inks.edge); g.restore();
  };
  if (up > 0.2) tube(up, false); tube(-up * 0.4, true);
  word("33", 30, 42, 22, { face: "loud" }); word("⅓", 72, 41, 18); word("PHONO", 505, 38, 13, { align: "right", color: inks.soft });
  round(47, 428, 17, inks.edge, 2, inks.well); round(47, 428, playing ? 11 : 12.5, inks.edge, 1.5, playing ? inks.live : inks.cap);
  word(String(Math.round(film.music.bpm)), 505, 446, 25, { align: "right", face: "pixel" }); word("BPM", 505, 420, 13, { align: "right", color: inks.soft });
}

/** What is on the disc: its words (the artist's name in katakana, unless there are others), whether they go below, and a picture. */
export type Label = { words?: string; under?: boolean; /** A square, already as it is to be seen. */ cover?: (CanvasImageSource & { width: number }) | null; /** As dots of ink, or as it is. */ print?: "dots" | "photo" };
function label(p: Pen, film: Film, { words, under = true, cover, print = "dots" }: Label = {}) {
  const { g, ringed, round, inks } = p, { title, artist = "" } = film.music, said = words || film.kana || artist, size = (most: number, long: number) => Math.min(most, long / Math.max(5, said.length));
  round(0, 0, 93, inks.edge, 1.5, inks.well);
  if (cover) { g.save(); g.beginPath(); g.arc(0, 0, 70, 0, TAU); g.clip(); if (print === "photo") g.drawImage(cover, -70, -70, 140, 140); else { const { lit, dark } = dotted(cover); g.fillStyle = inks.dark ? inks.ink : inks.ground; if (!inks.dark) g.fillRect(-70, -70, 140, 140); g.fillStyle = inks.ink; g.fill(inks.dark ? lit : dark); } g.restore(); round(0, 0, 70, inks.edge, 1.5); ringed(said, 74, size(15, 260), 0, "kana", inks.ink, under); }
  else { round(0, 0, 47, inks.hair, 1.5); round(0, 0, 41, inks.hair, 1.5); ringed(title, 62, Math.min(20, 270 / Math.max(6, title.length)), 0, "loud", inks.ink, !under); ringed(said, 62, size(16, 200), 0, "kana", inks.soft, under); }
  round(0, 0, 7, inks.edge, 2, inks.plate);
}
const screens = new WeakMap<object, { lit: Path2D; dark: Path2D }>();
/** A picture through a screen at 45°: its light as dots, and its shadow. */
function dotted(cover: CanvasImageSource) {
  const had = screens.get(cover); if (had) return had;
  const n = 56, c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(n, n) : Object.assign(document.createElement("canvas"), { width: n, height: n }), g = c.getContext("2d") as CanvasRenderingContext2D; g.drawImage(cover, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data, light = Array.from({ length: n * n }, (_, i) => ((0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) * d[i * 4 + 3]) / 65025), all = [...light].sort((a, b) => a - b), lo = all[Math.floor(all.length * 0.04)], hi = Math.max(lo + 0.05, all[Math.floor(all.length * 0.96)]);
  const out = { lit: new Path2D(), dark: new Path2D() }, gap = 3.6 / Math.SQRT2;
  for (let j = -28; j <= 28; j++) for (let i = -28; i <= 28; i++) { if ((i + j) % 2) continue; const x = i * gap, y = j * gap; if (Math.hypot(x, y) > 72) continue; const v = Math.max(0, Math.min(1, (light[Math.min(n - 1, Math.max(0, Math.round(((y + 70) / 140) * (n - 1)))) * n + Math.min(n - 1, Math.max(0, Math.round(((x + 70) / 140) * (n - 1))))] - lo) / (hi - lo))); for (const [path, k] of [[out.lit, v], [out.dark, 1 - v]] as const) { const r = Math.sqrt(k) * 2.35; if (r > 0.35) { path.moveTo(x + r, y); path.arc(x, y, r, 0, TAU); } } }
  screens.set(cover, out); return out;
}
/** Twelve petals, one a note of the scale. Each grows with how much it has been played and opens when it sounds. */
function bloom({ g, round, line, inks }: Pen, film: Film, t: number) {
  const open = film.petals(t);
  for (let i = 0; i < 12; i++) {
    // by fifths, so that the notes of one key are together
    const k = (i * 7) % 12, { grown, up } = open[k], r = 74 + 34 * grown + 30 * up, w = 8 + 7 * grown + 5 * up, color = inks.channels[i % inks.channels.length];
    g.save(); g.rotate((i * TAU) / 12); g.beginPath(); g.moveTo(0, -50); g.bezierCurveTo(-w * 0.8, -62, -w * 1.7, -r + 16, 0, -r); g.bezierCurveTo(w * 1.7, -r + 16, w * 0.8, -62, 0, -50);
    g.fillStyle = grown || up > 0.01 ? color : inks.plate; g.fill(); g.strokeStyle = up > 0.05 ? inks.ink : inks.edge; g.lineWidth = 2; g.stroke();
    if (grown) line(0, -58, 0, -r + 14, inks.dark ? inks.ground : inks.ink, 1.5); g.restore();
  }
  round(0, 0, 47, inks.edge, 2, inks.well); round(0, 0, 38, inks.hair, 1.5); round(0, 0, 29, inks.hair, 1.5); round(-34, 0, 3, "", 0, inks.tone); round(0, 0, 7, inks.edge, 2, inks.plate);
}

export function master(p: Pen, film: Film, t: number, still: boolean, w = 536, h = 250) {
  const { g, inks, plate, word, box, fill, line } = p, s = film.music.sound, high = h > 400, X = 30, Y = 58, W = w - 60, H = high ? h - 206 : h - 134, end = w - 31;
  plate(w, h); word("MASTER", 30, 41, 21, { face: "loud" }); word("ステレオ", 163, 40, 15, { face: "kana", color: inks.soft }); word("L + R", end, 39, 14, { align: "right", color: inks.soft });
  box(X, Y, W, H, inks.edge, 2, inks.well);
  for (let i = 1; i < 8; i++) line(X + (i * W) / 8, Y + 2, X + (i * W) / 8, Y + H - 2, inks.hair, 1); line(X, Y + H / 2, X + W, Y + H / 2, inks.hair, 1);
  const wave = new Path2D(), many = 238; let from = s ? Math.floor(t * s.rate) : 0;
  if (s) { const span = Math.floor(s.rate * 0.024); for (let k = 0; k < span && !(s.left[from] <= 0 && s.left[from + 1] > 0); k++) from++; }
  for (let i = 0; i <= many; i++) { let v = 0; if (s) { const step = (s.rate * 0.022) / many, k = from + Math.floor(i * step); let sum = 0; for (let j = -6; j <= 6; j += 2) sum += (s.left[k + j] ?? 0) + (s.right[k + j] ?? 0); v = (sum / 7) * 0.95; } else v = Math.sin(i * 0.11) * film.energy(t) * 0.6; wave.lineTo(X + (i * W) / many, Y + H / 2 - Math.tanh(v) * Math.min(H * 0.45, 110)); }
  const slip = still ? 0 : film.shaken("drums", t, FILM.knock) * 5 + film.energy(t) * 1.5;
  g.save(); g.beginPath(); g.rect(X + 1, Y + 1, W - 2, H - 2); g.clip(); g.lineJoin = "round"; g.lineWidth = 2.5; g.save(); g.translate(slip * 0.7, slip); g.strokeStyle = inks.tone; g.stroke(wave); g.restore(); g.strokeStyle = inks.ink; g.stroke(wave); g.restore();
  const left = Math.max(0, film.music.seconds - t), name = film.section(t)?.name ?? "", foot = high ? h - 74 : 196, tall = high ? 17 : 13, n = high ? Math.floor((end - 50) / 8) : 36;
  [0, 1].forEach((i) => { const y = foot + i * (tall + 7), v = film.side(i, t); word(i ? "R" : "L", 30, y + tall - 2, 13, { color: inks.soft }); for (let k = 0; k < n; k++) fill(50 + k * 8, y, 5.5, tall, k < v * n ? (k > n * 0.9 ? inks.tone : inks.live) : inks.hair); });
  if (high) { word(name.toUpperCase(), 30, h - 104, 17, { max: W - 110, color: inks.soft }); word("−" + clock(left), end, h - 101, 28, { align: "right", face: "pixel" }); }
  else { word(name, end, 208, 15, { align: "right", max: 140, color: inks.soft }); word("−" + clock(left), end, 231, 21, { align: "right", face: "pixel" }); }
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
