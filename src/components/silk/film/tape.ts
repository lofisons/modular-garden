// Two reels. What is played is written on the tape as it goes under the head,
// a track for each part, and is wound with it: the reel on the right is the
// song so far, the one on the left is still blank.
import { FILM, PARTS, type Film } from "../core/film.ts";
import { DIALS, face, IN, NAMES, TALL, type Machine } from "./parts.ts";
import { way, type P, type Pen, type Way } from "./pen.ts";

const TAU = Math.PI * 2, HUB = 62, FULL = 146, RIM = 164, SPEED = 210, L = [262, 258] as const, R = [838, 258] as const, ROLL = [[74, 452], [1026, 452]] as const, W = 26, LINE = ROLL[0][1] + W + 7;
/** How far it is wound, and by how much each reel has turned. It is as thick as what is on it: the area is what is kept. */
export function wound(t: number, long: number) {
  const k = Math.max(0, Math.min(1, t / Math.max(1e-3, long))), area = FULL ** 2 - HUB ** 2, left = Math.sqrt(FULL ** 2 - k * area), right = Math.sqrt(HUB ** 2 + k * area), far = long * k * SPEED;
  return { left, right, turned: [(2 * far) / (FULL + left), (2 * far) / (HUB + right)] as const };
}
/** Where the line from a reel leaves it to go round its roller. */
function leaves(c: P, r: number, roll: P, side: 1 | -1): { a: P; b: P; at: number } {
  const dx = roll[0] - c[0], dy = roll[1] - c[1], d = Math.hypot(dx, dy), to = Math.atan2(dy, dx), at = to + side * Math.acos((r - W) / d);
  return { a: [c[0] + Math.cos(at) * r, c[1] + Math.sin(at) * r], b: [roll[0] + Math.cos(at) * W, roll[1] + Math.sin(at) * W], at };
}
/** The tape from reel to reel, `off` px from its middle. */
function path(left: number, right: number, off: number): { all: Way; head: number; end: number } {
  const bow = (c: P, from: number, to: number) => Array.from({ length: 9 }, (_, i): P => { const a = from + ((to - from) * i) / 8; return [c[0] + Math.cos(a) * (W + 7 + off), c[1] + Math.sin(a) * (W + 7 + off)]; });
  const a = leaves(L, left, ROLL[0], 1), b = leaves(R, right, ROLL[1], -1), out = (p: P, at: number, by: number): P => [p[0] + Math.cos(at) * by, p[1] + Math.sin(at) * by], down = Math.PI / 2;
  const one: P[] = [out(a.a, a.at, off), ...bow(ROLL[0], a.at, a.at > down ? down : down - TAU)], two: P[] = [...bow(ROLL[1], down, b.at), out(b.a, b.at, off)], before = way([...one, [550, LINE + off]]).long, all = way([...one, [550, LINE + off], ...two]);
  return { all, head: before, end: all.long };
}
function reel(p: Pen, [x, y]: P, r: number, turn: number, still: boolean, written?: () => void) {
  const { g, inks, round, line } = p;
  g.save(); g.translate(x, y); round(0, 0, RIM, inks.edge, 3, inks.well);
  round(0, 0, r, inks.edge, 2, inks.plate); for (let k = HUB + 5; k < r - 2; k += 5) round(0, 0, k, inks.hair, 1);
  g.rotate(still ? 0 : turn); written?.();
  // the flange: a thin ring and three arms, so that what is wound can be seen
  for (let i = 0; i < 3; i++) { g.save(); g.rotate((i * TAU) / 3); g.beginPath(); g.moveTo(HUB - 4, -17); g.lineTo(RIM - 9, -11); g.lineTo(RIM - 9, 11); g.lineTo(HUB - 4, 17); g.closePath(); g.fillStyle = inks.cap; g.fill(); g.strokeStyle = inks.edge; g.lineWidth = 2; g.stroke(); round((HUB + RIM) / 2, 0, 6, inks.edge, 1.5, inks.well); g.restore(); }
  round(0, 0, RIM - 8, inks.edge, 2); round(0, 0, HUB, inks.edge, 2, inks.cap); round(0, 0, HUB - 9, inks.hair, 1.5); round(0, 0, 21, inks.edge, 2, inks.plate);
  for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3; line(Math.cos(a) * 7, Math.sin(a) * 7, Math.cos(a) * 21, Math.sin(a) * 21, inks.ink, 6); } round(0, 0, 7, inks.edge, 2, inks.well); g.restore();
}
/** A needle is slow: it says what was heard over the last third of a second. */
function meter(p: Pen, film: Film, t: number, i: number, x: number, y = 560, w = 296, h = 188) {
  const { g, inks, box, word, line, round } = p, z = w / 296, c: P = [x + w / 2, y + h + 34 * z], r = 158 * z;
  box(x, y, w, h, inks.edge, 2, inks.well); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const at = (v: number) => ((-42 + 84 * v) * Math.PI) / 180 - Math.PI / 2, dot = (v: number, k: number): P => [c[0] + Math.cos(at(v)) * k, c[1] + Math.sin(at(v)) * k];
  p.bow(...c, r, at(0), at(0.72), inks.edge, 2); p.bow(...c, r + 2, at(0.72), at(1), inks.tone, 5);
  for (const [v, s] of [[0, "−20"], [0.2, "−10"], [0.4, "−5"], [0.57, "−2"], [0.72, "0"], [1, "+3"]] as const) { line(...dot(v, r), ...dot(v, r + 9), v >= 0.72 ? inks.tone : inks.edge, 2); const q = dot(v, r + 19 * z); word(s, q[0], q[1] + 4, w > 400 ? 17 : 13, { align: "center", color: v > 0.72 ? inks.ink : inks.soft }); }
  for (let k = 0; k <= 20; k++) line(...dot(k / 20, r), ...dot(k / 20, r + 5), k > 14 ? inks.tone : inks.edge, 1.2);
  let v = 0, all = 0; for (let k = 0; k < 9; k++) { const m = Math.exp(-k / 3); v += film.side(i, t - k * 0.045, 0.06) * m; all += m; } v = Math.max(0, Math.min(1.02, ((v / all) - 0.42) / 0.5));
  line(...dot(v, 20), ...dot(v, r + 6), inks.ink, 3); round(...c, 46 * z, inks.edge, 2, inks.cap); g.restore(); box(x, y, w, h, inks.edge, 2);
  word(i ? "R" : "L", x + 14, y + h - 14, w > 400 ? 24 : 17, { face: "loud" }); word("VU", x + w - 14, y + h - 14, w > 400 ? 24 : 17, { face: "loud", align: "right" });
}

