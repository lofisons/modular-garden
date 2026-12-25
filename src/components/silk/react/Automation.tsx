// What moves by itself along the time: LOWKEY-FM's curve under the song. It
// looks through the same view as the clips, so a point stands under what it
// moves. Press to put a point, carry it, and pull the middle of a way to
// bend it. All in the colour of what something else moves.
import { useContext, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { added, bendFor, bent, curved, shifted, valueAt, without, type AutoPoint } from "../core/automation.ts";
import { click } from "../core/clock.ts";
import { place, snap } from "../core/time.ts";
import type { View } from "../core/view.ts";
import { Now, useSight } from "./Board.tsx";
import { useGlide } from "./Field.tsx";
import { Counted } from "./meter.ts";
import { useDrag } from "./motion.ts";
import { clamp, useGesture, type Gesture, type LiveValue } from "./value.ts";

export type AutomationProps = Gesture<AutoPoint[]> & {
  label: string;
  view: View;
  /** In their order. Values are shares, 0..1. */
  points: readonly AutoPoint[];
  /** What it is worth while it has no points. */
  base: number;
  now: LiveValue;
  /** Ticks that a point lands on. With Ctrl or ⌘ held, every tick. */
  grid: number;
  /** A share as it is said: "−6 dB". */
  format: (share: number) => string;
  /** Names for the new points. */
  name: () => string;
  /** Where its lines lie, as shares, with a word if they have one. */
  rules?: readonly { at: number; word?: string }[];
  height?: number;
  tone?: string;
  className?: string;
};
const PAD = 12, WIDE = 48, TALL = 14;
const QUARTERS = [0, 0.25, 0.5, 0.75, 1].map((at) => ({ at }));

export function Automation({ label, view, points: real, base, now, grid, format, name, rules = QUARTERS, height = 180, tone, className, ...gesture }: AutomationProps) {
  const time = useContext(Counted), g = useGesture(gesture), [size, setSize] = useState({ w: 0, from: 0, span: 1 }), [held, setHeld] = useState<string | null>(null), tap = useRef({ id: "", at: 0 });
  const node = useSight(view, (w) => { const s = view.getSnapshot(); setSize((o) => (o.w === w && o.from === s.from && o.span === s.span ? o : { w, ...s })); });
  // an undo is there at once, and the drawing travels to it
  const flat = useGlide(real.flatMap((p) => [p.at / view.total, p.value, ((p.bend ?? 0) + 1) / 2]), held != null);
  const points = real.map((p, i): AutoPoint => ({ ...p, at: flat[i * 3] * view.total, value: flat[i * 3 + 1], bend: flat[i * 3 + 2] * 2 - 1 }));
  const room = height - 2 * PAD, y = (v: number) => PAD + (1 - v) * room, x = (t: number) => ((t - size.from) / size.span) * size.w;
  const latest = useRef(real);
  latest.current = real;

  const down = useDrag<HTMLDivElement>((e) => {
    const box = node.current!.getBoundingClientRect(), s = view.getSnapshot(), was = [...real], touch = e.pointerType === "touch";
    const tick = (x: number) => s.from + ((x - box.left) / box.width) * s.span, level = (y: number) => clamp(1 - (y - box.top - PAD) / room);
    const land = (t: number, e: { ctrlKey: boolean; metaKey: boolean }) => clamp(e.ctrlKey || e.metaKey ? Math.round(t) : snap(t, grid), 0, view.total);
    const grip = (e.target as Element).closest<HTMLElement>("[data-id]"), bend = grip?.dataset.bend != null, x0 = e.clientX, y0 = e.clientY;
    let id = grip?.dataset.id ?? "", last = was, moved = false;
    const put = (next: AutoPoint[]) => { last = next; g.change(next); };
    if (id && e.altKey && !bend) { click(0.8); g.set(without(was, id)); return null; }
    grip?.focus({ preventScroll: true });
    if (bend) {
      const i = was.findIndex((p) => p.id === id), a = was[i], b = was[i + 1], off = y0 - box.top - y(a.value + (b.value - a.value) * curved(0.5, a.bend));
      setHeld(id + "~");
      click(0.5);
      return {
        move(e) { if (!moved && Math.abs(e.clientY - y0) < 3) return; moved = true; put(bent(was, id, bendFor((level(e.clientY - off) - a.value) / (b.value - a.value)))); },
        end(back) { setHeld(null); if (moved) return back ? g.back(was) : g.commit(last); if (!back && twice(id + "~") && a.bend) g.set(bent(was, id, 0)); },
      };
    }
    let from = was.find((p) => p.id === id), at = from?.at ?? 0, v = from?.value ?? 0, lx = x0, ly = y0, start: readonly AutoPoint[] = was;
    const add = (e: { clientX: number; clientY: number; ctrlKey: boolean; metaKey: boolean }) => {
      id = name();
      at = land(tick(x0), e);
      v = level(y0);
      start = added(was, { id, at, value: v });
      tap.current.id = "";
      click(0.8);
      setHeld(id);
      put([...start]);
    };
    // a finger may only be passing by: it puts its point when it leaves
    if (!from && !touch) { add(e); moved = true; }
    if (from) { setHeld(id); click(0.5); }
    return {
      move(e) {
        if (!id) return;
        if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < (touch ? 5 : 2)) return;
        moved = true;
        const k = e.shiftKey ? 0.2 : 1;
        at += ((e.clientX - lx) / box.width) * s.span * k; v += (-(e.clientY - ly) / room) * k;
        v = clamp(v, -0.3, 1.3); lx = e.clientX; ly = e.clientY;
        put(shifted(start, id, land(at, e), v, view.total));
      },
      end(back) {
        setHeld(null);
        if (!id) { if (!back) { add(e); setHeld(null); g.commit(last); } return; }
        if (moved) return back ? g.back(was) : g.commit(last);
        if (!back && twice(id)) { click(0.8); g.set(without(was, id)); }
      },
    };
  });
  const twice = (id: string) => { const t = performance.now(), yes = tap.current.id === id && t - tap.current.at < 340; tap.current = { id: yes ? "" : id, at: t }; return yes; };
  const reach = (id: string) => requestAnimationFrame(() => node.current?.querySelector<HTMLElement>(id ? `[data-id="${id}"]:not([data-bend])` : ":scope")?.focus({ preventScroll: true }));

  const key = (e: KeyboardEvent, p: AutoPoint, i: number) => {
    const by = e.shiftKey ? 0.01 : 0.05, to = { ArrowRight: [grid, 0], ArrowLeft: [-grid, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[e.key];
    if (to) g.set(shifted(real, p.id, e.shiftKey && to[0] ? p.at + Math.sign(to[0]) : p.at + to[0], p.value + to[1], view.total));
    else if (e.key === "Delete" || e.key === "Backspace") { g.set(without(real, p.id)); reach((real[i + 1] ?? real[i - 1])?.id ?? ""); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const bendKey = (e: KeyboardEvent, p: AutoPoint, up: number) => {
    const by = { ArrowUp: up, ArrowDown: -up }[e.key];
    if (by) g.set(bent(real, p.id, (p.bend ?? 0) + by * 0.1)); else if (e.key === "Delete" || e.key === "Backspace") g.set(bent(real, p.id, 0)); else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const ground = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || e.key !== "Enter") return;
    e.preventDefault();
    const s = view.getSnapshot(), t = now.getSnapshot(), at = snap(t != null && t >= s.from && t <= s.from + s.span ? t : s.from + s.span / 2, grid), id = name();
    g.set(added(real, { id, at, value: valueAt(real, at, base) }));
    reach(id);
  };

  // the way, a step every few px where it bends
  const line = useMemo(() => {
    if (!points.length) return "";
    const at = (t: number, v: number) => `${x(t).toFixed(1)} ${y(v).toFixed(2)}`, out = [`M${Math.min(0, x(points[0].at)).toFixed(1)} ${y(points[0].value)}L${at(points[0].at, points[0].value)}`];
    points.forEach((a, i) => {
      const b = points[i + 1];
      if (!b) return out.push(`H${Math.max(size.w, x(a.at)).toFixed(1)}`);
      const n = Math.abs(a.bend ?? 0) > 0.004 && b.at > a.at ? Math.min(400, Math.ceil((x(b.at) - x(a.at)) / 3)) : 1;
      for (let k = 1; k <= n; k++) out.push(`L${at(a.at + ((b.at - a.at) * k) / n, a.value + (b.value - a.value) * curved(k / n, a.bend))}`);
    });
    return out.join("");
  }, [flat, size, height, real.length]);
  const edge = (t: number) => (x(t) < 44 ? "start" : x(t) > size.w - 44 ? "end" : undefined);
  return (
    <div ref={node} className={className ? `automation ${className}` : "automation"} role="group" tabIndex={0} aria-label={`${label}. Intro pone un punto`} data-held={held ? "" : undefined} style={{ height, "--bar": time.bar, "--beat": time.beat, "--cell": (grid / size.span) * size.w < 12 ? time.beat : grid, ...(tone && { "--own": tone }) } as CSSProperties} onPointerDown={down} onKeyDown={ground}>
      <i className="lines" />
      {size.w > 0 && (
        <svg width={size.w} height={height} aria-hidden="true">
          {rules.map((r) => <g key={r.at}><line className="rule" x1={0} x2={size.w} y1={y(r.at)} y2={y(r.at)} />{r.word && <text x={size.w - 6} y={y(r.at) + (r.at > 0.9 ? 15 : -6)} textAnchor="end">{r.word}</text>}</g>)}
          {points.length ? <><path className="under-of" d={`${line}V${height}H${Math.min(0, x(points[0].at))}Z`} /><path className="way-of" d={line} /></> : <line className="still-line" x1={0} x2={size.w} y1={y(base)} y2={y(base)} />}
        </svg>
      )}
      {points.map((p, i) => {
        const b = points[i + 1];
        if (!b || Math.abs(y(b.value) - y(p.value)) < TALL || x(b.at) - x(p.at) < WIDE) return null;
        return <span key={p.id + "~"} className="bend-of" data-id={p.id} data-bend="" data-held={held === p.id + "~" ? "" : undefined} role="slider" tabIndex={0} aria-label={`Curva después de ${place(real[i].at, time)}`} aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round((real[i].bend ?? 0) * 100)} onKeyDown={(e) => bendKey(e, real[i], b.value > p.value ? 1 : -1)} style={{ "--at": (p.at + b.at) / 2, top: y(p.value + (b.value - p.value) * curved(0.5, p.bend)) } as CSSProperties} />;
      })}
      {points.map((p, i) => (
        <span key={p.id} className="auto-point" data-id={p.id} data-held={held === p.id ? "" : undefined} data-brink={Math.abs(x(p.at)) < 5 ? "start" : Math.abs(x(p.at) - size.w) < 5 ? "end" : undefined} role="slider" tabIndex={0} aria-label={`Punto ${i + 1} de ${points.length}, en ${place(real[i].at, time)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(real[i].value * 100)} aria-valuetext={format(real[i].value)} onKeyDown={(e) => key(e, real[i], i)} style={{ "--at": p.at, top: y(p.value) } as CSSProperties}>
          <em data-edge={edge(p.at)} data-low={p.value > 0.72 ? "" : undefined} aria-hidden="true">{format(real[i].value)}<small>{place(real[i].at, time)}</small></em>
        </span>
      ))}
      <Now at={now} />
      <Here now={now} points={latest} real={real} base={base} y={y} />
    </div>
  );
}

/** Where the curve is as it is heard. */
function Here({ now, points, real, base, y }: { now: LiveValue; points: { current: readonly AutoPoint[] }; real: readonly AutoPoint[]; base: number; y: (v: number) => number }) {
  const node = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const n = node.current!, put = () => { const t = now.getSnapshot(); n.hidden = t == null; if (t == null) return; n.style.setProperty("--at", t.toFixed(2)); n.style.top = `${y(valueAt(points.current, t, base)).toFixed(1)}px`; };
    put();
    return now.subscribe(put);
  }, [now, base, y, real, points]);
  return <i ref={node} className="here-of" aria-hidden="true" />;
}

/** The figure that something else moves, as it is heard. */
export function Moved({ now, points, base, format, className }: { now: LiveValue; points: readonly AutoPoint[]; base: number; format: (share: number) => string; className?: string }) {
  const node = useRef<HTMLElement>(null), say = useRef(format);
  say.current = format;
  useLayoutEffect(() => {
    const n = node.current!, put = () => { const w = say.current(valueAt(points, now.getSnapshot() ?? 0, base)); if (n.textContent !== w) n.textContent = w; };
    put();
    return now.subscribe(put);
  }, [now, points, base]);
  return <strong ref={node} className={className ? `moved-of ${className}` : "moved-of"} />;
}
