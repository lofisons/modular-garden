import { tr } from "./language";
import {
  keyboard,
  knob,
  envelopePoints,
  levelShare,
} from "./components/lofisounds/core/geometry";
import { disc } from "./components/lofisounds/core/disc";
import { sand } from "./components/lofisounds/core/scope";
import { Flora, lattice } from "./flora";
import { note, notes, type Patch } from "./music";
import type { Played, Rack } from "./engine";
import { cellAt } from "./score";
import { empty, chordAt, gainFor, names } from "./roots";
import { duration, lengthOf, type Book } from "./project";
import type { Player } from "./player";
import type { Print } from "./Prints";
import * as feast from "./feast";

type Box = [number, number, number];
export type Layout = "16:9" | "1:1" | "9:16";
type LayoutSpec = {
  w: number;
  h: number;
  left: number;
  rail: number;
  deck: Box;
  meter: Box;
  synth: Box;
};
export const layouts: Record<Layout, LayoutSpec> = {
  "16:9": {
    w: 1920,
    h: 1080,
    left: 70,
    rail: 162,
    deck: [70, 220, 1],
    meter: [70, 750, 1],
    synth: [750, 220, 1],
  },
  "1:1": {
    w: 1440,
    h: 1440,
    left: 154,
    rail: 146,
    deck: [154, 187, 0.75],
    meter: [642, 217, 1.2],
    synth: [154, 575, 1.029],
  },
  "9:16": {
    w: 1080,
    h: 1920,
    left: 62,
    rail: 154,
    deck: [230, 202, 1.155],
    meter: [230, 840, 1.155],
    synth: [62, 1196, 0.869],
  },
};
// Native dimensions keep the keyboard and the hardware proportional at every aspect ratio.
export type RoomState = {
  book: Book;
  patch: Patch;
  tick: number;
  scene: number;
  player: Player;
  print: Print;
  layout: Layout;
  still: boolean;
};
const turn = Math.PI * 2;
const plain = empty();
const keys = keyboard(48, 2);
const rings = disc(396);
const numeral = (v: number) => String(v).padStart(2, "0");
const time = (t: number) =>
  Math.floor(t / 60) + ":" + numeral(Math.floor(t % 60));
const db = (v: number) => 20 * Math.log10(Math.max(1e-6, v));
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const display = '"Dela Gothic One",sans-serif',
  type = '"Geist Mono Variable","Geist Mono",monospace',
  pixel = '"Geist Pixel",monospace';
