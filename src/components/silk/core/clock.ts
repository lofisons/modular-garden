// One clock for everything that moves. A thing asks for frames only while it
// is not at rest, and with reduced motion it is in its place at once.
type Mover = { step(dt: number): unknown; settle(): void; readonly resting: boolean };
type Draw = () => void;

const asked = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
export const motion = { on: true, get still() { return !this.on || asked.matches; } };

/** What a click feels like, if the app gives it one: `feel.tick(force)`. Silent by default. */
export const feel: { tick: ((force: number) => void) | null } = { tick: null };
export const click = (force = 1) => feel.tick?.(force);

const live = new Map<Mover, Draw>();
let raf = 0, last = 0;
function tick(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const [m, draw] of live) {
    m.step(dt);
    if (m.resting) live.delete(m);
    draw();
  }
  raf = live.size ? requestAnimationFrame(tick) : 0;
}
/** Draws `m` until it rests. */
export function wake(m: Mover, draw: Draw) {
  if (motion.still) {
    m.settle();
    live.delete(m);
    return draw();
  }
  live.set(m, draw);
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }
}
/** Stops drawing it where it is: it left the page, or something else draws it. */
export const sleep = (m: Mover) => void live.delete(m);
