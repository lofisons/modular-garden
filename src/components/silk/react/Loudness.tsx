// How loud it is to an ear, against where it has to arrive: Kinu's Sonoridad
// and its history. The figure that leads is the whole; the bar is now.
import { useEffect, useRef, type CSSProperties } from "react";
import type { Loud, LoudSource } from "../core/loudness.ts";
import { useStretch } from "./Recorder.tsx";
import { clamp } from "./value.ts";

const said = (v: number | null) => (v == null ? "–" : v.toFixed(1).replace("-", "−").replace(".", ","));
/** Near enough: half a unit either way is what the norm allows. */
const NEAR = 0.5;
export type LoudnessProps = {
  label: string;
  source: LoudSource;
  /** Where it has to arrive, in LUFS. */
  target: number;
  /** What its true peak may not pass, in dBTP. */
  ceiling?: number;
  className?: string;
};
const LOW = 18, HIGH = 9;
/** Where a loudness lies on the bar: from 18 under its target to 9 over it. */
const onBar = (v: number | null, target: number) => (v == null ? 0 : clamp((v - target + LOW) / (LOW + HIGH)));

export function Loudness({ label, source, target, ceiling = -1, className }: LoudnessProps) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const n = root.current!, at = (k: string) => n.querySelector<HTMLElement>(`[data-k="${k}"]`)!, put = (k: string, w: string) => { const e = at(k); if (e.textContent !== w) e.textContent = w; };
    const paint = () => {
      const l: Loud = source.getSnapshot(), by = l.whole == null ? null : l.whole - target;
      put("whole", said(l.whole)); put("moment", said(l.moment)); put("short", said(l.short)); put("range", said(l.range)); put("peak", said(l.peak));
      const state = by == null ? "" : by > NEAR ? "over" : by < -NEAR ? "under" : "there";
      put("word", by == null ? "Aún no suena nada" : state === "there" ? "En su punto" : `${said(Math.abs(by))} LU ${by > 0 ? "de más" : "por debajo"}`);
      if (n.dataset.is !== state) n.dataset.is = state;
      at("peak").toggleAttribute("data-over", l.peak != null && l.peak > ceiling);
      n.style.setProperty("--moment", onBar(l.moment, target).toFixed(4));
      n.style.setProperty("--short", onBar(l.short, target).toFixed(4));
      n.style.setProperty("--whole", onBar(l.whole, target).toFixed(4));
      n.toggleAttribute("data-heard", l.whole != null);
    };
    paint();
    return source.subscribe(paint);
  }, [source, target, ceiling]);
  const marks = [-18, -12, -6, 0, 6];
  return (
    <div ref={root} className={className ? `loud ${className}` : "loud"} role="group" aria-label={label} style={{ "--aim": LOW / (LOW + HIGH) } as CSSProperties}>
      <div className="loud-whole"><span className="legend">Integrada</span><strong><b data-k="whole" /><small>LUFS</small></strong><span className="loud-word" data-k="word" /></div>
      <dl>{([["moment", "Momento", "LUFS"], ["short", "Últimos 3 s", "LUFS"], ["range", "Rango", "LU"], ["peak", "Pico real", "dBTP"]] as const).map(([k, w, u]) => <div key={k}><dt className="legend">{w}</dt><dd><b data-k={k} /><small>{u}</small></dd></div>)}</dl>
      <div className="loud-bar" aria-hidden="true">
        <span className="loud-way"><i className="moment-of" /><i className="short-of" /><i className="whole-of" /><i className="aim-of" /></span>
        <span className="loud-scale">{marks.map((m) => <span key={m} data-aim={m ? undefined : ""} style={{ left: `${((m + LOW) / (LOW + HIGH)) * 100}%` }}>{said(target + m).replace(",0", "")}</span>)}</span>
      </div>
    </div>
  );
}

/** How loud it has been: each moment, the last 3 s over them, the target dashed and the whole as a line. */
export function LoudnessTrace({ label, source, target, height = 120, className }: Omit<LoudnessProps, "ceiling"> & { height?: number }) {
  const box = useRef<HTMLDivElement>(null), line = useRef<SVGPathElement>(null), under = useRef<SVGPathElement>(null), whole = useRef<SVGLineElement>(null), long = useRef<HTMLSpanElement>(null), paint = useRef(() => {});
  const stretch = useStretch(20, () => paint.current()), y = (v: number) => 6 + (1 - onBar(v, target)) * (height - 12);
  useEffect(() => {
    let w = box.current!.clientWidth, told = "";
    paint.current = () => {
      const { trace, whole: all } = source.getSnapshot(), span = stretch.for(trace.length / 10) * 10, n = trace.length, each = Math.max(1, Math.floor(span / w));
      const x = (i: number) => ((i / span) * w).toFixed(1);
      // the loudest of what falls on a point: nothing that was over is lost from sight
      const way = (k: 0 | 1, shut: boolean) => {
        let d = "", open = -1;
        for (let i = 0; i < n; i += each) {
          let v = -Infinity;
          for (let j = i; j < Math.min(n, i + each); j++) v = Math.max(v, trace[j][k] ?? -Infinity);
          if (v === -Infinity) { if (shut && open >= 0) d += `V${height}H${x(open)}Z`; open = -1; continue; }
          d += `${open < 0 ? "M" : "L"}${x(i)} ${y(v).toFixed(1)}`;
          if (open < 0) open = i;
        }
        return (shut && open >= 0 ? `${d}V${height}H${x(open)}Z` : d) || "M0 0";
      };
      line.current!.setAttribute("d", way(1, false)); under.current!.setAttribute("d", way(0, true));
      const l = whole.current!;
      l.style.display = all == null ? "none" : "";
      if (all != null) { l.setAttribute("y1", String(y(all))); l.setAttribute("y2", String(y(all))); }
      const s = Math.floor(n / 10), word = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      if (word !== told) long.current!.textContent = told = word;
    };
    const size = new ResizeObserver(() => { w = box.current!.clientWidth; paint.current(); });
    size.observe(box.current!);
    paint.current();
    const off = source.subscribe(() => paint.current());
    return () => { off(); size.disconnect(); paint.current = () => {}; };
  }, [source, target, height, stretch]);
  return (
    <div ref={box} className={className ? `loud-trace ${className}` : "loud-trace"} role="img" aria-label={label} style={{ height }}>
      <svg width="100%" height={height}><line className="aim-line" x1="0" x2="100%" y1={y(target)} y2={y(target)} /><path className="under-of" ref={under} /><path className="way-of" ref={line} /><line className="whole-line" ref={whole} x1="0" x2="100%" /></svg>
      <span className="legend" style={{ top: y(target) - 17 }}>{said(target).replace(",0", "")} LUFS</span><span ref={long} className="long-of" />
    </div>
  );
}
