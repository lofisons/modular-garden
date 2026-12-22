import { SCOPE, shape, lean } from "./drawing/scope";
import type { Player } from "./player";
type Pen = CanvasRenderingContext2D;

// Both the instrument and the filmed print listen to the same post-limiter waveform.
export class Flora {
  private buffer = new Float32Array(2048);
  line = new Float32Array(SCOPE.points);
  rms = 0;
  energy = 0;
  angle = 0.12;
  private last = -1;
  read(player: Player, still: boolean) {
    const time = player.ctx?.currentTime ?? 0;
    const dt =
      this.last < 0 || time < this.last
        ? 0.04
        : Math.min(0.23, time - this.last);
    this.last = time;
    const scope = player.engine?.scope;
    if (scope) scope.getFloatTimeDomainData(this.buffer);
    else this.buffer.fill(0);
    let sum = 0;
    for (const v of this.buffer) sum += v * v;
    const loudness = Math.sqrt(sum / this.buffer.length);
    this.rms = !scope
      ? 0
      : this.rms + (loudness - this.rms) * (1 - Math.exp(-dt / 0.23));
    this.energy = Math.min(1, this.rms * 6);
    if (!still && loudness > 0.0001)
      this.angle += dt * (0.19 + this.energy * 0.48);
    if (!scope) this.line.fill(0);
    else
      lean(
        this.line,
        shape(this.buffer, SCOPE.points, 3.8),
        dt,
        loudness > 0.0001 ? SCOPE.follow * 2 : SCOPE.settle,
      );
  }
  scope(
    g: Pen,
    x: number,
    y: number,
    w: number,
    h: number,
    ink: string,
    register: string,
    width = 2,
  ) {
    const line = this.line;
    const dx = w / (line.length - 1);
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y + h / 2);
    const curve = new Path2D();
    curve.moveTo(0, -line[0] * h * SCOPE.reach);
    for (let i = 1; i < line.length - 1; i++)
      curve.quadraticCurveTo(
        dx * i,
        -line[i] * h * SCOPE.reach,
        dx * (i + 0.5),
        -(line[i] + line[i + 1]) * 0.5 * h * SCOPE.reach,
      );
    curve.lineTo(w, -line[line.length - 1] * h * SCOPE.reach);
    g.lineWidth = width;
    g.save();
    g.translate(SCOPE.register, SCOPE.register);
    g.strokeStyle = register;
    g.globalAlpha = 0.8;
    g.stroke(curve);
    g.restore();
    g.strokeStyle = ink;
    g.stroke(curve);
    g.restore();
  }
  flower(
    g: Pen,
    x: number,
    y: number,
    w: number,
    h: number,
    petals: number,
    ink: string,
    trail: string,
  ) {
    g.save();
    g.translate(x + w / 2, y + h / 2);
    for (let k = 6; k >= 0; k--) {
      const phase = this.angle + k * 0.051;
      g.strokeStyle = k ? trail : ink;
      g.lineWidth = w * (k ? 0.0027 : 0.005);
      g.globalAlpha = 1 - k * 0.122;
      g.beginPath();
      for (let i = 0; i <= 480; i++) {
        const t = (i * Math.PI) / 240;
        const r =
          (158 +
            22 * this.energy +
            (56 + this.energy * 6) * Math.cos(petals * t + phase)) /
          500;
        const a = t + 0.39 * Math.sin(petals * t - phase * 0.7) + phase * 0.32;
        g.lineTo(w * r * Math.cos(a), h * r * Math.sin(a));
      }
      g.stroke();
    }
    g.restore();
  }
}
export function lattice(
  g: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  ink: string,
  n: number,
) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = g.fillStyle = ink;
  g.lineWidth = 1;
  g.globalAlpha = 0.21;
  g.beginPath();
  for (let i = 0; i < w; i += n) {
    g.moveTo(i, 0);
    g.lineTo(i, h);
  }
  for (let j = 0; j < h; j += n) {
    g.moveTo(0, j);
    g.lineTo(w, j);
  }
  g.stroke();
  g.globalAlpha = 0.53;
  for (let i = 0; i < w; i += n / 4) g.fillRect(i, h / 2 - 3, 1, 6);
  for (let i = 0; i < h; i += n / 4) g.fillRect(w / 2 - 3, i, 6, 1);
  g.restore();
}

/** Sand raked around the flower. Level strokes, parted by rings that follow
 * its outline. The rings open like water when the master sounds. */
export function sandGarden(
  g: Pen,
  w: number,
  h: number,
  ink: string,
  water: string,
  energy: number,
  still: boolean,
) {
  const x = w / 2,
    y = h * 0.46,
    rings = 7,
    step = 17;
  const ring = (r: number) => {
    g.beginPath();
    g.ellipse(x, y, h * 0.5 + r * 1.35, h * 0.36 + r, 0, 0, Math.PI * 2);
  };
  g.save();
  g.lineWidth = 1.6;
  g.strokeStyle = ink;
  g.globalAlpha = 0.22;
  // Every stroke of the rake stops where the rings begin.
  const a = h * 0.5 + rings * step * 1.35,
    b = h * 0.36 + rings * step;
  g.beginPath();
  for (let j = step / 2; j < h; j += step) {
    const d = (j - y) / b;
    const gap = Math.abs(d) < 1 ? a * Math.sqrt(1 - d * d) : 0;
    g.moveTo(0, j);
    if (gap) {
      g.lineTo(x - gap, j);
      g.moveTo(x + gap, j);
    }
    g.lineTo(w, j);
  }
  g.stroke();
  for (let i = 1; i <= rings; i++) {
    const near = 1 - i / (rings + 1);
    g.strokeStyle = ink;
    g.globalAlpha = 0.22 + 0.1 * near;
    ring(i * step);
    g.stroke();
    if (energy < 0.02) continue;
    g.strokeStyle = water;
    g.globalAlpha = Math.min(0.6, energy * near * 1.1);
    ring(i * step + (still ? 0 : energy * 5));
    g.stroke();
  }
  g.restore();
}
