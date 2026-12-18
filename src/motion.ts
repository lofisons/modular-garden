export type Point = { x: number; y: number };
export type Motion = { enabled: boolean; bars: number; path: Point[] };
export const center: Point = { x: 0.5, y: 0.5 };
export const samplesPerStep = 4;
const mix = (a: number, b: number, f: number) => a + (b - a) * f;
const clamp = (x: number) =>
  Math.round(1000 * Math.max(0, Math.min(1, x))) / 1000;

// Follow the transport in musical time, so a trace survives a tempo change.
export function locate(motion: Motion | undefined, tick: number): Point {
  if (!motion?.enabled || !motion.path.length) return center;
  const path = motion.path;
  const position = (tick * samplesPerStep) % path.length;
  const index = Math.floor(position);
  const a = path[index],
    b = path[(index + 1) % path.length];
  return {
    x: mix(a.x, b.x, position - index),
    y: mix(a.y, b.y, position - index),
  };
}
export function shift(point: Point) {
  return { octaves: (point.x - 0.5) * 6, echo: (point.y - 0.5) * 100 };
}
// Start at any position of a loop. The part not drawn holds the last touch.
export class Trace {
  private points: Point[] = [];
  private offset: number;
  private start: number;
  private length: number;
  private last: Point = center;
  constructor(
    readonly bars: number,
    at: number,
    initial: Point = center,
  ) {
    this.length = bars * 16 * samplesPerStep;
    this.start = Math.floor(at * samplesPerStep);
    this.offset = this.start % this.length;
    this.last = initial;
  }
  get progress() {
    return this.points.length / this.length;
  }
  update(tick: number, value?: Point) {
    const end = Math.min(
      this.length - 1,
      Math.floor(tick * samplesPerStep) - this.start,
    );
    while (this.points.length <= end) this.points.push(this.last);
    if (value && end >= 0) {
      this.last = { x: clamp(value.x), y: clamp(value.y) };
      this.points[end] = this.last;
    }
  }
  finish(): Motion {
    const path = Array.from(
      { length: this.length },
      (_, i) =>
        this.points[(i + this.length - this.offset) % this.length] ?? this.last,
    );
    return { enabled: true, bars: this.bars, path };
  }
}
