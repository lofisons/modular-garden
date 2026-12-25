// The instruments of a film.
import { FILM, PARTS, type Film, type Part } from "../core/film.ts";
import { analog } from "./analog.ts";
import { contour, DIALS, DRUMS, face, fader, IN, keys, NAMES, row, screen, sounds, TALL, toKey, type Machine } from "./parts.ts";
import { curve, way, type Pen } from "./pen.ts";
import { sampler } from "./sampler.ts";
import { tape } from "./tape.ts";
export { HIGH, IN, NAMES, OUT, TALL, WIDE, type Machine } from "./parts.ts";

/** A pad for each sixteenth of the bar that sounds, as it is written: kick at the foot, snare in the middle, hat on top. */
function pad(p: Pen, film: Film, t: number, i: number, x: number, y: number, w: number, h: number, up: number) {
  const { inks, cap, fill } = p, b = film.beat(t), at = film.barAt(b.bar) + (i * film.bar) / 16, six = film.bar / 16, here = film.between("drums", at - six * 0.5, at + six * 0.62), live = b.bar >= 0 && Math.floor(b.share * 16) === i && t < film.end;
  let d = 0; for (const n of here) { const k = film.key(n.pitch, t, true); if (k?.note === n) d = Math.max(d, k.down); }
  const top = cap(x, y, w, h, up * (1 - d * 0.9), up, d > 0.05 ? inks.well : inks.cap, live ? inks.ink : inks.edge), k = w / 52;
  for (const n of here) { const j = row(n.pitch), hit = film.key(n.pitch, t, true)?.note === n; fill(x + 9 * k, top + (36 - j * 13) * k, 34 * k * (0.35 + 0.65 * n.force), 8 * k, hit ? inks.parts.drums : j ? inks.edge : inks.soft); }
  if (!(i % 4)) fill(x + 4 * k, top + 4 * k, 4 * k, 4 * k, inks.soft);
}
const patchbay: Machine = {
  draw(p, film, t, still, tall) {
    const { word, line, knob } = p, dial = (i: number, x: number, y: number, size: number, drop: number) => { const [key, name] = DIALS[i]; knob(x, y, size, film.control(key, t), key === "cutoff" ? sounds(film, t, key, film.level("lead", t) * 0.24) : undefined); word(name, x, y + drop, 13, { align: "center" }); };
    face(p, "LK–25", "シンセサイザー", "SINTETIZADOR DE SESIÓN", tall ? TALL : undefined);
    const faders = (h: number) => PARTS.forEach((part, i) => fader(p, 794 + i * 73, 134, h, film.control(part, t, 0.7), film.level(part, t), NAMES[part], inks(part)));
    const inks = (part: Part) => p.inks.parts[part];
    if (tall) {
      screen(p, film, t, [48, 94, 692, 400], "rosette", still); faders(320); line(48, 516, 1052, 516);
      for (let i = 0; i < 6; i++) dial(i, 100 + i * 116, 578, 90, 66); contour(p, film, t, [756, 536, 296, 104]); line(48, 664, 1052, 664);
      for (let i = 0; i < 16; i++) pad(p, film, t, i, 48 + (i % 8) * 127, 682 + Math.floor(i / 8) * 130, 115, 123, 9);
      line(0, 948, 1052, 948); keys(p, film, t, 968, 196); return;
    }
    for (let i = 0; i < 6; i++) dial(i, 91 + (i % 3) * 96, 139 + Math.floor(i / 3) * 142, 82, 59);
    contour(p, film, t, [48, 354, 278, 60]); screen(p, film, t, [349, 94, 402, 320], "rosette", still); faders(235); line(48, 434, 1052, 434);
    for (let i = 0; i < 16; i++) pad(p, film, t, i, 48 + i * 63.47, 450, 52, 60, 8);
    line(0, IN, 1052, IN); keys(p, film, t);
  },
  route(n, film, tall) {
    if (n.part !== "drums") return tall ? toKey(n, 948, 968) : toKey(n);
    const i = Math.floor(film.beat(n.at + film.bar / 48).share * 16); if (!tall) { const x = 74 + i * 63.47; return [[0, IN], [x, IN], [x, 510]]; }
    const x = 48 + (i % 8) * 127 + 57, y = i < 8 ? 673 : 808; return [[0, y], [x, y], [x, y + 10]];
  },
  near: { screen: [330, 80, 440, 350], beat: [36, 426, 540, 120], keys: [200, 500, 600, 262] },
  upright: { screen: [36, 80, 716, 430], beat: [36, 650, 1028, 310], keys: [120, 900, 860, 280] },
};

