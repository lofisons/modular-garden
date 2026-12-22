// The numbers behind the drawn figures: the knobs, keys and envelopes of the
// manual's diagrams and of the films. Pure, with no framework. The controls
// that people touch belong to Kinu.

/** The drawn knob turns 270 degrees and starts at −135 from twelve o'clock. */
export const SWEEP = 270;
export const START = -135;

export type Point = [number, number];

const polar = (c: number, deg: number, r: number): Point => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [c + r * Math.cos(a), c + r * Math.sin(a)];
};

export type KnobDrawing = {
  size: number;
  /** The cap (2.0): the round thing a hand turns, inside the ticks. */
  ring: { c: number; r: number };
  /** The radius the travel runs along: the knob's edge, outside the ticks. */
  arc: number;
  /** The cap's lower right, shaded as one flat segment: an SVG path. */
  shade: string;
  /** Eleven ticks, all as long (4 px), the ends and the middle marked `long`; a knob under 36 px keeps those three alone. */
  ticks: { from: Point; to: Point; long: boolean }[];
  /** A tick's weight: a wedge of a degree and a half, so a big knob's ticks print heavier. */
  tick: number;
  /** The needle's weight: 2.5, and 3 on a knob of 96 px or more. */
  needleW: number;
  /** How far down and right the cap's one hard shadow is printed: 2, and 3 on a knob of 96 px or more. */
  shadow: number;
  /** The travel so far, from the anchor to the value: an SVG path, empty at the anchor. */
  travel: string;
  /** The needle, pointing at the value: for a drawing that does not turn. */
  needle: { from: Point; to: Point };
  /** The needle pointing straight up: for a thumb the primitive turns. */
  needleUp: { from: Point; to: Point };
};

/**
 * A knob of `size` px at `fraction` (0..1) of its travel, drawn from
 * `anchor` (0 for most, 0.5 for a pan).
 */
