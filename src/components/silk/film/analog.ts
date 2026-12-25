// A modular that is played by the song: an oscillator is the bass, the other
// the melody, and the screen is the interval between them.
import { after, FILM, rise, type Film, type Part, type Played } from "../core/film.ts";
import { contour, dots, face, IN, knobs, row, sounds, TALL, type Machine } from "./parts.ts";
import { curve, way, type Pen } from "./pen.ts";

const TAU = Math.PI * 2, /** Where each thing is, lying or upright. */
  LAID = { osc: [[48, 108, 226, 104], [48, 268, 226, 104]], scope: [316, 92, 468, 300], ring: [938, 260, 1], beat: [830, 108], row: 462, foot: [610, 122] }, STOOD = { osc: [[48, 556, 490, 136], [562, 556, 490, 136]], scope: [48, 94, 640, 420], ring: [880, 310, 1.42], beat: [712, 108], row: 762, foot: [946, 204] };
type Set = typeof LAID;
/** What each interval is, as two whole numbers: what a scope draws of it. */
const RATIO = [[1, 1], [16, 15], [9, 8], [6, 5], [5, 4], [4, 3], [7, 5], [3, 2], [8, 5], [5, 3], [7, 4], [15, 8]] as const;
const last = (film: Film, part: Part, t: number): [now: Played | undefined, was: Played | undefined] => { const l = film.by[part], i = after(l, t) - 1; return [l[i], l[i - 1]]; };
const NOTE = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"], said = (n?: Played) => (n ? NOTE[n.pitch % 12] + (Math.floor(n.pitch / 12) - 1) : "—");