function grain(g: CanvasRenderingContext2D, ink: string, paper: string) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 384;
  const c = tile.getContext("2d")!;
  const rng = sand(7331);
  for (const [hue, alpha] of [
    [ink, 0.16],
    [paper, 0.22],
  ] as const) {
    c.fillStyle = hue;
    for (let i = 0; i < 47000; i++) {
      const x = Math.floor(rng() * 384),
        y = Math.floor(rng() * 384);
      c.globalAlpha = alpha * (0.24 + 0.76 * rng());
      c.fillRect(x, y, rng() > 0.96 ? 2 : 1, 1);
    }
  }
  return g.createPattern(tile, "repeat")!;
}
export function createRoom(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d", { alpha: false })!;
  const flora = new Flora();
  let colors: string[] | undefined;
  let paper = "",
    ink = "",
    orange = "",
    blue = "",
    pink = "",
    green = "",
    peach = "";
  let texture: CanvasPattern | undefined;
  /** Only in December. */
  let night: feast.Night | undefined;
  let lastEngine: Rack | undefined;
  let meter: ReturnType<Rack["meters"]> | undefined;
  function line(
    x: number,
    y: number,
    a: number,
    b: number,
    width = 1.5,
    color = ink,
  ) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(a, b);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    fill = "",
    stroke = ink,
    lineWidth = 1.6,
  ) {
    if (fill) {
      g.fillStyle = fill;
      g.fillRect(x, y, w, h);
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = lineWidth;
      g.strokeRect(x, y, w, h);
    }
  }
  function dot(
    x: number,
    y: number,
    r: number,
    fill = "",
    stroke = ink,
    width = 1.6,
  ) {
    g.beginPath();
    g.arc(x, y, r, 0, turn);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.stroke();
    }
  }
  function label(
    s: string,
    x: number,
    y: number,
    size = 15,
    align: CanvasTextAlign = "left",
    font = type,
    color = ink,
    maxWidth = 9999,
  ) {
    g.fillStyle = color;
    g.textAlign = align;
    g.font = (font === type ? "600 " : "400 ") + size + "px " + font;
    if (g.measureText(s).width > maxWidth) {
      g.font =
        (font === type ? "600 " : "400 ") +
        Math.max(12, (size * maxWidth) / g.measureText(s).width) +
        "px " +
        font;
    }
    g.fillText(s, x, y, maxWidth);
  }
  function screw(x: number, y: number) {
    dot(x, y, 5);
    line(x - 3, y + 3, x + 3, y - 3, 1.3);
  }
  function chassis(w: number, h: number) {
    box(0, 0, w, h, paper, ink, 2.8);
    for (const x of [15, w - 15]) for (const y of [15, h - 15]) screw(x, y);
    if (night) feast.drift(g, night, w);
  }
  function cable(
    x: number,
    y: number,
    a: number,
    b: number,
    color: string,
    depth: number,
    orient = "hang",
  ) {
    const path = new Path2D();
    path.moveTo(x, y);
    if (orient === "hang") path.bezierCurveTo(x, y + depth, a, y + depth, a, b);
    if (orient === "side") path.bezierCurveTo(x + depth, y, a - depth, b, a, b);
    if (orient === "down") path.bezierCurveTo(x, y + depth, a, b - depth, a, b);
    g.lineCap = "round";
    g.strokeStyle = ink;
    g.lineWidth = 12;
    g.stroke(path);
    g.strokeStyle = color;
    g.lineWidth = 8;
    g.stroke(path);
    g.lineCap = "butt";
  }
  function plug(x: number, y: number, angle: number) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    box(0, -11, 30, 22, paper, ink, 2);
    box(25, -8, 10, 16, paper);
    for (let i = 6; i < 23; i += 3) line(i, -8, i, 8, 1.4);
    g.restore();
  }
  function placed([x, y, s]: Box, fn: () => void) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    fn();
    g.restore();
  }
  function dial(x: number, y: number, size: number, f: number) {
    const k = knob(size, f),
      { c, r } = k.ring;
    g.save();
    g.translate(x - c, y - c);
    g.lineWidth = 2.4;
    g.strokeStyle = ink;
    if (k.travel) g.stroke(new Path2D(k.travel));
    for (const tick of k.ticks)
      line(...tick.from, ...tick.to, tick.long ? 1.8 : k.tick);
    dot(c + k.shadow, c + k.shadow, r, ink);
    dot(c, c, r, paper);
    g.globalAlpha = 0.32;
    g.fillStyle = blue;
    g.fill(new Path2D(k.shade));
    g.globalAlpha = 1;
    line(...k.needle.from, ...k.needle.to, k.needleW);
    g.restore();
  }
  function top(state: RoomState, spec: LayoutSpec) {
    const { book, player, scene, patch: p } = state;
    const { left: x, w, rail: y } = spec;
    const song = scene >= 0;
    const len = song ? duration(book.scenes) : (lengthOf(p) * 240) / p.bpm;
    const now = song
      ? player.looping
        ? player.elapsed() % len
        : Math.min(player.elapsed(), len)
      : ((player.position() % (lengthOf(p) * 16)) * 15) / p.bpm;
    const start = x + 92,
      end = w - x - 92;
    label(
      book.title.trim() || "Modular Garden",
      x,
      y - 46,
      Math.min(w / 17, 77),
      "left",
      display,
      ink,
      w - x * 2 - 365,
    );
    label("lofisons", w - x, y - 94, 29, "right", display);
    label(
      song
        ? numeral(scene + 1) + " / " + book.scenes[scene].title
        : night
          ? tr("FELICES FIESTAS   /   LIVE")
          : "MODULAR GARDEN   /   LIVE",
      w - x,
      y - 46,
      20,
      "right",
      type,
      ink,
      330,
    );
    label(time(now), x, y + 7, 21, "left", pixel);
    label(time(len), w - x, y + 7, 21, "right", pixel);
    const head = start + clamp(now / len) * (end - start);
    line(start, y, end, y, 1.5);
    line(start, y, head, y, 4);
    if (song) {
      let at = 0;
      for (const s of book.scenes.slice(0, -1)) {
        at += duration([s]);
        const pos = start + ((end - start) * at) / len;
        line(pos, y - 8, pos, y + 8, 2);
      }
    }
    if (night) feast.star(g, head, y - 1, 17, peach, ink, 2);
    else box(head - 5, y - 10, 10, 20, paper, ink, 2);
    return now / len;
  }

  function deck(state: RoomState, share: number, voices: Played[]) {
    const { player, still, patch: p } = state;
    const moving = player.timer !== undefined;
    chassis(536, 480);
    label("MG", 31, 44, 22, "left", display);
    label("01", 81, 44, 16);
    label("BLOOM", 391, 37, 15, "center");
    const step = player.position();
    g.save();
    g.translate(219, 237);
    dot(0, 0, 205, paper, ink, 2.5);
    for (let i = 0; i < 120; i++) {
      const a = (i * turn) / 120;
      line(
        201 * Math.cos(a),
        201 * Math.sin(a),
        204 * Math.cos(a),
        204 * Math.sin(a),
        i % 5 ? 1 : 2,
      );
    }
    // A pressed flower, cut from the same seed as the instrument. A turn lasts four bars.
    if (moving && !still) g.rotate((turn * (step % 64)) / 64);
    dot(0, 0, 193, ink);
    const accents = [blue, pink, peach, green];
    if (night) feast.poinsettia(g, night);
    for (let i = night ? 16 : 0; i < 16; i++) {
      g.save();
      g.rotate((i * turn) / 16);
      const index = (i + p.seed) % 4;
      const lit = voices.some(
        (v) => v.id !== 3 && v.n % 12 === Math.round((i * 12) / 16) % 12,
      );
      const r = lit ? 152 : 135 + ((p.seed + i * 5) % 13);
      const shape = new Path2D();
      shape.moveTo(0, -55);
      shape.bezierCurveTo(-12, -74, -47, -r + 20, -10, -r);
      shape.bezierCurveTo(3, -r - 12, 20, -r - 1, 22, -r + 18);
      shape.bezierCurveTo(26, -r + 49, 6, -73, 0, -55);
      g.fillStyle = lit ? orange : accents[index];
      g.globalAlpha = i % 2 ? 0.81 : 0.96;
      g.fill(shape);
      g.globalAlpha = 1;
      g.strokeStyle = ink;
      g.lineWidth = 1.7;
      g.stroke(shape);
      line(0, -66, 0, -r + 12, 1.5);
      if (i % 2) dot(0, -r + 12, 3, ink, "");
      g.restore();
    }
    for (let r = 79; r <= 192; r += 5) {
      g.globalAlpha = r < 150 ? 0.21 : 0.35;
      dot(0, 0, r, "", paper, 0.7);
    }
    g.globalAlpha = 1;
    for (let k = 0; k < 2; k++) {
      g.save();
      g.rotate(Math.PI * k);
      const wide = k > 0 && !night;
      const text = !k
        ? "MODULAR GARDEN"
        : night
          ? tr("FELIZ NAVIDAD")
          : "モジュラーガーデン";
      const width = wide ? 0.157 : 0.105;
      for (let i = 0; i < text.length; i++) {
        g.save();
        g.rotate((i - (text.length - 1) / 2) * width);
        label(text[i], 0, -161, wide ? 22 : 20, "center", display, paper);
        g.restore();
      }
      dot(-168, 0, 5, orange, paper, 1.5);
      g.restore();
    }
    dot(0, 0, 76, paper, ink, 2);
    for (const { r, weight } of rings.rings)
      dot(0, 0, r, "", ink, weight === "outline" ? 2 : 1);
    if (night) feast.star(g, 0, 0, 40, peach, ink, 2);
    dot(0, 0, 8, ink);
    g.restore();
    // The pivot stays fixed. The stylus travels the record instead of sliding across its centre.
    const angle = moving ? 0.411 + share * 0.347 : 0.085;
    const pivot = [457, 98] as const;
    dot(...pivot, 38, paper, ink, 2);
    dot(...pivot, 33);
    dot(...pivot, 19, ink);
    g.save();
    g.translate(...pivot);
    g.rotate(angle);
    box(-6, -48, 12, 337, paper, ink, 2);
    box(-17, -61, 34, 31, paper, ink, 2);
    for (let j = -57; j < -30; j += 4) line(-15, j, 15, j, 1);
    dot(0, 0, 13, paper, ink, 2.3);
    dot(0, 0, 7, ink);
    box(-13, 275, 26, 42, paper, ink, 2);
    box(-7, 299, 14, 12, orange);
    g.restore();
    label("BPM", 481, 332, 14, "center");
    line(481, 344, 481, 432, 2);
    for (let i = 0; i < 11; i++)
      line(489, 344 + 8.8 * i, i % 5 ? 495 : 501, 344 + 8.8 * i, 1);
    const pos = 432 - (88 * (p.bpm - 48)) / 132;
    box(468, pos - 6, 26, 12, paper, ink, 2);
    line(469, pos, 493, pos, 2);
    label(String(p.bpm), 481, 454, 16, "center", pixel);
    dot(50, 425, 18);
    dot(50, 425, 13, moving ? orange : paper);
    box(76, 421, 9, 9, moving ? orange : ink);
    label(moving ? "ON" : "OFF", 92, 432, 14);
  }
  function master(state: RoomState) {
    chassis(536, 250);
    const { player, patch: p, tick } = state;
    label("MASTER", 29, 41, 24, "left", display);
    label("ステレオ", 181, 41, 16, "left", display);
    label("L + R", 507, 41, 17, "right");
    box(30, 61, 476, 116);
    g.globalAlpha = 0.22;
    for (let i = 34; i < 506; i += 9)
      for (let j = 65; j < 177; j += 9) box(i, j, 1.4, 1.4, ink, "");
    g.globalAlpha = 1;
    flora.scope(g, 31, 62, 474, 114, ink, orange, 2.5);
    label(
      (flora.rms > 0.0001 ? db(flora.rms).toFixed(1) : "−∞") + " dB",
      497,
      167,
      15,
      "right",
      pixel,
    );
    const on = player.timer !== undefined;
    for (let i = 0; i < 3; i++) {
      box(30 + i * 52, 194, 52, 32, i === 1 ? ink : paper, ink, 2);
      if (i === 1) {
        if (on) {
          box(103, 203, 4, 15, paper, "");
          box(111, 203, 4, 15, paper, "");
        } else box(101, 203, 14, 14, paper, "");
      } else {
        const x = 56 + 52 * i,
          dir = i - 1;
        g.beginPath();
        g.moveTo(x - dir * 7, 202);
        g.lineTo(x + dir * 5, 210);
        g.lineTo(x - dir * 7, 218);
        g.closePath();
        g.fillStyle = ink;
        g.fill();
        line(x + dir * 7, 202, x + dir * 7, 218, 3);
      }
    }
    for (let i = 0; i < 16; i++)
      box(
        212 + 6 * i,
        203,
        3,
        15,
        i < (on ? (Math.max(tick, 0) % 16) + 1 : 0) ? orange : ink,
        "",
      );
    const chord =
      player.engine?.chord ?? chordAt(p.garden ?? plain, Math.max(0, tick));
    label(
      chord?.name ?? notes[p.root] + " / " + tr(p.scale).toUpperCase(),
      328,
      216,
      16,
      "left",
      type,
      ink,
      115,
    );
    dial(481, 210, 50, p.volume / 100);
  }
  function drums(p: Patch, voices: Played[], tick: number) {
    const row = p.garden?.tracks[3] ?? plain.tracks[3],
      kit = p.kit;
    const count = kit ? kit.size : 8;
    const current = cellAt(
      { ...row, size: count },
      Math.floor(Math.max(0, tick) / (kit ? 1 : row.division)),
    );
    const base = Math.floor(current / 8) * 8;
    label("RHYTHM", 48, 110);
    label(
      numeral(current + 1) + " / " + numeral(count),
      314,
      110,
      16,
      "right",
      pixel,
    );
    for (let i = 0; i < 3; i++) {
      const y = 131 + 36 * i;
      const color = [orange, pink, blue][i];
      label(["BD", "SD", "HH"][i], 48, y + 18, 14);
      for (let j = 0; j < 8 && j + base < count; j++) {
        const step = base + j;
        const on = kit ? kit.rows[i]?.steps[step] : p.drums[i] & (1 << step);
        const hit =
          tick >= 0 &&
          current === step &&
          voices.some((e) => e.id === 3 && e.n === i);
        box(80 + j * 30, y, 25, 26, hit ? ink : on ? color : paper, ink, 1.45);
        if (tick >= 0 && current === step)
          box(85 + j * 30, y + 20, 15, 3, hit ? paper : ink, "");
      }
    }
    line(48, 244, 314, 244, 1);
  }
  function contour(p: Patch, player: Player) {
    label("VCF", 48, 273);
    label("ADSR", 169, 273);
    dial(
      73,
      315,
      56,
      Math.log10((player.engine?.cutoff ?? p.cutoff) / 100) / 2,
    );
    dial(132, 315, 52, (p.q - 0.1) / 11.9);
    label("FREQ", 73, 363, 13, "center");
    label("RES", 132, 363, 13, "center");
    const pts = envelopePoints(p.env);
    const x = 173,
      y = 284,
      w = 142,
      h = 71;
    box(x, y, w, h);
    const path = new Path2D();
    const positions = pts.map(
      (pt) =>
        [
          x + 6 + (pt.x * (w - 14)) / pts.at(-1)!.x,
          y + h - 8 - pt.y * (h - 16),
        ] as const,
    );
    for (const pos of positions) path.lineTo(...pos);
    g.fillStyle = peach;
    g.globalAlpha = 0.5;
    g.fill(path);
    g.globalAlpha = 1;
    g.strokeStyle = ink;
    g.lineWidth = 2;
    g.stroke(path);
    for (const [i, [a, b]] of positions.entries())
      if (i) box(a - 3.5, b - 3.5, 7, 7, i === 3 ? ink : paper, ink, 1.8);
  }
  function mixer(p: Patch, levels: number[]) {
    label("MIXER", 770, 110);
    label("5 CH", 1050, 110, 15, "right");
    [orange, pink, blue, green, peach].forEach((c, i) => {
      const x = 783 + i * 58,
        y = 145,
        h = 187;
      line(x - 12, 128, x + 25, 128, 5, c);
      line(x, y, x, y + h, 2);
      for (let k = 0; k < 11; k++)
        line(
          x - 13,
          y + (k * h) / 10,
          x - (k % 5 ? 9 : 6),
          y + (k * h) / 10,
          1.1,
        );
      const f = y + h * (1 - (p.levels[i] ?? 46) / 100);
      const active = gainFor(p.garden ?? plain, i);
      box(x - 12, f - 7, 24, 14, active ? paper : ink, ink, 2);
      line(x - 11, f, x + 11, f, 2, active ? ink : paper);
      const v = levelShare(db(levels[i] ?? 0));
      for (let k = 1; k <= 28; k++) {
        g.globalAlpha = k <= v * 28 ? 1 : 0.18;
        box(x + 19, 332 - k * 6.7, 9, 4.7, k > 25 ? orange : ink, "");
      }
      g.globalAlpha = 1;
      label(tr(names[i]).toUpperCase(), x + 5, 362, 13, "center");
    });
  }

  function patchbay(p: Patch) {
    const source = [95, 225, 485, 745],
      dest = [355, 1005, 615, 875];
    const cords = [orange, blue, pink, green];
    function jack(x: number, t: string, active: boolean) {
      label(t, x, 418, 15, "center");
      dot(x, 443, 14, paper, ink, 2);
      dot(x, 443, 10, active ? paper : ink);
    }
    source.forEach((x, i) =>
      jack(x, ["VCO A", "VCO B", "SUB", "BEAT"][i], p.routes[i] >= 0),
    );
    dest.forEach((x, j) =>
      jack(x, ["VCF", "ECHO", "ROOM", "OUT"][j], p.routes.includes(j)),
    );
    p.routes.forEach((route, i) => {
      if (route < 0) return;
      const x = source[i],
        end = dest[route];
      const depth =
        58 + ((i + 1) % 3) * 14 + Math.min(9, Math.abs(end - x) / 68);
      cable(x, 443, end, 443, cords[i], depth);
      for (const a of [x, end]) dot(a, 443, 9, cords[i], ink, 1.6);
    });
  }
  function manual(voices: Played[], p: Patch, player: Player) {
    for (let i = 0; i < 2; i++) {
      const x = 49 + i * 48;
      box(x, 544, 34, 182);
      const y = i
        ? 702 - clamp((player.engine?.echo ?? p.echo) / 100) * 140
        : 635 - p.tune * 1.6;
      for (let j = -4; j <= 4; j++)
        line(x + 1, y + j * 4, x + 33, y + j * 4, j === 0 ? 6 : 1.1);
      label(i ? "ECHO" : "TUNE", x + 17, 750, 13, "center");
    }
    const start = 152,
      width = 60;
    function hit(n: number) {
      return voices.find((v) => v.id !== 3 && v.n === n);
    }
    for (let i = 0; i < keys.whites.length; i++) {
      const n = keys.whites[i],
        x = start + i * width;
      box(x, 544, width, 206, hit(n) ? peach : paper);
      if (n % 12 === 0) label(note(n), x + 8, 736, 14);
    }
    for (const { at, pitch } of keys.blacks)
      box(start + at * width - 18, 544, 36, 121, hit(pitch) ? orange : ink);
  }
  function machine(state: RoomState, voices: Played[]) {
    const { player, patch: p, tick } = state;
    chassis(1100, 780);
    line(28, 0, 28, 780);
    line(1072, 0, 1072, 780);
    label("MG–02", 47, 57, 40, "left", display);
    label("モジュラーガーデン", 250, 52, 17, "left", display);
    label("MODULAR GARDEN   /   " + p.bpm + " BPM", 1052, 51, 17, "right");
    for (const y of [75, 392, 524]) line(48, y, 1052, y, 2);
    line(337, 92, 337, 374);
    line(744, 92, 744, 374);
    drums(p, voices, tick);
    contour(p, player);
    const reversed = state.print.dark;
    const lcd = reversed ? paper : ink;
    const lit = reversed ? ink : paper;
    box(358, 92, 364, 281, lcd);
    lattice(g, 359, 93, 362, 279, lit, 28);
    label("FLORA  /  X-Y", 373, 119, 14, "left", pixel, lit);
    label("SEED " + p.seed, 707, 119, 14, "right", pixel, lit);
    if (night) feast.globe(g, night, lit);
    // Six points in December, as snow has them.
    const petals = night ? 7 : 5 + p.wave[0];
    flora.flower(g, 395, 112, 290, 246, petals, lit, blue);
    mixer(p, meter?.read() ?? []);
    patchbay(p);
    manual(voices, p, player);
  }
  function connect(spec: LayoutSpec, layout: Layout) {
    if (layout === "16:9") {
      for (const [y, z, color] of [
        [356, 496, orange],
        [876, 630, blue],
      ] as const) {
        cable(635, y, 721, z, color, 56, "side");
        plug(606, y, 0);
        plug(750, z, Math.PI);
      }
    } else {
      const {
        deck: [x, y, s],
        meter: [a, b, r],
        synth: [i, j, t],
      } = spec;
      const down = (
        l: number,
        u: number,
        m: number,
        v: number,
        color: string,
      ) => {
        cable(
          l,
          u + 33,
          m,
          v - 33,
          color,
          Math.max(4, (v - u - 66) / 2),
          "down",
        );
        plug(l, u, Math.PI / 2);
        plug(m, v, -Math.PI / 2);
      };
      if (layout === "1:1") {
        const sy = y + 167 * s,
          ey = b + 158 * r,
          ex = x + 536 * s;
        cable(ex + 33, sy, a - 33, ey, orange, 14, "side");
        plug(ex, sy, 0);
        plug(a, ey, Math.PI);
        g.save();
        g.translate(a + 260 * r, b + 250 * r);
        g.scale(0.64, 0.64);
        down(
          0,
          0,
          (i + 690 * t - a - 260 * r) / 0.64,
          (j - b - 250 * r) / 0.64,
          blue,
        );
        g.restore();
      } else {
        down(x + 280 * s, y + 480 * s, a + 302 * r, b, orange);
        g.save();
        g.translate(a + 262 * r, b + 250 * r);
        g.scale(0.7, 0.7);
        down(
          0,
          0,
          (i + 450 * t - a - 262 * r) / 0.7,
          (j - b - 250 * r) / 0.7,
          blue,
        );
        g.restore();
      }
    }
  }
  function snow(state: RoomState, spec: LayoutSpec) {
    const { w, h, left: x, rail: y } = spec;
    const on = ([x, y, s]: Box, w: number, h: number) =>
      [x, y, w * s, h * s] as [number, number, number, number];
    const size = Math.min(w / 17, 77);
    g.font = "400 " + size + "px " + display;
    const title = state.book.title.trim() || "Modular Garden";
    const wide = Math.min(g.measureText(title).width, w - x * 2 - 365);
    feast.sky(
      g,
      night!,
      w,
      h,
      [on(spec.deck, 536, 480), on(spec.meter, 536, 250), on(spec.synth, 1100, 780)],
      [
        [x, y - 118, wide + 12, 100],
        [w - x - 345, y - 118, 350, 84],
        [x, y - 12, 82, 24],
        [w - x - 82, y - 12, 82, 24],
      ],
    );
  }
  function draw(state: RoomState) {
    const { print, layout, player } = state;
    if (lastEngine !== player.engine) {
      meter?.close();
      lastEngine = player.engine;
      meter = lastEngine?.meters();
    }
    if (colors !== print.colors) {
      colors = print.colors;
      [paper, ink, orange, blue, pink, green, peach] = colors;
      texture = grain(g, ink, paper);
    }
    const spec = layouts[layout];
    g.save();
    g.scale(canvas.width / spec.w, canvas.height / spec.h);
    box(0, 0, spec.w, spec.h, paper, "");
    flora.read(player, state.still);
    const voices = player.sounding();
    night = print.feast
      ? {
          inks: colors,
          dark: print.dark,
          still: state.still,
          position: player.position(),
          elapsed: player.elapsed(),
          tick: state.tick,
          seed: state.patch.seed,
          voices,
        }
      : undefined;
    if (night) snow(state, spec);
    const share = top(state, spec);
    placed(spec.deck, () => deck(state, share, voices));
    placed(spec.meter, () => master(state));
    placed(spec.synth, () => machine(state, voices));
    connect(spec, layout);
    if (night) feast.garland(g, night, spec.w, spec.h);
    g.restore();
    g.fillStyle = texture!;
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  return {
    draw,
    close() {
      meter?.close();
    },
  };
}
