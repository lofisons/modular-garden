// The whole picture: a sheet with its title, the instruments on it in three
// formats, the cables between them, and the camera.
import { after, directed, FILM, onWay, PARTS, rise, went, type Cue, type Film, type Shot } from "../core/film.ts";
import { clock, deck, master, type Label, type Side } from "./deck.ts";
import { IN, MACHINES, OUT, WIDE, type MachineId } from "./machines.ts";
import { paper } from "./paper.ts";
import { curve, pen, single, way, type Ctx, type Faces, type Inks, type P, type Pen } from "./pen.ts";

type At = readonly [x: number, y: number, k: number];
/** Where a cable is plugged, and to which side it comes out. */
type Port = { at: P; to: 1 | -1 | "up" | "down" };
type Sheet = { w: number; h: number; m: number; head: number; rail: number; title: number; deck: At; master: At; /** The master's own size. */ size: readonly [w: number, h: number]; machine: At; /** An upright sheet has upright machines. */ tall?: boolean; a: [Port, Port]; b: [Port, Port] };
export type Format = "16:9" | "1:1" | "4:5" | "9:16";
const K = 956 / WIDE;
export const FORMATS: Record<Format, Sheet> = {
  "16:9": { w: 1920, h: 1080, m: 70, head: 113, rail: 162, title: 74, deck: [70, 220, 1], master: [70, 750, 1], size: [536, 250], machine: [750, 220, 1], a: [{ at: [606, 356], to: 1 }, { at: [750, 220 + IN], to: -1 }], b: [{ at: [750, 220 + OUT], to: -1 }, { at: [606, 876], to: 1 }] },
  "1:1": { w: 1440, h: 1440, m: 90, head: 104, rail: 150, title: 66, deck: [203, 212, 0.84], master: [685, 212, 0.84], size: [657, 480], machine: [203, 644, 0.94], a: [{ at: [203, 480], to: -1 }, { at: [203, 644 + IN * 0.94], to: -1 }], b: [{ at: [1237, 644 + OUT * 0.94], to: 1 }, { at: [1237, 380], to: 1 }] },
  "4:5": { w: 1080, h: 1350, m: 62, head: 106, rail: 154, title: 60, deck: [62, 212, 0.66], master: [438, 212, 0.66], size: [878, 480], machine: [62, 636, K], a: [{ at: [150, 529], to: "down" }, { at: [330, 636], to: "up" }], b: [{ at: [750, 636], to: "up" }, { at: [930, 529], to: "down" }] },
  "9:16": { w: 1080, h: 1920, m: 62, head: 106, rail: 154, title: 60, deck: [62, 212, 0.99], master: [614, 212, 0.99], size: [408, 480], machine: [62, 822, K], tall: true, a: [{ at: [170, 687], to: "down" }, { at: [390, 822], to: "up" }], b: [{ at: [690, 822], to: "up" }, { at: [910, 687], to: "down" }] },
};

export type Look = {
  inks: Inks; format: Format;
  /** Which instrument, or which from when on. */
  machine: MachineId | readonly { at: number; id: MachineId }[];
  /** Where to look: from the song itself, always at everything, or as it is told. */
  camera?: "auto" | Shot | readonly Cue[];
  /** Nothing travels and nothing swings: things are lit in their place. */
  still?: boolean;
  /** The grain of the paper it is printed on. It is there unless it is turned off. */
  paper?: boolean;
  /** The words and the picture of the disc. */
  disc?: Label;
  /** Its title and its line of time. Without them their room is left bare, for whoever writes there. */
  head?: boolean;
  /** Which song it is, in a session: "02/05". */
  count?: string;
  faces?: Faces;
  /** Whose it is, at the top right: words, or a mark of one's own, drawn to end at `x` with its foot at `y`. */
  brand?: string | ((p: Pen, x: number, y: number, size: number) => void);
};
const EARLY = 0.7, SPEED = 1050, own = new WeakMap<Film, Cue[]>();
const cues = (film: Film, c: Look["camera"]): readonly Cue[] => { if (c === "auto" || c == null) { if (film.cues) return film.cues; let l = own.get(film); if (!l) own.set(film, (l = directed(film))); return l; } return typeof c === "string" ? [{ at: 0, on: c }] : c; };

