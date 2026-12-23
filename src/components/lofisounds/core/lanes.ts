// Two lanes as numbers: a phrase lane (a step sequencer's line of notes, as
// a 303's: a pitch, an accent, a slide into a step) and an automation lane
// (a setting drawn over a loop, points joined by straight lines). Pure and
// framework-free, like grid.ts: the React parts and the showcase draw from
// these, so the clamping, the ties and the keys are tested once.
//
// Units: a phrase step's note is semitones from the key held (its root);
// automation counts in steps (sixteenths) and a point's value is a share of
// the setting's range (0..1): the app says what a share is in its unit.

export type PhraseStep = { on: boolean; note: number; accent?: boolean; slide?: boolean };
/** [step, share]: where a point is in the loop, and its value as a share of the range. */
export type AutoPoint = [number, number];

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const tidy = (x: number) => Math.round(x * 1e4) / 1e4;

/** Where a step's pitch mark sits, from the foot (0) to the top (1) of the step. */
export function phraseShare(note: number, low = -12, high = 24): number {
  return clamp((note - low) / (high - low), 0, 1);
}

/** A note as the lane engraves it: "0", "+7", "−5" (a real minus). */
export function phraseText(note: number): string {
  return note === 0 ? "0" : note > 0 ? `+${note}` : `−${-note}`;
}

/** The ties: a step that slides is joined to the step before it, round the end, when that one plays. */
export function phraseTies(steps: PhraseStep[]): { from: number; to: number }[] {
  const ties: { from: number; to: number }[] = [];
  const n = steps.length;
  steps.forEach((s, i) => {
    const from = (i - 1 + n) % n;
    if (s.on && s.slide && steps[from]?.on && from !== i) ties.push({ from, to: i });
  });
  return ties;
}

/** A key on a step: what the step becomes, or null when the key is not the lane's. */
export function phraseKey(step: PhraseStep, key: string, shift: boolean, low = -12, high = 24): PhraseStep | null {
  const s = { on: step.on, note: step.note, accent: !!step.accent, slide: !!step.slide };
  switch (key) {
    case "ArrowUp":
    case "ArrowDown": {
      const by = (shift ? 12 : 1) * (key === "ArrowUp" ? 1 : -1);
      return { ...s, on: true, note: clamp(s.note + by, low, high) };
    }
    case "a":
    case "A":
      return { ...s, accent: !s.accent };
    case "s":
    case "S":
      return { ...s, slide: !s.slide };
    case "Delete":
    case "Backspace":
      return { ...s, on: false };
    default:
      return null;
  }
}

/** The value at a step: straight lines between points, the loop wrapping; NaN with no point. */
export function autoValue(points: AutoPoint[], length: number, pos: number): number {
  if (!points.length) return NaN;
  if (points.length === 1) return points[0][1];
  const p = ((pos % length) + length) % length;
  const last = points[points.length - 1];
  for (let k = 0; k < points.length; k++) {
    const [x1, y1] = points[k];
    if (p === x1) return y1;
    if (p < x1) {
      const [x0, y0] = k === 0 ? [last[0] - length, last[1]] : points[k - 1];
      return tidy(y0 + ((y1 - y0) * (p - x0)) / (x1 - x0));
    }
  }
  const [x1, y1] = [points[0][0] + length, points[0][1]];
  return tidy(last[1] + ((y1 - last[1]) * (p - last[0])) / (x1 - last[0]));
}

/** The lane's line as a path across `w`×`h`: the top is a share of 1. */
export function autoPath(points: AutoPoint[], length: number, w: number, h: number): string {
  if (!points.length) return "";
  const X = (step: number) => tidy((step / length) * w);
  const Y = (share: number) => tidy((1 - share) * h);
  const parts = [`M0 ${Y(autoValue(points, length, 0))}`];
  for (const [x, y] of points) parts.push(`L${X(x)} ${Y(y)}`);
  parts.push(`L${w} ${Y(autoValue(points, length, length))}`);
  return parts.join(" ");
}

/** The point under a press (within `slop` pixels), or -1. */
export function autoNearest(points: AutoPoint[], length: number, w: number, h: number, x: number, y: number, slop = 10): number {
  let best = -1;
  let dist = slop;
  points.forEach(([px, py], i) => {
    const d = Math.hypot((px / length) * w - x, (1 - py) * h - y);
    if (d <= dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}

/** Where a press lands: the step (snapped, inside the loop) and the share (held to 0..1). */
export function autoAt(x: number, y: number, length: number, w: number, h: number): AutoPoint {
  return [clamp(Math.round((x / w) * length), 0, length - 1), tidy(clamp(1 - y / h, 0, 1))];
}

/** Point `index` moved to `to`: in order, one to a step (a point it lands on gives way). */
export function autoMove(points: AutoPoint[], index: number, to: AutoPoint): { points: AutoPoint[]; index: number } {
  const rest = points.filter((p, i) => i !== index && p[0] !== to[0]);
  const next = [...rest, to].sort((a, b) => a[0] - b[0]);
  return { points: next, index: next.indexOf(to) };
}