function oscillator(p: Pen, film: Film, t: number, part: Part, name: string, [X, y, W, H]: number[], still: boolean) {
  const { g, inks, box, word, fill, line } = p, [n] = last(film, part, t), v = film.level(part, t), many = n ? 1.5 * 2 ** (((n.pitch % 24) - 6) / 12) : 1, turn = still ? 0 : film.spent(t) * 5, q = new Path2D();
  fill(X, y - 11, 10, 12, inks.parts[part]); word(name, X + 18, y, 15); word(said(n), X + W, y + 1, 19, { align: "right", face: "pixel", color: inks.soft }); box(X, y + 12, W, H, inks.edge, 2, inks.well);
  for (let i = 1; i < 6; i++) line(X + (i * W) / 6, y + 13, X + (i * W) / 6, y + H + 11, inks.hair, 1); line(X + 1, y + 12 + H / 2, X + W - 1, y + 12 + H / 2, inks.hair, 1);
  for (let i = 0; i <= 160; i++) { const a = (i / 160) * many * (W > 400 ? 2 : 1) * TAU + turn, s = part === "bass" ? Math.sin(a) + 0.22 * Math.sin(a * 2) : (2 / Math.PI) * Math.asin(Math.sin(a)); q.lineTo(X + 2 + (i / 160) * (W - 4), y + 12 + H / 2 - s * (H / 104) * (7 + 34 * v)); }
  g.save(); g.lineJoin = "round"; g.lineWidth = 2.5; if (!still && v > 0.03) { g.save(); g.translate(2 * v, 3 * v); g.strokeStyle = inks.parts[part]; g.stroke(q); g.restore(); } g.strokeStyle = inks.ink; g.stroke(q); g.restore();
}
/** Two sounds, one across and one up: it closes as many times as their interval says. */
function scope(p: Pen, film: Film, t: number, [X, Y, W, H]: number[], still: boolean) {
  const { g, inks, box, line, word } = p, cx = X + W / 2, cy = Y + H / 2, [low] = last(film, "bass", t), [high, was] = last(film, "lead", t), base = low?.pitch ?? 0, of = (n?: Played) => RATIO[n ? (((n.pitch - base) % 12) + 12) % 12 : 0], [a, b] = of(high), [c, d] = of(was), k = high && !still ? rise(t - high.at, { omega: 9, zeta: 0.8 }) : 1, e = 0.5 + 0.5 * film.energy(t), late = still ? 1 : 4;
  box(X, Y, W, H, inks.edge, 3, inks.well); dots(p, film, t, [X, Y, W, H], still);
  line(cx, Y + 3, cx, Y + H - 3, inks.hair, 1.5); line(X + 3, cy, X + W - 3, cy, inks.hair, 1.5);
  g.save(); g.beginPath(); g.rect(X + 2, Y + 2, W - 4, H - 4); g.clip(); g.lineJoin = "round";
  for (let j = late - 1; j >= 0; j--) { const turn = 0.6 + (still ? 0 : film.spent(t) * 0.9) - j * 0.06 * e, xy = (n: number, m: number, u: number) => [Math.sin(n * u + turn), Math.sin(m * u)]; g.beginPath(); for (let i = 0; i <= 900; i++) { const u = (i / 900) * TAU, q = xy(a, b, u), w = k < 1 ? xy(c, d, u) : q; g.lineTo(cx + (w[0] + (q[0] - w[0]) * k) * W * 0.4 * e, cy + (w[1] + (q[1] - w[1]) * k) * H * 0.4 * e); } g.strokeStyle = j ? inks.tone : inks.ink; g.globalAlpha = j ? 0.62 - j * 0.14 : 1; g.lineWidth = j ? 1.4 : 2.4; g.stroke(); }
  g.restore(); const tag = `${a}:${b}`; p.fill(X + 9, Y + 9, 22 + tag.length * 13, 27, inks.well); word(tag, X + 14, Y + 30, 22, { face: "pixel" }); p.fill(X + W - 62, Y + 9, 52, 24, inks.well); word("X / Y", X + W - 14, Y + 28, 14, { align: "right", color: inks.soft });
}
const RINGS = [104, 82, 60];
const spot = ([x, y, k]: number[], i: number, j: number) => { const a = (i / 16) * TAU - Math.PI / 2; return [x + Math.cos(a) * RINGS[j] * k, y + Math.sin(a) * RINGS[j] * k] as const; };
/** The bar, set round: the kick outside, the snare, and the hat within. */
function orbit(p: Pen, film: Film, t: number, { ring, beat }: Set) {
  const { inks, round, line, word } = p, [cx, cy, z] = ring, b = film.beat(t), from = film.barAt(b.bar), six = film.bar / 16, on = b.bar >= 0 && t < film.end, now = Math.floor(b.share * 16);
  word("RITMO", beat[0], beat[1], 15); word(`${String(on ? now + 1 : 1).padStart(2, "0")}/16`, 1052, beat[1] + 1, 18, { align: "right", face: "pixel", color: inks.soft });
  for (const r of RINGS) round(cx, cy, r * z, inks.hair, 1.5);
  if (on) { const a = b.share * TAU - Math.PI / 2; line(cx + Math.cos(a) * 24 * z, cy + Math.sin(a) * 24 * z, cx + Math.cos(a) * 112 * z, cy + Math.sin(a) * 112 * z, inks.tone, 3); }
  RINGS.forEach((_, j) => { for (let i = 0; i < 16; i++) { const at = from + i * six, n = film.between("drums", at - six * 0.5, at + six * 0.62).find((n) => row(n.pitch) === j), k = n && film.key(n.pitch, t, true), up = k && k.note === n ? Math.max(0, k.down) : 0, [x, y] = spot(ring, i, j); if (n) round(x, y, (4 + 5 * n.force + 5 * up) * Math.sqrt(z), up > 0.02 ? inks.ink : inks.edge, 2, up > 0.02 ? inks.parts.drums : inks.cap); else round(x, y, 2, "", 0, inks.edge); } });
  round(cx, cy, 22 * z, inks.edge, 2, inks.cap); word(String(on ? (b.bar % 99) + 1 : 1), cx, cy + 8 * z, 22 * z, { align: "center", face: "pixel" });
}
const SOCKETS = ["OSC A", "OSC B", "S & H", "X", "Y", "FM", "VCF", "VCA", "RELOJ", "PUERTA"], at = (i: number) => 98 + i * 100.5, CORDS: Record<Part, readonly [number, number]> = { bass: [0, 3], lead: [1, 4], chords: [2, 6], drums: [9, 8] };