/** What a shot shows, on the sheet. */
function frame(s: Sheet, on: Shot, id: MachineId): readonly [number, number, number, number] {
  const top = s.rail + 26, all = [0, top, s.w, s.h - top] as const, part = ([x, y, k]: At, b: readonly [number, number, number, number]) => [x + b[0] * k, y + b[1] * k, b[2] * k, b[3] * k] as const;
  if (on === "disc") return part(s.deck, [0, 0, 536, 480]);
  if (on === "master") return part(s.master, [0, 0, ...s.size]);
  const near = MACHINES[id][s.tall ? "upright" : "near"][on];
  if (near) return part(s.machine, near);
  // the cables, where the machine has none of its own
  if (on === "leads") return s.w > s.h ? [430, 330, 640, 620] : typeof s.a[0].to === "string" ? [62, s.a[0].at[1] - 260, 956, 620] : part(s.machine, [-90, 300, 620, 470]);
  return all;
}
/** Where the camera is: its middle and how near. */
export function view(film: Film, look: Look, t: number): { x: number; y: number; k: number } {
  const s = FORMATS[look.format], top = s.rail + 26, W = s.w, H = s.h - top, list = cues(film, look.camera), to = (c: Cue) => { const [x, y, w, h] = frame(s, c.on, now(look, c.at + 0.01).id), k = c.on === "whole" ? 1 : Math.min(3.2, W / (w * 1.1), H / (h * 1.1)); return [x + w / 2, y + h / 2, Math.log(k)]; };
  // near an edge, it stops at the edge: past the sheet there is nothing
  const inside = (x: number, y: number, z: number) => { const k = Math.max(1, Math.exp(z)); return { x: Math.max(W / 2 / k, Math.min(W - W / 2 / k, x)), y: Math.max(top + H / 2 / k, Math.min(s.h - H / 2 / k, y)), k }; };
  const all = list.map((c) => ({ at: c.at - (c.at > 0 ? 0.95 : 0), v: to(c) }));
  if (look.still) { const v = all[Math.max(0, after(all, t) - 1)].v; return inside(v[0], v[1], v[2]); }
  const [x, y, k] = [0, 1, 2].map((i) => went(all.map((c) => [c.at, c.v[i]] as const), t, FILM.camera));
  return inside(x, y, k);
}
function now(look: Look, t: number): { id: MachineId; was?: MachineId; at: number } {
  if (typeof look.machine === "string") return { id: look.machine, at: -9 };
  // the print begins a little early, and is done on the bar
  const i = Math.max(0, after(look.machine, t + EARLY) - 1), m = look.machine[i];
  return { id: m.id, was: look.machine[i - 1]?.id, at: i ? m.at : -9 };
}

/** Draws the film at a second. `W` × `H` are the canvas's own pixels, in the format's proportion. */
export function drawFilm(g: Ctx, W: number, H: number, film: Film, t: number, look: Look) {
  const s = FORMATS[look.format], { inks, still = false } = look, p = pen(g, inks, look.faces), top = s.rail + 26, v = view(film, look, t), m = now(look, t);
  g.save(); g.setTransform(W / s.w, 0, 0, H / s.h, 0, 0); p.fill(0, 0, s.w, s.h, inks.ground);
  g.save(); g.beginPath(); g.rect(0, top, s.w, s.h - top); g.clip();
  g.translate(s.w / 2, top + (s.h - top) / 2); g.scale(v.k, v.k); g.translate(-v.x, -v.y);
  sheet(p, film, t, look, s, m.was ?? m.id, still);
  if (m.was) {
    // another instrument is printed over it: one ink first, then the rest
    const since = t - m.at + EARLY, long = 1.15, front = (late: number) => still ? (t >= m.at ? 1 : 0) : rise(since - late, { omega: 7.5, zeta: 1 }), x0 = 0, w = s.w, one = front(0), all = front(long * 0.42);
    const pass = (k: number, q: Pen) => { if (k <= 0) return; g.save(); if (k < 0.998) { g.beginPath(); g.rect(x0, 0, w * k, s.h); g.clip(); } sheet(q, film, t, look, s, m.id, still); g.restore(); if (k < 0.995) q.fill(x0 + w * k - 5, top, 5, s.h, inks.tone); };
    if (all < 0.998) pass(one, pen(g, single(inks), look.faces));
    pass(all, p);
  }
  g.restore(); if (look.head !== false) header(p, film, t, s, look, v.k); if (look.paper !== false) paper(g, inks, s.w, s.h); g.restore();
}

function header(p: Pen, film: Film, t: number, s: Sheet, look: Look, near: number) {
  const { inks, word, line } = p, { music } = film, { now: at, seconds, marks } = film.place(t), end = s.w - s.m, a = s.m + 92, z = end - 92, on = (at: number) => a + (z - a) * Math.min(1, Math.max(0, at / seconds)), e = look.still ? 0 : film.energy(t), hit = look.still ? 0 : Math.max(0, film.shaken("drums", t, FILM.knock, 36));
  // the accent stays under the letters, a little lower, and goes with the music
  if (e > 0.01) word(music.title, s.m + 2, s.head + 3 + e * 3 + hit * 3, s.title, { face: "loud", color: inks.tone, max: s.w * 0.62 });
  word(music.title, s.m, s.head, s.title, { face: "loud", max: s.w * 0.62 });
  const by = look.brand ?? "lofisons", up = s.head - s.title * 0.52; if (typeof by === "function") by(p, end, up, 27); else word(by, end, up, 27, { face: "loud", align: "right" }); word([music.artist, look.count].filter(Boolean).join("  ·  "), end, s.head, 20, { align: "right", color: inks.soft, max: s.w * 0.28 });
  word(clock(at), s.m, s.rail + 7, 23, { face: "pixel" }); word(clock(seconds), end, s.rail + 7, 23, { face: "pixel", align: "right", color: inks.soft });
  line(a, s.rail, z, s.rail, inks.edge, 2); line(a, s.rail, on(at), s.rail, inks.tone, 4);
  for (const m of marks) if (m > 0.5) line(on(m), s.rail - 8, on(m), s.rail + 8, m <= at ? inks.ink : inks.edge, 2);
  p.cap(on(at) - 6, s.rail - 12, 12, 24, 3, 3, inks.ink, inks.ground, 1.5);
  if (near > 1.01) { line(0, s.rail + 26, s.w, s.rail + 26, inks.edge, 2); }
}

