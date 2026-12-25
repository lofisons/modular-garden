// What carries music and turns, without a DOM: a disc under a motor or a hand,
// and the songs burnt in it.

/** A CD's rings over its radius of 60 mm. */
export const RADII = { hole: 0.125, clear: 0.22, stack: 0.285, mirror: 0.383, data: 0.965 } as const;

/**
 * How fast a disc goes, 1 being the speed of its song. The motor takes a
 * moment to bring it there and to stop it; a hand has it at once, and a disc
 * thrown keeps what the hand gave it until the motor wins.
 */
export class Spin {
  speed = 0;
  private want = 0;
  private hand: { left: number } | null = null;
  /** Seconds to nearly arrive: a small motor, or a heavy plate. */
  weight: number;
  constructor(weight = 0.5) { this.weight = weight; }
  get held() { return !!this.hand; }
  get resting() { return !this.hand && this.speed === this.want; }
  motor(speed: number) { this.want = speed; }
  grab() { this.hand = { left: 0 }; }
  /** The hand moved the song this many seconds in `dt`. */
  move(seconds: number, dt: number) {
    if (!this.hand) return;
    const v = seconds / Math.max(0.004, dt), k = Math.min(1, dt / 0.035);
    this.speed += (Math.max(-30, Math.min(30, v)) - this.speed) * k;
    this.hand.left = 0;
  }
  /** `still`: seconds since the hand last moved. A disc held still does not go on when it is let go. */
  free(still = 0) { if (this.hand && still > 0.09) this.speed = 0; this.hand = null; }
  /** Goes on `dt` seconds; gives how far the song went. Held, it goes only where the hand takes it. */
  step(dt: number): number {
    if (this.hand) {
      this.hand.left += dt;
      if (this.hand.left > 0.05) this.speed *= Math.exp(-dt / 0.03);
      return 0;
    }
    const was = this.speed, t = this.weight / 4, k = Math.exp(-dt / t), gap = was - this.want;
    this.speed = Math.abs(gap * k) < 0.002 ? this.want : this.want + gap * k;
    return this.want * dt + gap * t * (1 - k);
  }
  settle() { this.speed = this.want; }
}

/** The angle between two places round a centre, the short way, in turns. */
export const turned = (cx: number, cy: number, ax: number, ay: number, bx: number, by: number) => {
  const d = (Math.atan2(by - cy, bx - cx) - Math.atan2(ay - cy, ax - cx)) / (2 * Math.PI);
  return d - Math.round(d);
};

/** A CD is written from the inside out at one speed, so time is area: the radius at a second. */
export const radiusAt = (seconds: number, capacity: number) => Math.sqrt(RADII.mirror ** 2 + ((RADII.data ** 2 - RADII.mirror ** 2) * Math.max(0, Math.min(seconds, capacity))) / capacity);
export const secondAt = (radius: number, capacity: number) => Math.max(0, Math.min(1, (radius ** 2 - RADII.mirror ** 2) / (RADII.data ** 2 - RADII.mirror ** 2))) * capacity;

/** Where each song begins and ends, one after another. */
export function runs<T extends { seconds: number }>(songs: readonly T[]) {
  let at = 0;
  return songs.map((song) => ({ song, from: at, to: (at += song.seconds) }));
}

export type Sung = { at: number; text: string };
/** The line being sung, -1 before the first. */
export function lineAt(lines: readonly Sung[], at: number) {
  let lo = 0, hi = lines.length;
  while (lo < hi) { const m = (lo + hi) >> 1; lines[m].at <= at ? (lo = m + 1) : (hi = m); }
  return lo - 1;
}
/** How many words of a line have begun: each takes as long as it is written. */
export function wordsAt(words: readonly string[], share: number) {
  const all = words.reduce((n, w) => n + w.length + 1, 0);
  let n = 0, i = 0;
  while (i < words.length && n <= share * all) n += words[i++].length + 1;
  return share < 0 ? 0 : i;
}
/** 4:05, and 1:02:09 when it is that long. */
export function clockOf(seconds: number) {
  const s = Math.max(0, Math.floor(seconds + 1e-6)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
/** Each word with its second: what a line lasts is shared by how long its words are. */
export function spoken(lines: readonly Sung[], seconds: number) {
  return lines.flatMap((l, i) => {
    const words = l.text.split(" "), all = words.reduce((n, w) => n + w.length + 1, 0), long = Math.max(0.5, (Math.min(lines[i + 1]?.at ?? seconds, l.at + 6) - l.at) * 0.86);
    let n = 0;
    return words.map((text) => { const at = l.at + (n / all) * long; n += text.length + 1; return { text, at }; });
  });
}
