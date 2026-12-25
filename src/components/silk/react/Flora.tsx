// The figure of what sounds: a flower, or its chord as a rosette, a ring for each interval. It
// goes round only while something sounds, and a hand can turn it and throw it.
import { useEffect, useRef } from "react";
import { motion, sleep, wake } from "../core/clock.ts";
import { flower, RINGS, rosette } from "../core/flora.ts";
import { carry, push } from "../core/groove.ts";
import { useDrag } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";

export type FloraProps = { label: string; kind?: "flor" | "roseta"; /** The chord, from its root up in semitones: a ring for each interval, or one petal more than its notes. */ shape: readonly number[]; /** How loud it is, 0 to 1. */ level: LiveValue; /** Touched and not turned. */ onPress?: () => void; className?: string };
const FINE = RINGS * 720, LATE = 5;
export function Flora({ label, kind = "flor", shape, level, onPress, className }: FloraProps) {
  const canvas = useRef<HTMLCanvasElement>(null), latest = useRef({ kind, shape });
  const made = useRef<{ m: { step(dt: number): void; settle(): void; readonly resting: boolean }; s: { phase: number; spin: number; held: boolean; loud: ReturnType<typeof push>; mix: number }; draw: () => void; run: () => void; keep: () => void }>(null);
  if (!made.current) {
    const s = { phase: 0.4, spin: 0, held: false, loud: push(), mix: 1 }, points = Array.from({ length: LATE }, () => new Float32Array(FINE * 2)), old = new Float32Array(FINE * 2);
    let ink = "", tone = "", seen = 0;
    const draw = () => {
      const n = canvas.current, g = n?.getContext("2d");
      if (!n || !g) return;
      const w = n.width, h = n.height, r = Math.min(w, h) / 2, k = devicePixelRatio || 1, { kind, shape } = latest.current, e = clamp(s.loud.x);
      if (performance.now() - seen > 400) { const c = getComputedStyle(n); ink = c.getPropertyValue("--ink"); tone = c.getPropertyValue("--tone"); seen = performance.now(); }
      g.clearRect(0, 0, w, h); g.lineJoin = "round";
      const late = s.loud.x > 0.01 || Math.abs(s.spin) > 0.01 ? LATE : 1;
      for (let j = late - 1; j >= 0; j--) {
        const p = points[j], phase = s.phase - j * 0.055 * clamp(e * 2 + Math.abs(s.spin) * 0.2);
        kind === "flor" ? flower(p, Math.max(3, shape.length + 1), e, phase) : rosette(p, shape, e, phase);
        if (s.mix < 1) { const q = 1 - (1 - s.mix) ** 3; for (let i = 0; i < p.length; i++) p[i] = old[i] + (p[i] - old[i]) * q; }
        g.strokeStyle = j ? tone : ink; g.globalAlpha = j ? 0.62 - j * 0.11 : 1; g.lineWidth = (j ? 1 : kind === "flor" ? 2 : 1.25) * k;
        g.beginPath();
        for (let i = 0; i < FINE; i++) { const x = w / 2 + p[i * 2] * r * 0.94, y = h / 2 + p[i * 2 + 1] * r * 0.94; (kind === "flor" ? i : i % (FINE / RINGS)) ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      g.globalAlpha = 1;
    };
    const m = {
      step(dt: number) { s.loud.to = clamp(level.getSnapshot() ?? 0); carry(s.loud, dt, s.loud.to > s.loud.x ? 26 : 8, 1); if (!s.held) { s.phase += (s.loud.x * 1.1 + s.spin) * dt; s.spin *= Math.exp(-dt * 1.5); if (Math.abs(s.spin) < 0.02) s.spin = 0; } s.mix = Math.min(1, s.mix + dt * 3.2); },
      settle() { s.loud.x = s.loud.to = 0; s.spin = 0; s.mix = 1; },
      get resting() { return !s.held && !s.spin && s.mix >= 1 && s.loud.to < 0.004 && s.loud.x < 0.004; },
    };
    // what was drawn becomes what comes: the line itself goes from one chord to the next
    made.current = { m, s, draw, run: () => wake(m, draw), keep: () => { old.set(points[0]); s.mix = 0; } };
  }
  const { m, s, draw, run, keep } = made.current;
  const key = kind + shape.join();
  useEffect(() => { if (latest.current.kind + latest.current.shape.join() !== key) { keep(); latest.current = { kind, shape }; } run(); }, [key]);
  useEffect(() => {
    const n = canvas.current!, size = new ResizeObserver(() => { const r = n.getBoundingClientRect(), k = devicePixelRatio || 1; n.width = Math.round(r.width * k); n.height = Math.round(r.height * k); draw(); });
    size.observe(n);
    const look = matchMedia("(prefers-color-scheme: dark)"), again = () => run(); look.addEventListener("change", again);
    // the colours take a moment to arrive, also the first time
    let late = 0;
    const wear = () => { clearTimeout(late); late = window.setTimeout(() => { s.mix = 0.999; run(); }, 420); }, worn = new MutationObserver(wear); wear(); worn.observe(document.documentElement, { attributes: true }); worn.observe(document.body, { attributes: true });
    const off = level.subscribe(() => { if (!motion.still && (level.getSnapshot() ?? 0) > 0.004) run(); });
    return () => { size.disconnect(); worn.disconnect(); clearTimeout(late); look.removeEventListener("change", again); off(); sleep(m); };
  }, [level, m, s, draw, run]);
  const turn = useDrag<HTMLCanvasElement>((e) => {
    const r = e.currentTarget.getBoundingClientRect(), angle = (q: { clientX: number; clientY: number }) => Math.atan2(q.clientY - r.top - r.height / 2, q.clientX - r.left - r.width / 2), was = s.phase;
    let a = angle(e), t = e.timeStamp, v = 0, went = false;
    s.held = true; s.spin = 0; run();
    return {
      move(q) { const b = angle(q); let d = b - a; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; a = b; const dt = Math.max(1, q.timeStamp - t) / 1000; t = q.timeStamp; if (Math.hypot(q.clientX - e.clientX, q.clientY - e.clientY) > 5) went = true; s.phase += d * 3; v = v * 0.5 + ((d * 3) / dt) * 0.5; if (motion.still) draw(); },
      end(back, at) { s.held = false; if (!went && !back) onPress?.(); if (back) s.phase = was; else if (at - t < 90 && !motion.still) s.spin = clamp(v, -14, 14); run(); if (motion.still) draw(); },
    };
  });
  return <canvas ref={canvas} className={className ? `flora-of ${className}` : "flora-of"} role={onPress ? "button" : "img"} tabIndex={onPress ? 0 : undefined} aria-label={label} onPointerDown={turn} onKeyDown={onPress && ((e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPress(); } })} />;
}