const tip = ({ at: [x, y], to }: Port, by: number): P => (to === "down" ? [x, y + by] : to === "up" ? [x, y - by] : [x + to * by, y]);
function sheet(p: Pen, film: Film, t: number, look: Look, s: Sheet, id: MachineId, still: boolean) {
  const { inks, at, stretch, box, line } = p, side: Side = id === "garden" ? "flower" : "line", machine = MACHINES[id], [mx, my, mk] = s.machine, k = s.w > s.h ? 1 : 0.86;
  at(...s.deck, () => deck(p, film, t, side, still, look.disc)); at(...s.master, () => master(p, film, t, still, ...s.size)); at(...s.machine, () => machine.draw(p, film, t, still, s.tall));
  // what holds a cable is a plug 30 px long
  const sway = still ? 0 : film.shaken("drums", t, FILM.sway, 36), push = still ? 0 : film.shaken("bass", t, FILM.sway), plug = 34 * k;
  const cable = ([a, b]: [Port, Port], sag: number, move: number) => {
    const from = tip(a, plug), to = tip(b, plug);
    // between two that are one above the other, it hangs loose
    if (typeof a.to === "string") { const d = a.to === "down" ? 1 : -1, slack = 46 + move * 5; return way([a.at, ...curve(from, [from[0] + move * 7, from[1] + d * slack], [to[0] + move * 5, to[1] - d * slack], to), b.at]); }
    const u = a.to, v = b.to === 1 ? 1 : -1, reach = u === v ? 96 * k : 62, drop = sag + move * 6;
    return way([a.at, ...curve(from, [from[0] + u * (reach + move * 7), from[1] + drop], [to[0] + v * (reach + move * 5), to[1] + drop], to), b.at]);
  };
  const one = cable(s.a, s.w > s.h ? 10 : 30, sway * 1.3), two = cable(s.b, s.w > s.h ? 4 : 30, push);
  const heads = ([a, b]: [Port, Port]) => { for (const q of [a, b]) {
    p.g.save(); p.g.translate(...q.at); p.g.rotate(q.to === 1 ? 0 : q.to === -1 ? Math.PI : q.to === "down" ? Math.PI / 2 : -Math.PI / 2);
    box(0, -12 * k, plug, 24 * k, inks.edge, 2.4, inks.cap); for (let i = 1; i < 5; i++) line((i * plug) / 5, -8 * k, (i * plug) / 5, 8 * k, inks.edge, 1.3); p.g.restore();
  } };
  // into the side of the machine, or by its top and down its left rail
  const into = (l: P[]): P[] => (typeof s.a[1].to === "number" ? l.slice(1) : [[(s.a[1].at[0] - mx) / mk, 12], [12, 12], [12, l[0][1]], ...l.slice(1)]);
  // a note leaves the disc before it is heard, and gets to its key as it sounds
  const lines = still ? [] : PARTS.flatMap((part) => film.between(part, t - 0.3, t + (one.long + (s.tall ? 2700 : 1900)) / SPEED).flatMap((n) => { const inside = into(machine.route(n, film, s.tall)).map(([x, y]): P => [mx + x * mk, my + y * mk]), w = way([...one.points, ...inside]), on = onWay(n, t, w.long, SPEED); return on ? [{ n, w, on }] : []; }));
  // what the instrument makes of it goes to the master
  const back = still ? [] : PARTS.flatMap((part) => film.between(part, t - 0.4, t).map((n) => ({ at: (t - n.at) * (two.long / 0.24), force: n.force })));
  p.vein(one, plug * 0.6, one.long - plug * 0.6, 9 * k, 2.5 * k, inks.parts.drums, lines.map(({ n, on }) => ({ at: on[1], force: n.force })));
  p.vein(two, plug * 0.6, two.long - plug * 0.6, 9 * k, 2.5 * k, inks.parts.bass, back);
  heads(s.a); heads(s.b);
  for (const { n, w, on } of lines) if (on[1] > one.long) stretch(w, Math.max(one.long, on[0]), on[1], (2.6 + 2.4 * n.force) * k, inks.parts[n.part]);
}