export const tape: Machine = {
  draw(p, film, t, still, tall) {
    const { g, inks, word, line, box, fill, knob, round, stretch, cap } = p, long = film.music.seconds, { left, right, turned } = wound(t, long);
    face(p, "RT–02", "テープレコーダー", "CUARTO DE CINTA", tall ? TALL : undefined);
    // each note is an arc of the turn it was wound in
    const wait = path(left, right, 0), late = (wait.end - wait.head) / SPEED, out = leaves(R, right, ROLL[1], -1).at;
    const written = () => { for (const part of PARTS) {
      const q = new Path2D(); for (const n of film.by[part]) { if (n.at + late > t) break; const w = wound(n.at + late, long), a = out - w.turned[1], b = a - Math.max(0.03, (Math.min(n.long, 0.9) * SPEED) / w.right); q.moveTo(Math.cos(a) * w.right, Math.sin(a) * w.right); q.arc(0, 0, w.right, a, b, true); }
      g.strokeStyle = inks.parts[part]; g.lineWidth = 2; g.stroke(q);
    } };
    reel(p, L, left, turned[0], still); reel(p, R, right, turned[1], still, written);
    word("DA", 60, 110, 13, { color: inks.soft }); word("RECIBE", 1040, 110, 13, { align: "right", color: inks.soft }); word("BOBINA", 550, 150, 13, { align: "center", color: inks.soft });
    word(`${Math.round((1 - t / long) * 100)}%`, 550, 192, 38, { align: "center", face: "pixel" }); const s = film.section(t)?.name; if (s) word(s.toUpperCase(), 550, 222, 14, { align: "center", max: 200, color: inks.soft });
    // the tape: blank until the head, and then what was played
    const body = path(left, right, 0).all; stretch(body, 0, body.long, 18, inks.edge); stretch(body, 0, body.long, 14, inks.well);
    PARTS.forEach((part, i) => { const { all, head, end } = path(left, right, (i - 1.5) * 3.4); for (const n of film.between(part, t - late - 3, t)) { const a = head + (t - n.at) * SPEED, b = Math.max(head, a - Math.max(5, Math.min(n.long, t - n.at) * SPEED)); if (b < end) stretch(all, b, Math.min(end, a), 2.5, inks.parts[part]); } });
    for (const [x, y] of ROLL) { round(x, y, W, inks.edge, 2.5, inks.cap); round(x, y, W - 8, inks.hair, 1.5); const a = still ? 0 : (t * SPEED) / W; line(x, y, x + Math.cos(a) * (W - 6), y + Math.sin(a) * (W - 6), inks.edge, 2); round(x, y, 5, inks.edge, 2, inks.well); }
    // the head comes down on it as each blow is written
    const hit = still ? 0 : Math.max(0, film.shaken("drums", t, FILM.knock)) * 2.4; cap(476, 432 + hit, 148, 46, 6, 6); word("GRABAR", 562, 432 + hit + 28, 15, { align: "center" }); fill(492, 432 + hit + 16, 11, 11, t < film.end && t > film.first ? inks.tone : inks.edge);
    line(550, LINE + 12, 550, IN, inks.edge, 2); line(48, IN + 14, 1052, IN + 14);
    if (tall) {
      meter(p, film, t, 0, 48, 564, 492, 296); meter(p, film, t, 1, 560, 564, 492, 296); line(48, 882, 1052, 882);
      // the last four seconds of tape, laid flat
      const X = 142, W = 606, H = 48, long = 4, head = X + W; word("LO GRABADO", 48, 912, 14, { color: inks.soft });
      PARTS.forEach((part, i) => {
        const y = 930 + i * 58, list = film.between(part, t - long - 3, t), high = Math.max(...list.map((n) => n.pitch)), low = Math.min(...list.map((n) => n.pitch)); word(NAMES[part], 48, y + 29, 13, { max: 84 }); box(X, y, W, H, inks.edge, 2, inks.well);
        for (const n of list) { const a = Math.max(X + 2, head - ((t - n.at) / long) * W), b = Math.min(head - 2, head - (Math.max(0, t - n.at - n.long) / long) * W); if (b > a) fill(a, y + 8 + (high > low ? (high - n.pitch) / (high - low) : 0.5) * (H - 22), Math.max(part === "drums" ? 6 : 3, b - a - 2), 6, inks.parts[part]); }
      });
      line(head, 922, head, 1160, inks.tone, 3); line(772, 896, 772, 1166);
      DIALS.slice(0, 4).forEach(([key, name], i) => { const x = 848 + (i % 2) * 136, y = 962 + Math.floor(i / 2) * 134; knob(x, y, 92, film.control(key, t)); word(name, x, y + 66, 13, { align: "center" }); });
      return;
    }
    meter(p, film, t, 0, 48); meter(p, film, t, 1, 360);
    DIALS.slice(0, 2).forEach(([key, name], i) => { knob(752 + i * 118, 632, 92, film.control(key, t)); word(name, 752 + i * 118, 702, 13, { align: "center" }); });
    PARTS.forEach((part, i) => { const y = 580 + i * 45, on = film.level(part, t); fill(946, y, 12, 12, inks.parts[part]); word(["BATERÍA", "BAJO", "ACORDES", "MELODÍA"][i], 966, y + 11, 13); box(946, y + 18, 106, 8, inks.edge, 1.5, inks.well); fill(947, y + 19, 104 * on, 6, inks.live); });
  },
  route: () => [[0, IN], [550, IN], [550, LINE + 8]],
  near: { screen: [640, 70, 430, 440], beat: [36, 520, 700, 250], keys: [380, 400, 420, 150] },
  upright: { screen: [640, 70, 430, 440], beat: [36, 550, 1028, 324], keys: [36, 880, 740, 300] },
};
