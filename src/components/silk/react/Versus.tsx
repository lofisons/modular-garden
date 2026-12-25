// An idea against another. Both are one drawing: a note that changed has two
// places, and going from A to B is seeing it go. A hand can hold it halfway.
import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { FEEL, Register } from "../core/body.ts";
import { click, sleep, wake } from "../core/clock.ts";
import { paired, tallied, type Pair, type Struck } from "../core/pair.ts";
import { useDrag } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";
export { paired, tallied, type Pair, type Struck };

export type Side = "a" | "b";
export type VersusProps = {
  label: string;
  a: { name: string; notes: readonly Struck[] };
  b: { name: string; notes: readonly Struck[] };
  /** How long both are, in ticks. */
  total: number;
  /** Ticks in a bar, for its lines. */
  bar?: number;
  /** The one that is heard. */
  side: Side;
  /** Said as a hand crosses the middle, so that it is heard on the way. */
  onSide: (side: Side) => void;
  /** Where it goes, in ticks. */
  now: LiveValue;
  height?: number;
  className?: string;
};
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
export function Versus({ label, a, b, total, bar = 192, side, onSide, now, height = 190, className }: VersusProps) {
  const pairs = useMemo(() => paired(a.notes, b.notes), [a.notes, b.notes]), n = useMemo(() => tallied(pairs), [pairs]);
  const pitches = [...a.notes, ...b.notes].map((x) => x.pitch), high = Math.max(...pitches, 61) + 1, low = Math.min(...pitches, 60) - 1, rows = high - low + 1;
  const root = useRef<HTMLDivElement>(null), field = useRef<HTMLDivElement>(null), nodes = useRef<(HTMLElement | null)[]>([]), r = useMemo(() => new Register(side === "b" ? 1 : 0, { omega: 15, zeta: 0.66 }), []), late = useMemo(() => new Register(side === "b" ? 1 : 0, FEEL.register), []), held = useRef(false);
  const latest = useRef({ pairs, side });
  latest.current = { pairs, side };
  const place = (s: Struck) => [s.start / total, (high - s.pitch) / rows, s.length / total];
  const draw = useRef(() => {});
  draw.current = () => {
    const k = r.at, wide = field.current?.clientWidth ?? 0;
    root.current?.style.setProperty("--k", clamp(k).toFixed(4));
    latest.current.pairs.forEach((p, i) => {
      const e = nodes.current[i];
      if (!e) return;
      const A = place(p.a ?? p.b!), B = place(p.b ?? p.a!), at = (j: number) => A[j] + (B[j] - A[j]) * k, there = p.kind === "new" ? clamp(k) : p.kind === "gone" ? 1 - clamp(k) : 1;
      e.style.left = `${at(0) * 100}%`; e.style.top = `${at(1) * 100}%`; e.style.width = `${at(2) * 100}%`;
      e.style.setProperty("--there", there.toFixed(3));
      e.style.setProperty("--off", `${((late.at - k) * (p.kind === "moved" ? (B[0] - A[0]) * wide || 6 : 6)).toFixed(2)}px`);
    });
  };
  const go = (to: number) => { r.follow(to); late.follow(to); const d = () => draw.current(); wake(r, d); wake(late, d); };
  useLayoutEffect(() => draw.current(), [pairs, total, rows]);
  useLayoutEffect(() => { if (!held.current) go(side === "b" ? 1 : 0); }, [side]);
  useEffect(() => () => { sleep(r); sleep(late); }, [r, late]);
  useLayoutEffect(() => {
    const lit = new Set<HTMLElement>(), head = field.current!.querySelector<HTMLElement>(".versus-now")!;
    const put = () => {
      const t = now.getSnapshot(), { pairs, side } = latest.current;
      head.hidden = t == null;
      if (t != null) head.style.left = `${(t / total) * 100}%`;
      pairs.forEach((p, i) => { const e = nodes.current[i], s = p[side], on = t != null && !!s && t >= s.start && t < s.start + s.length; if (e && on !== lit.has(e)) { e.toggleAttribute("data-lit", on); on ? lit.add(e) : lit.delete(e); } });
    };
    put();
    const off = now.subscribe(put);
    return () => { off(); for (const e of lit) e.removeAttribute("data-lit"); };
  }, [now, total, pairs, side]);

  const down = useDrag<HTMLDivElement>((e) => {
    const was = latest.current.side, x = e.clientX, w = field.current!.clientWidth * 0.55, from = r.at, t0 = e.timeStamp;
    let k = from, went = false, speed = 0, px = x, pt = t0;
    return {
      move(e) {
        if (!went && Math.abs(e.clientX - x) < 4) return;
        if (!went) { went = true; held.current = true; sleep(r); }
        speed = speed * 0.5 + ((e.clientX - px) / Math.max(1, e.timeStamp - pt)) * 0.5; px = e.clientX; pt = e.timeStamp;
        k = clamp(from + (e.clientX - x) / w);
        r.snap(k); late.follow(k); draw.current(); wake(late, () => draw.current());
        const to: Side = k > 0.5 ? "b" : "a";
        if (to !== latest.current.side) { click(0.7); latest.current.side = to; onSide(to); }
      },
      end(back, at) {
        held.current = false;
        // a press goes to the other; a throw goes on by itself
        const to: Side = back ? was : !went ? (was === "a" ? "b" : "a") : at - pt < 60 && Math.abs(speed) > 0.45 ? (speed > 0 ? "b" : "a") : k > 0.5 ? "b" : "a";
        if (to !== latest.current.side) { click(0.7); onSide(to); }
        go(to === "b" ? 1 : 0);
      },
    };
  });
  const key = (e: KeyboardEvent) => { const to = ({ ArrowLeft: "a", ArrowUp: "a", ArrowRight: "b", ArrowDown: "b" } as Record<string, Side>)[e.key]; if (!to) return; e.preventDefault(); if (to !== side) { click(0.7); onSide(to); } root.current!.querySelector<HTMLElement>(`[data-side="${to}"]`)?.focus(); };
  const said = [n.moved && many(n.moved, "nota movida", "notas movidas"), n.new && many(n.new, "nueva", "nuevas"), n.gone && many(n.gone, "fuera", "fuera")].filter(Boolean).join(", ") || "Son iguales";
  const lines = Array.from({ length: Math.ceil(total / 48) - 1 }, (_, i) => (i + 1) * 48);
  return (
    <div ref={root} className={className ? `versus ${className}` : "versus"} style={{ "--rows": rows } as CSSProperties}>
      <div className="versus-top" role="radiogroup" aria-label={label} onKeyDown={key}>
        {(["a", "b"] as const).map((s) => <button key={s} type="button" role="radio" data-side={s} aria-checked={side === s} tabIndex={side === s ? 0 : -1} onClick={() => { if (side !== s) { click(0.7); onSide(s); } }}><b>{s.toUpperCase()}</b><span>{(s === "a" ? a : b).name}</span></button>)}
        <i className="versus-mark" aria-hidden="true" />
      </div>
      <div ref={field} className="versus-field" style={{ height }} onPointerDown={down} role="img" aria-label={`De ${a.name} a ${b.name}: ${said}`}>
        {lines.map((t) => <i key={t} className="versus-line" data-bar={t % bar ? undefined : ""} style={{ left: `${(t / total) * 100}%` }} />)}
        {/* where each one that changes is in the other */}
        {pairs.flatMap((p, i) => p.kind === "same" ? [] : ([p.a, p.b] as const).map((s, j) => { if (!s) return null; const [x, y, w] = place(s); return <i key={`${i}${j}`} className="versus-ghost" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%` }} />; }))}
        {pairs.map((p, i) => <i key={i} ref={(e) => { nodes.current[i] = e; }} className="versus-note" data-kind={p.kind} style={{ opacity: 0.55 + 0.45 * (p.b ?? p.a!).force! || 1 }} />)}
        <i className="versus-now" hidden />
      </div>
      <p className="versus-said">{said}</p>
    </div>
  );
}
