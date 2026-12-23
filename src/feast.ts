/* What the picture wears in December: snow, lights and a poinsettia on the
   record. All of it follows the music, so a film is always the same film. */
import type { Played } from "./engine";

const turn = Math.PI * 2;
/** Paper, ink, orange, sky, lilac, green and the register. */
export type Inks = string[];
export type Night = {
  inks: Inks;
  dark: boolean;
  still: boolean;
  /** In sixteenths, and in seconds. */
  position: number;
  elapsed: number;
  tick: number;
  seed: number;
  voices: Played[];
};
type Pen = CanvasRenderingContext2D;
type Area = [number, number, number, number];

/** The same number for the same thing, from 0 to 1. */
function chance(i: number, salt: number) {
  let h = Math.imul(i, 0x9e3779b9) ^ Math.imul(salt, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 0xffffffff;
}
const mod = (x: number, y: number) => ((x % y) + y) % y;
function paint(
  g: Pen,
  shape: Path2D,
  fill?: string,
  stroke?: string,
  width = 1.6,
) {
  if (fill) {
    g.fillStyle = fill;
    g.fill(shape);
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.stroke(shape);
  }
}
function line(g: Pen, points: number[][], color: string, width: number) {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}
function round(x: number, y: number, r: number) {
  const path = new Path2D();
  path.arc(x, y, r, 0, turn);
  return path;
}
function rect(x: number, y: number, w: number, h: number) {
  const path = new Path2D();
  path.rect(x, y, w, h);
  return path;
}
function closed(points: number[][]) {
  const path = new Path2D();
  for (const [x, y] of points) path.lineTo(x, y);
  path.closePath();
  return path;
}
function bezier(p: number[][], t: number) {
  const u = 1 - t;
  return [0, 1].map(
    (k) =>
      u ** 3 * p[0][k] +
      3 * u * u * t * p[1][k] +
      3 * u * t * t * p[2][k] +
      t ** 3 * p[3][k],
  );
}

function crystal(
  g: Pen,
  x: number,
  y: number,
  r: number,
  angle: number,
  c: string,
) {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = angle + (i * turn) / 6;
    const at = (a: number, by: number) => [by * Math.cos(a), by * Math.sin(a)];
    const tip = at(a, r);
    if (i < 3) {
      g.moveTo(x - tip[0], y - tip[1]);
      g.lineTo(x + tip[0], y + tip[1]);
    }
    if (r < 6) continue;
    const root = at(a, r * 0.52);
    for (const side of [-1, 1]) {
      const twig = at(a + (side * turn) / 6, r * 0.34);
      g.moveTo(x + root[0], y + root[1]);
      g.lineTo(x + root[0] + twig[0], y + root[1] + twig[1]);
    }
  }
  g.strokeStyle = c;
  g.lineWidth = Math.max(1.3, r * 0.13);
  g.stroke();
}
export function star(
  g: Pen,
  x: number,
  y: number,
  r: number,
  fill: string,
  ink: string,
  width: number,
) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2,
      by = i % 2 ? r * 0.46 : r;
    return [x + by * Math.cos(a), y + by * Math.sin(a)];
  });
  paint(g, closed(points), fill, ink, width);
}
/** Snow over a rectangle. It falls with the pulse, a fast piece is a storm. */
function fall(
  g: Pen,
  night: Night,
  area: Area,
  n: number,
  salt: number,
  size: number,
  color: string,
  behind: Area[],
  words: Area[],
) {
  const [x, y, w, h] = area,
    room = size * 2,
    { position } = night;
  for (let i = 0; i < n; i++) {
    const k = (s: number) => chance(i, salt + s);
    const near = k(1);
    const fallen =
      k(2) * h + position * (2.2 + 5.2 * near) * Math.max(0.35, size / 12);
    const down = mod(fallen, h + 2 * room) - room;
    const sway = Math.sin(((position / (22 + 30 * k(3))) % 1) * turn + k(4) * turn);
    const px = x + k(5) * w + sway * size * 1.4,
      py = y + down,
      r = size * (0.45 + 0.75 * near);
    const within = ([a, b, w, h]: Area) =>
      px - r > a && px + r < a + w && py - r > b && py + r < b + h;
    // The display cuts what leaves it. Behind a machine there is nothing to see.
    if (behind.length ? behind.some(within) : !within(area)) continue;
    // Nothing falls on what has to be read.
    if (
      words.some(
        ([a, b, w, h]) =>
          px + r > a && px - r < a + w && py + r > b && py - r < b + h,
      )
    )
      continue;
    const before = g.globalAlpha;
    if (i % 3 === 0) crystal(g, px, py, r, k(6) * turn + sway * 0.4, color);
    else {
      g.globalAlpha = before * (0.55 + 0.45 * near);
      paint(g, round(px, py, r * 0.3), color);
      g.globalAlpha = before;
    }
  }
}
/** Behind everything. */
export function sky(
  g: Pen,
  night: Night,
  w: number,
  h: number,
  machines: Area[],
  words: Area[],
) {
  g.save();
  g.globalAlpha = night.dark ? 0.8 : 1;
  const color = night.inks[night.dark ? 1 : 3];
  fall(g, night, [0, 0, w, h], 170, 11, 13, color, machines, words);
  g.restore();
}
/** Inside the display. */
export function globe(g: Pen, night: Night, color: string) {
  g.save();
  g.globalAlpha = 0.75;
  fall(g, night, [360, 128, 360, 243], 34, 47, 6.5, color, [], []);
  g.restore();
}
/** What has settled on a machine, a little more while the piece lasts. */
export function drift(g: Pen, night: Night, w: number) {
  const much =
    0.62 + 0.38 * Math.min(1, Math.floor(night.elapsed / 6) / 40);
  const n = Math.floor(w / 9),
    points: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const x = -5 + ((w + 10) * i) / n;
    const edge = Math.min(1, Math.min(i, n - i) / 4);
    const wave =
      0.5 + 0.28 * Math.sin(x * 0.021 + w) + 0.22 * Math.sin(x * 0.053 + 1.3);
    points.push([x, 2 - (3 + 14 * wave * much) * Math.sqrt(edge)]);
  }
  for (let i = 0; i <= n; i++) {
    const x = w + 5 - ((w + 10) * i) / n;
    const drip = Math.max(
      0,
      Math.sin(x * 0.083 + w) * Math.cos(x * 0.031),
    );
    points.push([x, 2.5 + 7 * drip]);
  }
  const ink = night.inks[1];
  paint(g, closed(points), night.dark ? ink : "#fff", ink, 2.2);
}
/** The sixteen leaves of the record: red bracts over green ones. */
export function poinsettia(g: Pen, night: Night) {
  const [, ink, orange, , pink, green, peach] = night.inks;
  for (const under of [true, false])
    for (let i = under ? 1 : 0; i < 16; i += 2) {
      const pitch = Math.round((i * 12) / 16) % 12;
      const lit = night.voices.some((v) => v.id !== 3 && mod(v.n, 12) === pitch);
      const r = lit ? 157 : 142 + 9 * chance(i, night.seed);
      const wide = under ? 25 : 33,
        mid = under ? 104 : 100;
      const leaf = new Path2D();
      for (const s of [-1, 1]) {
        leaf.moveTo(0, -52);
        leaf.bezierCurveTo(
          s * wide * 0.6,
          -66,
          s * wide,
          -mid + 8,
          s * wide * 0.72,
          -mid - 14,
        );
        leaf.bezierCurveTo(
          s * wide * 0.5,
          -mid - 30,
          s * 5,
          -r + 12,
          0,
          -r,
        );
      }
      g.save();
      g.rotate((i * turn) / 16);
      const hue = lit ? peach : under ? green : i % 4 ? pink : orange;
      paint(g, leaf, hue, ink, 1.7);
      line(g, [[0, -60], [0, -r + 10]], ink, 1.5);
      for (const [y, by] of [
        [80, 0.5],
        [98, 0.55],
        [116, 0.4],
      ])
        line(
          g,
          [
            [-wide * by, -y - 13],
            [0, -y],
            [wide * by, -y - 13],
          ],
          ink,
          1,
        );
      g.restore();
    }
}

