import { rack, type Patch, type Rack } from "./engine";

export class Player {
  ctx?: AudioContext;
  engine?: Rack;
  timer?: number;
  next = 0;
  index = 0;
  draws = new Set<number>();
  constructor(public patch: Patch) {}
  start() {
    if (!this.ctx || !this.engine) {
      this.ctx = new AudioContext();
      this.engine = rack(this.ctx, this.patch);
    }
    void this.ctx.resume();
    return this.engine;
  }
  set(p: Patch) {
    this.patch = p;
    this.engine?.update(p);
  }
  run(show: (n: number) => void) {
    const engine = this.start(),
      c = this.ctx!;
    this.next = c.currentTime + 0.045;
    this.index = 0;
    const pump = () => {
      if (this.next < c.currentTime) this.next = c.currentTime + 0.01;
      while (this.next < c.currentTime + 0.14) {
        const i = this.index++;
        engine.schedule(i, this.next);
        const id = window.setTimeout(
          () => {
            this.draws.delete(id);
            show(i);
          },
          (this.next - c.currentTime) * 1000,
        );
        this.draws.add(id);
        this.next += 15 / this.patch.bpm;
      }
    };
    pump();
    this.timer = window.setInterval(pump, 28);
  }
  position() {
    if (!this.ctx || this.index === 0) return 0;
    return Math.max(
      0,
      this.index - ((this.next - this.ctx.currentTime) * this.patch.bpm) / 15,
    );
  }
  stop() {
    clearInterval(this.timer);
    this.index = 0;
    this.draws.forEach((id) => clearTimeout(id));
    this.draws.clear();
    if (this.engine && this.ctx) {
      const prev = this.ctx;
      this.engine.master.gain.setTargetAtTime(0, prev.currentTime, 0.012);
      setTimeout(() => void prev.close(), 100);
      this.ctx = undefined;
      this.engine = undefined;
    }
  }
}
