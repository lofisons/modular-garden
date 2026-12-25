// The strip of what was just played. It remembers by itself; a hand only says
// from which bar it is worth keeping.
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { FEEL } from "../core/body.ts";
import { click } from "../core/clock.ts";
import { Memory, snapped, type Kept } from "../core/memory.ts";
import { useDrag, usePlace } from "./motion.ts";
import { clamp, useGesture, type Gesture, type LiveValue } from "./value.ts";
export { Memory, snapped, type Kept };

export type JustPlayedProps = Gesture<number> & {
  label: string;
  memory: Memory;
  /** The host's clock, in ticks. It may stop between phrases. */
  now: LiveValue;
  /** How many of its last bars are kept. */
  value: number;
  /** How many are in sight. */
  sight?: number;
  /** Said while there is nothing. */
  empty?: string;
  height?: number;
  className?: string;
};
export function JustPlayed({ label, memory, now, value, sight = 8, empty = "Toca algo: se queda aquí sin grabar.", height = 120, className, ...gesture }: JustPlayedProps) {
  const g = useGesture(gesture), root = useRef<HTMLDivElement>(null), out = useRef<SVGPathElement>(null), kept = useRef<SVGPathElement>(null), live = useRef<SVGPathElement>(null), lines = useRef<SVGPathElement>(null), frame = useRef<HTMLDivElement>(null), at = useRef(value), draw = useRef(() => {});
  draw.current = () => {
    const box = root.current, t = now.getSnapshot() ?? 0;
    if (!box) return;
    const w = box.clientWidth, h = box.clientHeight, bar = memory.bar, all = memory.notes, some = all.length > 0;
    box.toggleAttribute("data-some", some);
    // now is at the right; at rest, it is the bar line that closes the last phrase
    const close = memory.end(t), edge = Math.max(t, Math.min(close, t + bar)), per = w / (sight * bar), x = (k: number) => w - (edge - k) * per;
    const from = close - at.current * bar, p = all.map((n) => n.pitch), high = Math.max(...p, 66), low = Math.min(...p, 54), step = (h - 34) / Math.max(12, high - low + 1);
    let a = "", b = "", c = "", d = "";
    for (const n of all) {
      const end = n.held ? t : n.start + n.length, l = Math.max(0, x(n.start)), r = Math.max(l + 2, x(end) - 1);
      if (r <= 0) continue;
      const y = 24 + (high - n.pitch) * step, th = Math.max(3, step - 1), one = `M${l.toFixed(1)} ${y.toFixed(1)}H${r.toFixed(1)}v${th.toFixed(1)}H${l.toFixed(1)}z`;
      if (n.held) c += one; else if (end > from + bar / 8 || n.start >= from) b += one; else a += one;
    }
    for (let k = Math.ceil((edge - sight * bar) / bar) * bar; k <= edge; k += bar) d += `M${x(k).toFixed(1)} 0V${h}`;
    out.current!.setAttribute("d", a || "M0 0"); kept.current!.setAttribute("d", b || "M0 0"); live.current!.setAttribute("d", c || "M0 0"); lines.current!.setAttribute("d", d);
    const f = frame.current!, l = Math.max(0, x(from)), r = Math.min(w, x(close));
    f.hidden = !some || r < 12;
    f.style.transform = `translateX(${l.toFixed(1)}px)`; f.style.width = `${Math.max(0, r - l).toFixed(1)}px`;
  };
  usePlace(value, (v) => { at.current = v; draw.current(); }, { feel: FEEL.travel });
  useLayoutEffect(() => {
    const put = () => draw.current(), a = now.subscribe(put), b = memory.subscribe(put), o = new ResizeObserver(put);
    o.observe(root.current!); put();
    return () => { a(); b(); o.disconnect(); };
  }, [now, memory, sight]);
  const most = () => Math.max(1, Math.min(sight, memory.bars(now.getSnapshot() ?? 0)));
  const down = useDrag<HTMLDivElement>((e) => {
    if (!memory.notes.length) return null;
    const box = root.current!, r = box.getBoundingClientRect(), per = r.width / sight, was = value, close = frame.current!.getBoundingClientRect().right;
    const to = (e: { clientX: number }) => clamp(Math.ceil((close - e.clientX) / per - 0.12), 1, most());
    frame.current!.querySelector<HTMLElement>("[role=slider]")?.focus({ preventScroll: true });
    let last = was;
    const put = (v: number) => { if (v === last) return; click(0.5); g.change((last = v)); };
    // a press anywhere takes the bracket there
    if (!(e.target as Element).closest("[role=slider]")) put(to(e));
    return { move: (e) => put(to(e)), end(back) { if (last !== was) back ? g.back(was) : g.commit(last); } };
  });
  const key = (e: KeyboardEvent) => { const by = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 }[e.key], to = e.key === "Home" ? 1 : e.key === "End" ? most() : by && clamp(value + by, 1, most()); if (to == null) return; e.preventDefault(); if (to !== value) { click(0.4); g.set(to); } };
  return (
    <div ref={root} className={className ? `just ${className}` : "just"} style={{ height }} role="group" aria-label={label} onPointerDown={down}>
      <svg aria-hidden="true"><path ref={lines} className="just-lines" /><path ref={out} className="just-out" /><path ref={kept} className="just-kept" /><path ref={live} className="just-live" /></svg>
      <p>{empty}</p>
      <div ref={frame} className="just-frame" hidden><span role="slider" tabIndex={0} aria-label="Compases que se quedan" aria-valuemin={1} aria-valuemax={sight} aria-valuenow={value} aria-valuetext={`${value} ${value === 1 ? "compás" : "compases"}`} onKeyDown={key} /><b>{value === 1 ? "1 compás" : `${value} compases`}</b></div>
    </div>
  );
}