export const analog: Machine = {
  draw(p, film, t, still, tall) {
    const set: Set = tall ? STOOD : LAID, SOCKET = set.row, [top, high] = set.foot, { g, inks, word, line, box, fill, round, vein } = p;
    face(p, "MG–01", "モジュラーシンセ", "JARDÍN MODULAR", tall ? TALL : undefined);
    oscillator(p, film, t, "bass", "OSC A", set.osc[0], still); oscillator(p, film, t, "lead", "OSC B", set.osc[1], still);
    if (tall) line(48, 530, 1052, 530); else { line(295, 90, 295, 394); line(806, 90, 806, 394); } scope(p, film, t, set.scope, still); orbit(p, film, t, set);
    line(48, SOCKET - 52, 1052, SOCKET - 52);
    SOCKETS.forEach((s, i) => { word(s, at(i), SOCKET - 28, 13, { align: "center" }); round(at(i), SOCKET, 14, inks.edge, 2, inks.cap); round(at(i), SOCKET, 8, inks.edge, 1.5, inks.well); });
    for (const part of ["lead", "bass", "chords", "drums"] as const) {
      const [i, j] = CORDS[part], a = at(i), z = at(j), move = still ? 0 : film.shaken(part, t, FILM.sway), sag = (tall ? 84 : 58) + Math.abs(z - a) * 0.1 + move * 7, w = way(curve([a, SOCKET], [a + move * 9, SOCKET + sag], [z + move * 9, SOCKET + sag], [z, SOCKET])), color = inks.parts[part];
      vein(w, 0, w.long, 7.5, 2.25, color, still ? [] : film.between(part, t - 0.6, t).map((n) => ({ at: (t - n.at) * (w.long / 0.32), force: n.force }))); for (const x of [a, z]) { round(x, SOCKET, 10, inks.edge, 2, color); round(x, SOCKET, 4, inks.edge, 1.5, inks.well); }
    }
    line(48, top - 28, 1052, top - 28);
    // the melody, held a note at a time
    const list = film.between("lead", t - 60, t).slice(-9), v = (n: Played) => top + high + 2 - Math.max(0, Math.min(1, (n.pitch - 48) / 42)) * (high - 34); word("RETENER", 48, top, 15); box(48, top + 16, 226, high, inks.edge, 2, inks.well); const step = 222 / 9;
    list.forEach((n, i) => { const x = 50 + (i + 9 - list.length) * step, y = v(n), end = i === list.length - 1; if (i) line(x, v(list[i - 1]), x, y, inks.edge, 2); line(x, y, x + step, y, end ? inks.parts.lead : inks.ink, end ? 5 : 3); });
    line(295, top - 14, 295, top + high + 18); word("FILTRO", 316, top, 15); knobs(p, 354, top + 58, 76, [[film.control("cutoff", t), "CORTE", sounds(film, t, "cutoff", film.level("lead", t) * 0.24)], [film.control("q", t), "RESON."]]);
    if (tall) knobs(p, 354, top + 164, 76, [[film.control("attack", t), "ATAQUE"], [film.control("release", t), "SUELTA"]]);
    word("ENVOLVENTE", 520, top, 15); contour(p, film, t, [520, top + 16, 264, high]); line(806, top - 14, 806, top + high + 18);
    // what each blow leaves behind, fainter every time
    word("ECO", 830, top, 15); word("3/16", 1052, top + 1, 18, { align: "right", face: "pixel", color: inks.soft }); box(830, top + 16, 222, high, inks.edge, 2, inks.well); const six = film.bar / 16;
    for (let i = 0; i < 9; i++) { const e = film.level("drums", t - i * six * 3 * 0.34) * 0.8 ** i, h = 2 + (high * 0.41) * e; fill(846 + i * 22.6, top + 16 + high / 2 - h, 9, h * 2, i ? (e > 0.05 ? inks.ink : inks.edge) : inks.parts.drums); }
    g.lineWidth = 2;
  },
  route(n, film, tall) {
    const set: Set = tall ? STOOD : LAID, spotted = () => spot(set.ring, Math.floor(film.beat(n.at + film.bar / 48).share * 16) % 16, row(n.pitch)); if (tall) {
      if (n.part === "bass") return [[0, 536], [293, 536], [293, 568]]; if (n.part === "lead") return [[0, 536], [807, 536], [807, 568]]; if (n.part === "chords") return [[0, 522], [368, 522], [368, 514]];
      const [x, y] = spotted(); return [[0, 522], [x, 522], [x, y]];
    }
    if (n.part === "bass") return [[0, IN], [36, IN], [36, 172], [48, 172]];
    if (n.part === "lead") return [[0, IN], [36, IN], [36, 332], [48, 332]];
    if (n.part === "chords") return [[0, IN], [36, IN], [36, 402], [550, 402], [550, 392]];
    const [x, y] = spotted(); return [[0, IN], [36, IN], [36, 402], [x, 402], [x, y]];
  },
  near: { screen: [300, 78, 500, 330], beat: [812, 78, 256, 330], keys: [36, 588, 760, 172], leads: [30, 400, 1040, 190] },
  upright: { screen: [36, 80, 664, 446], beat: [700, 80, 364, 446], keys: [36, 540, 1028, 176], leads: [36, 700, 1028, 230] },
};