const CORDS: Record<Part, readonly [number, number]> = { lead: [103, 355], chords: [229, 859], bass: [481, 733], drums: [607, 985] };
const garden: Machine = {
  draw(p, film, t, still, tall) {
    const { inks, word, line, fill, knob } = p, b = film.beat(t), from = film.barAt(b.bar), six = film.bar / 16, now = b.bar >= 0 && t < film.end ? Math.floor(b.share * 16) : -1;
    face(p, "MG–02", "モジュラーガーデン", "JARDÍN MODULAR", tall ? TALL : undefined);
    const step = (i: number, j: number, x: number, y: number, w: number) => {
      const at = from + i * six, k0 = w / 26, n = film.between("drums", at - six * 0.5, at + six * 0.62).find((n) => row(n.pitch) === j), k = n && film.key(n.pitch, t, true), up = k && k.note === n ? k.down : 0;
      const top = p.cap(x, y, w, w + 3 * k0, 4 * k0 * (1 - up), 4 * k0, inks.cap, now === i ? inks.ink : inks.edge, 1.7); if (n) { const s = (7 + 12 * n.force + 4 * up) * k0; fill(x + w / 2 - s / 2, top + 12.5 * k0 - s / 2, s, s, up > 0.02 ? inks.parts.drums : inks.soft); }
    };
    const beat = (x: number) => { word(`${String(Math.max(0, now) + 1).padStart(2, "0")}/16`, x, tall ? 542 : 109, 18, { align: "right", face: "pixel", color: inks.soft }); };
    const filter = (x: number, y: number, box: readonly [number, number, number, number]) => { knob(x, y, 66, film.control("cutoff", t), sounds(film, t, "cutoff", film.level("lead", t) * 0.24)); knob(x + 74, y, 66, film.control("q", t)); word("CORTE", x, y + 52, 12, { align: "center", color: inks.soft }); word("RESON.", x + 74, y + 52, 12, { align: "center", color: inks.soft }); contour(p, film, t, box); };
    const mix = (h: number) => { word("MEZCLA", 768, 108, 14); PARTS.forEach((part, i) => fader(p, 794 + i * 73, 146, h, film.control(part, t, 0.7), film.level(part, t), NAMES[part], inks.parts[part])); };
    if (tall) {
      screen(p, film, t, [48, 94, 692, 400], "flower", still); mix(206); filter(800, 438, [920, 400, 132, 78]); line(48, 516, 1052, 516);
      word("RITMO", 48, 541, 14); beat(1052); DRUMS.forEach((_, j) => { word(["BD", "SD", "HH"][j], 48, 588 + j * 62, 14, { color: inks.soft }); for (let i = 0; i < 16; i++) step(i, j, 88 + i * 60.6, 556 + j * 62, 50); });
      line(48, 754, 1052, 754); cords(p, film, t, still, 806); line(0, 946, 1052, 946); keys(p, film, t, 968, 196); return;
    }
    word("RITMO", 48, 108, 14); beat(320); const half = b.share < 0.5 ? 0 : 8;
    DRUMS.forEach((_, j) => { word(["BD", "SD", "HH"][j], 48, 142 + j * 36, 13, { color: inks.soft }); for (let i = 0; i < 8; i++) step(half + i, j, 80 + i * 30.3, 124 + j * 36, 26); });
    line(28, 244, 326, 244); word("FILTRO", 48, 272, 14); filter(82, 322, [203, 284, 120, 78]);
    line(342, 88, 342, 380); line(748, 88, 748, 380); screen(p, film, t, [362, 90, 366, 290], "flower", still); mix(196);
    line(48, 394, 1052, 394); cords(p, film, t, still, 444); line(0, IN, 1052, IN); keys(p, film, t);
  },
  route(n, film, tall) {
    if (n.part !== "drums") return tall ? toKey(n, 946, 968) : toKey(n);
    const all = Math.floor(film.beat(n.at + film.bar / 48).share * 16), j = row(n.pitch); if (tall) { const x = 88 + all * 60.6 + 25; return [[0, 745], [x, 745], [x, 612 + j * 62]]; }
    const x = 93 + (all % 8) * 30.3; return [[0, IN], [25, IN], [25, 244], [x, 244], [x, 153 + j * 36]];
  },
  near: { screen: [340, 78, 410, 320], beat: [30, 76, 312, 196], keys: [200, 500, 600, 262], leads: [30, 300, 1040, 330] },
  upright: { screen: [36, 80, 716, 430], beat: [36, 506, 1028, 260], keys: [120, 900, 860, 280], leads: [36, 740, 1028, 220] },
};
/** Each part goes through its own cable, and shakes it. */
function cords(p: Pen, film: Film, t: number, still: boolean, y: number) {
  const { inks, word, round, vein } = p, jack = (x: number, name: string) => { word(name, x, y - 25, 13, { align: "center" }); round(x, y, 14, inks.edge, 2, inks.cap); round(x, y, 8, inks.edge, 1.5, inks.well); };
  for (const part of PARTS) { jack(CORDS[part][0], NAMES[part]); jack(CORDS[part][1], { lead: "FILTRO", chords: "SALA", bass: "SUB", drums: "SALIDA" }[part]); }
  for (const part of ["chords", "drums", "bass", "lead"] as const) {
    const [a, z] = CORDS[part], move = still ? 0 : film.shaken(part, t, FILM.sway), sag = (y > 700 ? 92 : 64) + Math.abs(z - a) * 0.055 + move * 7, w = way(curve([a, y], [a + move * 9, y + sag], [z + move * 9, y + sag], [z, y])), color = inks.parts[part];
    vein(w, 0, w.long, 7.5, 2.25, color, still ? [] : film.between(part, t - 0.6, t).map((n) => ({ at: (t - n.at) * (w.long / 0.32), force: n.force })));
    for (const x of [a, z]) { round(x, y, 10, inks.edge, 2, color); round(x, y, 4, inks.edge, 1.5, inks.well); }
  }
}
export const MACHINES = { patchbay, tape, sampler, analog, garden } as const;
export type MachineId = keyof typeof MACHINES;