type Toy = "ball" | "star" | "bell";
/** Where each one hangs: along, from, down to and how big. */
type Hung = [number, number, number, number, Toy];
const hung: Record<"wide" | "square" | "tall", Hung[]> = {
  wide: [[678, 162, 276, 31, "ball"]],
  square: [
    [77, 0, 320, 34, "ball"],
    [77, 354, 560, 36, "star"],
    [77, 590, 860, 34, "bell"],
    [1363, 0, 250, 36, "star"],
    [1363, 280, 500, 34, "bell"],
    [1363, 534, 800, 34, "ball"],
    [599, 146, 244, 25, "ball"],
  ],
  tall: [
    [160, 154, 330, 38, "ball"],
    [160, 368, 610, 40, "star"],
    [160, 644, 900, 38, "bell"],
    [920, 154, 390, 38, "bell"],
    [920, 430, 660, 38, "ball"],
    [920, 698, 960, 40, "star"],
  ],
};
/** Each light has a note of its own, and every fourth one a drum. */
function lit({ voices, tick }: Night, i: number) {
  const heard =
    i % 4 === 3
      ? voices.some((v) => v.id === 3 && v.n % 3 === Math.floor(i / 4) % 3)
      : voices.some((v) => v.id !== 3 && mod(v.n, 12) === (i * 7) % 12);
  return heard || (i + Math.floor(Math.max(0, tick) / 4)) % 3 === 0;
}
function bulb(
  g: Pen,
  [paper, ink]: Inks,
  x: number,
  y: number,
  angle: number,
  color: string,
  on: boolean,
) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(0.86, 0.86);
  if (on)
    for (const [r, alpha] of [
      [23, 0.16],
      [16, 0.3],
    ]) {
      g.globalAlpha = alpha;
      paint(g, round(0, 11, r), color);
    }
  const drop = new Path2D();
  drop.moveTo(-3.5, 3);
  drop.bezierCurveTo(-11, 9, -6, 18, 0, 22);
  drop.bezierCurveTo(6, 18, 11, 9, 3.5, 3);
  drop.closePath();
  g.globalAlpha = 1;
  paint(g, drop, paper);
  // The colour of a cheap print lands beside its line.
  g.save();
  g.translate(1.6, 1.2);
  g.globalAlpha = on ? 1 : 0.55;
  paint(g, drop, color);
  g.restore();
  paint(g, drop, undefined, ink, 1.7);
  paint(g, rect(-4, -3, 8, 7), ink);
  g.restore();
}
/** In front of everything. */
export function garland(g: Pen, night: Night, w: number, h: number) {
  const { inks, position, still } = night,
    [, ink, orange, blue, , green, peach] = inks;
  const spans = Math.round(w / 300),
    wide = w / spans,
    each = 7;
  for (let k = 0; k < spans; k++) {
    const x = k * wide;
    const cord = [
      [x, -3],
      [x + wide * 0.3, 18],
      [x + wide * 0.7, 18],
      [x + wide, -3],
    ];
    const path = new Path2D();
    path.moveTo(x, -3);
    path.bezierCurveTo(cord[1][0], 18, cord[2][0], 18, x + wide, -3);
    paint(g, path, undefined, ink, 2.6);
    for (let j = 0; j < each; j++) {
      const i = k * each + j;
      const [px, py] = bezier(cord, (3 + j * 6) / 42);
      const sway = 0.12 * Math.sin(((position / 32) % 1) * turn + i);
      const color = [orange, peach, green, blue][i % 4];
      bulb(g, inks, px, py, still ? 0 : sway, color, lit(night, i));
    }
  }
  const list = hung[w > h ? "wide" : w === h ? "square" : "tall"];
  for (const [i, [x, from, to, r, toy]] of list.entries()) {
    const swing = 0.07 * Math.sin(((position / 16) % 1) * turn + i * 1.7);
    g.save();
    g.translate(x, to);
    // It turns around its own hook, not around the nail.
    line(g, [[0, from - to], [0, -r - 7]], ink, 2);
    g.translate(0, -r - 7);
    g.rotate(still ? 0 : swing);
    g.translate(0, r + 7);
    ornament(g, inks, toy, r, i);
    g.restore();
  }
}
function ornament(g: Pen, inks: Inks, toy: Toy, r: number, i: number) {
  const [paper, ink, orange, blue, , green, peach] = inks;
  if (toy === "star") {
    line(g, [[0, -r - 7], [0, -r + 4]], ink, 2);
    star(g, 0, 0, r, peach, ink, 2.4);
    star(g, 0, 0, r * 0.5, paper, ink, 1.6);
    return;
  }
  if (toy === "bell") {
    paint(g, round(0, r * 0.86, r * 0.2), orange, ink, 2);
    const body = new Path2D();
    body.moveTo(-r * 0.92, r * 0.62);
    body.bezierCurveTo(-r * 0.5, r * 0.2, -r * 0.72, -r, 0, -r);
    body.bezierCurveTo(r * 0.72, -r, r * 0.5, r * 0.2, r * 0.92, r * 0.62);
    body.closePath();
    paint(g, body, peach, ink, 2.4);
    paint(g, rect(-r, r * 0.56, r * 2, r * 0.24), peach, ink, 2);
    line(g, [[-r * 0.55, r * 0.26], [r * 0.55, r * 0.26]], ink, 2);
    paint(g, round(0, -r - 3, 4), undefined, ink, 2);
    return;
  }
  paint(g, rect(-r * 0.22, -r - 6, r * 0.44, 9), peach, ink, 2);
  paint(g, round(0, 0, r), [orange, green, blue][i % 3], ink, 2.4);
  // A band around it, with its zigzag.
  const edge = (y: number) => Math.sqrt(r * r - y * y) - 1.2;
  const a = -r * 0.28,
    b = r * 0.34;
  const side = Array.from({ length: 9 }, (_, k) => a + ((b - a) * k) / 8);
  paint(
    g,
    closed([
      ...side.map((y) => [edge(y), y]),
      ...side.reverse().map((y) => [-edge(y), y]),
    ]),
    paper,
  );
  for (const y of [a, b]) line(g, [[-edge(y), y], [edge(y), y]], ink, 2);
  line(
    g,
    Array.from({ length: 9 }, (_, k) => [
      edge(0) * (k / 4 - 1) * 0.97,
      k % 2 ? a + 4 : b - 4,
    ]),
    ink,
    2,
  );
  paint(g, round(-r * 0.36, -r * 0.6, r * 0.1), paper);
}
