// A value for each step, as bars: Kinu's strip under the keys. A hand that
// crosses them draws; one that goes up and down sets the one it is on.
import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import { useDrag } from "./motion.ts";
import { clamp } from "./value.ts";

export type ValuesProps = {
  label: string;
  /** Null has nothing to set: an empty step. */
  values: readonly (number | null)[];
  min?: number;
  max?: number;
  step?: number;
  /** What the bars start from: 1 for repeats, so that one is not nothing. */
  floor?: number;
  format?: (value: number) => string;
  onGestureStart?: () => void;
  onValue: (index: number, value: number) => void;
  onValuesCommitted?: () => void;
  className?: string;
};

export function Values({ label, values, min = 0, max = 1, step = 0.05, floor = min, format = String, onGestureStart, onValue, onValuesCommitted, className }: ValuesProps) {
  const root = useRef<HTMLDivElement>(null);
  const round = (v: number) => clamp(Number((Math.round((v - floor) / step) * step + floor).toFixed(6)), min, max);
  const down = useDrag<HTMLDivElement>((e) => {
    const bars = [...root.current!.querySelectorAll<HTMLElement>(".bar")], boxes = bars.map((b) => b.getBoundingClientRect());
    const was = values, now = [...values];
    let begun = false, last: { i: number; v: number } | null = null;
    const put = (i: number, v: number) => {
      if (now[i] == null || now[i] === v) return;
      if (!begun) { begun = true; onGestureStart?.(); }
      now[i] = v;
      onValue(i, v);
    };
    const go = (e: { clientX: number; clientY: number }) => {
      const x = e.clientX;
      let i = 0;
      boxes.forEach((b, k) => { if (Math.abs(x - (b.left + b.right) / 2) < Math.abs(x - (boxes[i].left + boxes[i].right) / 2)) i = k; });
      const v = floor + clamp((boxes[i].bottom - e.clientY) / boxes[i].height) * (max - floor);
      // a quick hand still draws a line through the ones it jumped
      const from = last ?? { i, v }, n = Math.abs(i - from.i);
      for (let k = n ? 1 : 0; k <= n; k++) put(from.i + Math.sign(i - from.i) * k, round(from.v + (v - from.v) * (n ? k / n : 1)));
      last = { i, v };
    };
    const near = (e.target as Element).closest<HTMLElement>('.bar[role="slider"]');
    near?.focus({ preventScroll: true });
    go(e);
    return {
      move: go,
      end(back) {
        if (back) was.forEach((v, i) => v != null && put(i, v));
        if (begun) onValuesCommitted?.();
      },
    };
  });
  const key = (e: KeyboardEvent<HTMLElement>, i: number) => {
    const v = values[i]!, by = e.shiftKey ? 4 : 1;
    const on = values.map((x, k) => (x == null ? -1 : k)).filter((k) => k >= 0), at = on.indexOf(i);
    const side = { ArrowLeft: on[at - 1], ArrowRight: on[at + 1] }[e.key];
    const to = { ArrowUp: v + step * by, ArrowDown: v - step * by, Home: min, End: max }[e.key];
    if (side != null) root.current!.querySelector<HTMLElement>(`[data-i="${side}"]`)?.focus();
    else if (to != null && round(to) !== v) { onGestureStart?.(); onValue(i, round(to)); onValuesCommitted?.(); }
    else if (to == null && !e.key.startsWith("Arrow")) return;
    e.preventDefault();
  };
  const first = values.findIndex((v) => v != null);
  return (
    <div ref={root} className={className ? `values ${className}` : "values"} role="group" aria-label={label} onPointerDown={down}>
      {values.map((v, i) => (
        <div
          key={i} className="bar" data-i={i}
          {...(v != null && { role: "slider", tabIndex: i === first ? 0 : -1, "aria-label": `${label}, paso ${i + 1}`, "aria-orientation": "vertical" as const, "aria-valuemin": min, "aria-valuemax": max, "aria-valuenow": v, "aria-valuetext": format(v), onKeyDown: (e: KeyboardEvent<HTMLElement>) => key(e, i) })}
          style={{ "--share": v == null ? 0 : (v - floor) / (max - floor) } as CSSProperties}
        >
          {v != null && <><i /><span aria-hidden="true">{format(v)}</span></>}
        </div>
      ))}
    </div>
  );
}
