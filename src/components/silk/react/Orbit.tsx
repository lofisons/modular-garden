// A sequence that goes round, from Modular Garden. Each step stands as far out
// as it is high, and the line through them is the tune. A step is pulled out or
// in; the names round it are a ring, and turning it moves where it begins.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { FEEL } from "../core/body.ts";
import { click, motion, sleep, wake } from "../core/clock.ts";
import { carry, push } from "../core/groove.ts";
import { angleOf, between, outOf, spot, stepAt, trail } from "../core/orbit.ts";
import { useDrag } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";
import { say } from "../core/words.ts";

export type OrbitProps = {
  label: string;
  /** How high each is, from 0; null is a rest. */
  steps: readonly (number | null)[];
  /** The highest. */
  range?: number;
  /** What a height is called. */
  format?: (value: number) => string;
  onGestureStart?: () => void;
  onStep: (step: number, value: number | null) => void;
  onStepDone?: () => void;
  /** Turned by hand, so many places on. */
  onTurn?: (by: number) => void;
  /** Where it sounds, in steps and between them. */
  playing?: LiveValue;
  /** How loud it is, 0 to 1: the point swells with it. */
  level?: LiveValue;
  /** In the middle. */
  children?: ReactNode;
  className?: string;
};
const R = 200;
export function Orbit({ label, steps, range = 14, format = String, onGestureStart, onStep, onStepDone, onTurn, playing, level, children, className }: OrbitProps) {
  const n = steps.length, svg = useRef<SVGSVGElement>(null), line = useRef<SVGPathElement>(null), late = useRef<SVGPathElement>(null), dots = useRef<(SVGGElement | null)[]>([]), names = useRef<(SVGGElement | null)[]>([]), hand = useRef<SVGGElement>(null), focus = useRef<(SVGGElement | null)[]>([]), last = useRef<(number | null)[]>([]);
  const [held, setHeld] = useState<number | null>(null), latest = useRef({ steps, range });
  latest.current = { steps, range };
  // every step on its spring, the late ink on a slower one, and the turn of the whole
  const made = useRef<{ outs: ReturnType<typeof push>[]; inks: ReturnType<typeof push>[]; turn: ReturnType<typeof push>; free: boolean } & { step(dt: number): void; settle(): void; readonly resting: boolean }>(null);
  if (!made.current || made.current.outs.length !== n) {
    const outs = steps.map((v) => push(outOf(v, range))), inks = steps.map((v) => push(outOf(v, range))), turn = push(), all = [...outs, ...inks, turn];
    made.current = { outs, inks, turn, free: true, step(dt) { outs.forEach((p) => carry(p, dt, FEEL.travel.omega, FEEL.travel.zeta)); inks.forEach((p) => carry(p, dt, 12, 0.7)); if (this.free) carry(turn, dt, 24, 0.8); }, settle() { for (const p of all) { p.x = p.to; p.v = 0; } }, get resting() { return all.every((p) => Math.abs(p.x - p.to) < 0.0005 && Math.abs(p.v) < 0.002); } };
  }
  const m = made.current;
  const sound = () => {
    const at = playing?.getSnapshot() ?? null, g = hand.current;
    if (!g) return;
    g.style.visibility = at == null ? "hidden" : "";
    const step = at == null ? -1 : Math.floor(at) % n;
    dots.current.forEach((d, i) => { d?.toggleAttribute("data-live", i === step); names.current[i]?.toggleAttribute("data-live", i === step); });
    if (at == null) return;
    const a = angleOf(at, n) + m.turn.x, out = between(m.outs.map((p) => p.x), at) * R, [x, y] = spot(a, out), [ex, ey] = spot(a, R * 0.9), [ix, iy] = spot(a, R * 0.3), dot = g.children[1];
    g.children[0].setAttribute("d", `M${ix.toFixed(1)} ${iy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`);
    dot.setAttribute("cx", x.toFixed(1)); dot.setAttribute("cy", y.toFixed(1)); dot.setAttribute("r", (5 + 5 * clamp(level?.getSnapshot() ?? 0)).toFixed(2));
  };
  const draw = () => {
    const turn = `rotate(${((m.turn.x * 180) / Math.PI).toFixed(3)})`;
    line.current?.setAttribute("d", trail(m.outs.map((p) => p.x), R)); line.current?.setAttribute("transform", turn);
    late.current?.setAttribute("d", trail(m.inks.map((p) => p.x), R)); late.current?.setAttribute("transform", turn); if (late.current) late.current.style.visibility = m.resting ? "hidden" : "";
    for (let i = 0; i < n; i++) {
      const a = angleOf(i, n) + m.turn.x, [x, y] = spot(a, m.outs[i].x * R), [nx, ny] = spot(a, R * 0.985);
      for (const g of [dots.current[i], focus.current[i]]) g?.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      names.current[i]?.setAttribute("transform", `translate(${nx.toFixed(2)} ${ny.toFixed(2)})`);
    }
    sound();
  };
  const paint = useRef(draw), hear = useRef(sound);
  paint.current = draw; hear.current = sound;
  useEffect(() => {
    steps.forEach((v, i) => { m.outs[i].to = m.inks[i].to = outOf(v, range); if (held === i) { m.outs[i].x = m.outs[i].to; m.outs[i].v = 0; } if (last.current[i] !== v && held !== i) last.current[i] = v; });
    wake(m, () => paint.current());
    paint.current();
  }, [steps, range, m, held]);
  useEffect(() => () => sleep(m), [m]);
  useEffect(() => { const a = playing?.subscribe(() => hear.current()); hear.current(); return a; }, [playing]);
  const polar = (e: { clientX: number; clientY: number }) => { const r = svg.current!.getBoundingClientRect(), k = (2.24 * R) / r.width, x = (e.clientX - r.left - r.width / 2) * k, y = (e.clientY - r.top - r.height / 2) * k; return { out: Math.hypot(x, y) / R, angle: Math.atan2(x, -y) }; };
  /** The height a rest had before it was one. */
  const back = useRef<Record<number, number>>({});
  const flip = (i: number) => { const v = latest.current.steps[i]; onGestureStart?.(); if (v != null) back.current[i] = v; onStep(i, v == null ? (back.current[i] ?? Math.round(range / 3)) : null); onStepDone?.(); click(0.8); };
  const down = useDrag<SVGSVGElement>((e) => {
    const p = polar(e), count = n, near = ((Math.round(((p.angle - m.turn.x) / (Math.PI * 2)) * count) % count) + count) % count;
    if (p.out > 0.92 && onTurn) {
      let angle = p.angle, all = 0;
      m.free = false;
      return {
        move(q) { const a = polar(q).angle; let d = a - angle; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; angle = a; const was = Math.round((all / (Math.PI * 2)) * count); all += d; if (Math.round((all / (Math.PI * 2)) * count) !== was) click(0.6); m.turn.x = all; m.turn.to = 0; m.turn.v = 0; if (motion.still) paint.current(); else wake(m, () => paint.current()); },
        end(no) { m.free = true; const by = no ? 0 : Math.round((all / (Math.PI * 2)) * count); if (by) { const k = ((by % count) + count) % count; m.turn.x = all - (by / count) * Math.PI * 2; const outs = m.outs.map((o) => ({ ...o })), inks = m.inks.map((o) => ({ ...o })); outs.forEach((o, i) => Object.assign(m.outs[(i + k) % count], o)); inks.forEach((o, i) => Object.assign(m.inks[(i + k) % count], o)); if (k) onTurn(k); } wake(m, () => paint.current()); paint.current(); },
      };
    }
    if (p.out < 0.27) return null;
    const i = near, was = latest.current.steps[i], shift = m.outs[i].x - p.out, x0 = e.clientX, y0 = e.clientY;
    focus.current[i]?.focus({ preventScroll: true });
    // far from its point, the press is for the place itself
    const grip = Math.abs(shift) < 0.14 ? shift : 0;
    let now = was, went = false, begun = false;
    return {
      move(q) { if (!went && Math.hypot(q.clientX - x0, q.clientY - y0) < 5) return; if (!went) { went = true; setHeld(i); } const to = stepAt(polar(q).out + grip, range); if (to === now) return; if (!begun) { begun = true; onGestureStart?.(); } now = to; click(0.35); onStep(i, to); },
      end(no) { setHeld(null); if (went) { if (begun) { if (no) onStep(i, was); onStepDone?.(); } } else if (!no) flip(i); },
    };
  });
  const key = (e: KeyboardEvent, i: number) => {
    const v = steps[i], by = { ArrowUp: 1, ArrowDown: -1, PageUp: 7, PageDown: -7 }[e.key], to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[e.key];
    if (to != null && e.altKey && onTurn && e.key.startsWith("Arrow")) onTurn(e.key === "ArrowRight" ? 1 : n - 1);
    else if (to != null) focus.current[(to + n) % n]?.focus();
    else if (by) { onGestureStart?.(); onStep(i, v == null ? 0 : clamp(v + by, 0, range)); onStepDone?.(); }
    else if (e.key === "Enter" || e.key === " " || e.key === "Delete" || e.key === "Backspace") { if (v != null || e.key === "Enter" || e.key === " ") flip(i); }
    else return;
    e.preventDefault();
  };
  return (
    <div className={className ? `orbit-of ${className}` : "orbit-of"} role="group" aria-label={label}>
      <svg ref={svg} viewBox={`${-1.12 * R} ${-1.12 * R} ${2.24 * R} ${2.24 * R}`} onPointerDown={down}>
        <circle className="orbit-band" r={R * 1.085} /><circle className="orbit-band" r={R * 0.89} />
        {[0, 7, 14, 21].filter((v) => v <= range).map((v) => <circle key={v} className="orbit-guide" r={outOf(v, range) * R} />)}
        {steps.map((_, i) => { const [a, b] = spot(angleOf(i, n), R * 0.3), [c, d] = spot(angleOf(i, n), R * 0.89); return <line key={i} className="orbit-ray" x1={a} y1={b} x2={c} y2={d} />; })}
        <path ref={late} className="orbit-late" /><path ref={line} className="orbit-line" />
        <g ref={hand} className="orbit-hand" style={{ visibility: "hidden" }}><path /><circle /></g>
        {steps.map((v, i) => <g key={i} ref={(g) => { dots.current[i] = g; }} className="orbit-dot" data-rest={v == null ? "" : undefined} data-held={held === i ? "" : undefined}><rect x={-5.5} y={-5.5} width={11} height={11} /></g>)}
        {steps.map((v, i) => <g key={i} ref={(g) => { names.current[i] = g; }} className="orbit-name" data-rest={v == null ? "" : undefined}><text>{v == null ? "·" : format(v)}</text></g>)}
        {steps.map((v, i) => <g key={i} ref={(g) => { focus.current[i] = g; }} className="orbit-seat" role="slider" tabIndex={i ? -1 : 0} aria-label={`${say("Paso", "Step")} ${i + 1}`} aria-valuemin={0} aria-valuemax={range} aria-valuenow={v ?? 0} aria-valuetext={v == null ? say("Silencio", "Rest") : format(v)} onKeyDown={(e) => key(e, i)}><circle r={22} /></g>)}
      </svg>
      {children && <div className="orbit-hub">{children}</div>}
    </div>
  );
}
