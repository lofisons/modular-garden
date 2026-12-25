// A recording: its outline, the part of it that is heard, and how it comes in
// and goes. Outside that part it stays in grey, so that nothing seems lost.
import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { click } from "../core/clock.ts";
import { clock, outline, path, quiet } from "../core/time.ts";
import type { View } from "../core/view.ts";
import { Now, useSight } from "./Board.tsx";
import { useDrag } from "./motion.ts";
import { clamp, useGesture, type Gesture, type LiveValue } from "./value.ts";

/** In samples: where it begins and ends, and how long it takes to come in and to go. */
export type Cut = { from: number; to: number; fadeIn: number; fadeOut: number };
export type WaveProps = Gesture<Cut> & {
  label: string;
  /** One side of it, or both mixed. */
  data: Float32Array;
  rate: number;
  /** In samples. */
  view: View;
  value: Cut;
  now: LiveValue;
  /** Where a hand let go of the head, in samples. */
  onSeek?: (sample: number) => void;
  height?: number;
  tone?: string;
  className?: string;
};
const PARTS = [["from", "Inicio"], ["to", "Fin"], ["fadeIn", "Entrada"], ["fadeOut", "Salida"]] as const;
type Part = (typeof PARTS)[number][0];

export function Wave({ label, data, rate, view, value, now, onSeek, height = 170, tone, className, ...gesture }: WaveProps) {
  const [size, setSize] = useState({ w: 0, from: 0, span: 1 }), [head, setHead] = useState<number | null>(null), g = useGesture(gesture);
  const node = useSight(view, (w) => { const s = view.getSnapshot(); setSize((o) => (o.w === w && o.from === s.from && o.span === s.span ? o : { w, ...s })); });
  const { from, to, fadeIn, fadeOut } = value, half = (height - 28) / 2, least = Math.round(rate * 0.02);
  const swell = (x: number) => { const t = size.from + x * size.span; return clamp(fadeIn ? (t - from) / fadeIn : 1) * clamp(fadeOut ? (to - t) / fadeOut : 1); };
  const at = { from, to, fadeIn: from + fadeIn, fadeOut: to - fadeOut };

  const set = (part: Part, sample: number, near = Math.round(rate * 0.004)): Cut => {
    const s = Math.round(sample);
    if (part === "fadeIn") return { ...value, fadeIn: clamp(s - from, 0, to - from - fadeOut) };
    if (part === "fadeOut") return { ...value, fadeOut: clamp(to - s, 0, to - from - fadeIn) };
    const z = near ? quiet(data, clamp(s, 0, data.length), near) : s, a = part === "from" ? clamp(z, 0, to - least) : from, b = part === "to" ? clamp(z, from + least, data.length) : to, room = b - a;
    const i = Math.min(fadeIn, room), o = Math.min(fadeOut, room - i);
    return { from: a, to: b, fadeIn: i, fadeOut: o };
  };
  const latest = useRef(set);
  latest.current = set;
  const down = useDrag<HTMLDivElement>((e) => {
    const box = node.current!.getBoundingClientRect(), s = view.getSnapshot(), read = (x: number) => s.from + ((x - box.left) / box.width) * s.span, grip = (e.target as HTMLElement).closest<HTMLElement>("[data-part]"), was = value;
    if (!grip) {
      if (!onSeek) return null;
      let to = clamp(read(e.clientX), 0, data.length);
      setHead(to);
      return { move: (e) => setHead((to = clamp(read(e.clientX), 0, data.length))), end(back) { setHead(null); if (!back) onSeek(Math.round(to)); } };
    }
    const part = grip.dataset.part as Part, off = read(e.clientX) - at[part];
    let last = was;
    grip.focus({ preventScroll: true });
    grip.dataset.held = "";
    click(0.6);
    return {
      move(e) {
        const next = latest.current(part, read(e.clientX) - off, e.ctrlKey || e.metaKey ? 0 : undefined);
        if (next[part] === last[part]) return;
        g.change((last = next));
      },
      end(back) { delete grip.dataset.held; if (last === was) return; if (back) g.change(was); g.commit(back ? was : last); },
    };
  });
  const key = (e: KeyboardEvent, part: Part) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    g.set(set(part, at[part] + by * rate * (e.shiftKey ? 0.001 : 0.01), 0));
  };
  const pc = (s: number) => `${((s - size.from) / size.span) * 100}%`;
  const inside = clamp((from - size.from) / size.span) * 100, past = 100 - clamp((to - size.from) / size.span) * 100, end = size.from + size.span;
  return (
    <div ref={node} className={className ? `wave ${className}` : "wave"} role="group" aria-label={label} style={{ height, ...(tone && { "--own": tone }) } as CSSProperties} onPointerDown={down}>
      {size.w > 0 && (
        <svg width={size.w} height={height} aria-hidden="true">
          <g transform="translate(0 14)">
            <path className="all" d={path(outline(data, size.from, end, size.w), half)} />
            <path className="heard" style={{ clipPath: `inset(-20px ${past}% -20px ${inside}%)`, clipBox: "view-box" } as CSSProperties} d={path(outline(data, size.from, end, size.w, swell), half)} />
            <line x1={0} x2={size.w} y1={half} y2={half} />
          </g>
          {(fadeIn > 0 || fadeOut > 0) && <path className="swell" d={`M${((from - size.from) / size.span) * size.w} ${height - 1}L${((at.fadeIn - size.from) / size.span) * size.w} 8L${((at.fadeOut - size.from) / size.span) * size.w} 8L${((to - size.from) / size.span) * size.w} ${height - 1}`} />}
        </svg>
      )}
      {PARTS.map(([p, word]) => <span key={p} data-part={p} role="slider" tabIndex={0} aria-label={word} aria-valuemin={0} aria-valuemax={data.length} aria-valuenow={at[p]} aria-valuetext={clock((p === "fadeIn" ? fadeIn : p === "fadeOut" ? fadeOut : at[p]) / rate)} style={{ left: pc(at[p]) }} hidden={at[p] < size.from - 1 || at[p] > end + 1} onKeyDown={(e) => key(e, p)} />)}
      <Now at={now} />
      {head != null && <i className="now taken" style={{ "--at": head } as CSSProperties} />}
    </div>
  );
}