export function knob(size: number, fraction: number, anchor = 0): KnobDrawing {
  const f = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
  anchor = Number.isFinite(anchor) ? Math.min(1, Math.max(0, anchor)) : 0;
  const c = size / 2;
  // from the edge inward (2.0): the travel, the ticks, then the cap with its hard shadow
  const arc = c - 1.5;
  const fine = size >= 36;
  // from 56 px up the cap with its outline is the knob less 24 px (its outline's middle runs 13 px in) and a
  // tick is 4 px; from there down to 36 px both give way together, so a small knob keeps a cap that can be read
  const t = Math.min(1, Math.max(0, (size - 36) / 20));
  const len = 2.5 + 1.5 * t;
  const r = arc - (fine ? 9.5 + 2 * t : 7);
  const at = (x: number) => START + SWEEP * x;
  // a small knob keeps only its three long ticks: eleven would be a sunburst
  const ticks = Array.from({ length: 11 }, (_, i) => {
    const long = i === 0 || i === 5 || i === 10;
    return { from: polar(c, at(i / 10), arc - (fine ? 3 + len : 4.5)), to: polar(c, at(i / 10), arc - (fine ? 3 : 2.5)), long };
  }).filter((t) => t.long || fine);
  const tick = fine ? Math.max(0.5, ((arc - 3 - len / 2) * 1.5 * Math.PI) / 180) : 1.5;
  const big = size >= 96;
  const [lo, hi] = f < anchor ? [f, anchor] : [anchor, f];
  let travel = "";
  if (hi - lo > 1e-4) {
    const [x0, y0] = polar(c, at(lo), arc);
    const [x1, y1] = polar(c, at(hi), arc);
    const large = (hi - lo) * SWEEP > 180 ? 1 : 0;
    travel = `M${x0.toFixed(2)} ${y0.toFixed(2)} A${arc} ${arc} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  // the shade: what lies past a chord across the cap, a little below and right of its middle
  const half = Math.acos(0.28) * (180 / Math.PI);
  const [sx0, sy0] = polar(c, 135 - half, r);
  const [sx1, sy1] = polar(c, 135 + half, r);
  const shade = `M${sx0.toFixed(2)} ${sy0.toFixed(2)} A${r} ${r} 0 0 1 ${sx1.toFixed(2)} ${sy1.toFixed(2)}Z`;
  return { size, ring: { c, r }, arc, shade, ticks, tick, needleW: big ? 3 : 2.5, shadow: big ? 3 : 2, travel, needle: { from: [c, c], to: polar(c, at(f), r - 2) }, needleUp: { from: [c, c], to: [c, c - r + 2] } };
}

/**
 * A level in dB as a share of a meter's length, on the curve of IEC
 * 60268-18 (the digital peak meter's): little room below −40, most of it in
 * the last 20 dB where a mix is judged. 0 dB sits at 0.9; +6 at the top.
 */
export function levelShare(db: number): number {
  if (!Number.isFinite(db) || db <= -70) return 0;
  if (db > 0) return Math.min(1, 0.9 + (0.1 * db) / 6);
  const pct =
    db < -60 ? (db + 70) * 0.25 :
    db < -50 ? (db + 60) * 0.5 + 2.5 :
    db < -40 ? (db + 50) * 0.75 + 7.5 :
    db < -30 ? (db + 40) * 1.5 + 15 :
    db < -20 ? (db + 30) * 2 + 30 :
    (db + 20) * 2.5 + 50;
  return (0.9 * pct) / 100;
}

const WHITE = [0, 2, 4, 5, 7, 9, 11];
const isWhite = (p: number) => WHITE.includes(((p % 12) + 12) % 12);

/**
 * The keys from `lo` to `hi` (MIDI pitches, both kept; a black key at either
 * end is left out, as a keyboard ends on white keys): its white keys in
 * order, and its black keys, each placed between two white ones (`at`, in
 * white keys from the left). An 88-key piano is `keys(21, 108)`.
 */
export function keys(lo: number, hi: number) {
  const whites: number[] = [];
  for (let p = Math.round(lo); p <= Math.round(hi); p++) if (isWhite(p)) whites.push(p);
  const blacks: { pitch: number; at: number }[] = [];
  whites.forEach((p, i) => {
    if (i < whites.length - 1 && whites[i + 1] - p === 2) blacks.push({ pitch: p + 1, at: i + 1 });
  });
  return { whites, blacks };
}

/** A keyboard of `octaves` from `low` (a C): `keys` from it to the C `octaves` above. */
export const keyboard = (low: number, octaves: number) => keys(low, low + octaves * 12);

/** The stages of an envelope, each as a share (0..1) of its travel; the sustain is a level. */
export type Stages = { attack: number; hold?: number; decay: number; sustain: number; release: number };

/** How much of the width each stage may take at its longest: the shape keeps its proportions whatever the times, and every handle stays reachable. With no hold, the plateau takes the hold's share, so the longest envelope reaches the frame's right edge either way. */
export const STAGE_SHARE = { attack: 0.22, hold: 0.14, decay: 0.22, plateau: 0.16, release: 0.26 };

/**
 * The envelope's points (x across 0..1, y up 0..1): the start, the attack's
 * peak, the hold's end (when it has one), the decay down to the sustain, the
 * sustain's plateau, the release's end.
 */
export function envelopePoints(s: Stages, share = STAGE_SHARE) {
  const c = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
  const x1 = c(s.attack) * share.attack;
  const x2 = x1 + (s.hold === undefined ? 0 : c(s.hold) * share.hold);
  const x3 = x2 + c(s.decay) * share.decay;
  const x4 = x3 + share.plateau + (s.hold === undefined ? share.hold : 0);
  const x5 = x4 + c(s.release) * share.release;
  const pts = [
    { x: 0, y: 0 },
    { x: x1, y: 1 },
    ...(s.hold === undefined ? [] : [{ x: x2, y: 1 }]),
    { x: x3, y: c(s.sustain) },
    { x: x4, y: c(s.sustain) },
    { x: x5, y: 0 },
  ];
  return pts;
}
