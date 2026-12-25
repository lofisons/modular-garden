// A chord on the neck. The fingers go from one shape to the next, each on its
// string, and the strings sound: a press plays one, and across them it strums.
import { useEffect, useMemo, useRef, type PointerEvent } from "react";
import { FEEL } from "../core/body.ts";
import { click, sleep, wake } from "../core/clock.ts";
import { fretted, GUITAR, type Fingering } from "../core/harmony.ts";
import type { HitSource } from "../core/held.ts";
import { Pluck, swung } from "../core/string.ts";
import { usePlace } from "./motion.ts";
import { clamp } from "./value.ts";

export type FretsProps = {
  label: string;
  value: Fingering;
  /** The open strings, the lowest first. */
  strings?: readonly number[];
  /** Its fingers there are squares. */
  root?: number;
  /** A string was plucked, this hard. */
  onPluck?: (string: number, force: number) => void;
  /** What the music plucks. */
  hits?: HitSource<number>;
  className?: string;
};
const GAP = 34, TALL = 46, LEFT = 34, TOP = 34, ROWS = 4;
export function Frets({ label, value, strings = GUITAR, root, onPluck, hits, className }: FretsProps) {
  const n = strings.length, most = Math.max(0, ...value.frets.map((f) => f ?? 0)), first = most <= ROWS ? 1 : value.position, W = LEFT + GAP * (n - 1) + 26, H = TOP + TALL * ROWS + 14;
  const plucks = useMemo(() => strings.map((_, i) => new Pluck(1 - i / Math.max(1, n - 1))), [strings, n]), lines = useRef<(SVGPathElement | null)[]>([]), svg = useRef<SVGSVGElement>(null), now = useRef(value);
  now.current = value;
  const y = (fret: number) => TOP + (fret - first + 0.5) * TALL, x = (s: number) => LEFT + s * GAP;
  const ring = (s: number, force: number) => {
    const f = now.current.frets[s];
    if (f == null) return false;
    const p = plucks[s], stop = f ? TOP + (f - first + 0.5) * TALL : TOP;
    p.strike(force);
    // drawn lying down and stood up by the group: a string is one shape in every part
    wake(p, () => lines.current[s]?.setAttribute("d", swung(TOP, TOP + TALL * ROWS, 0, p.at * 5, stop)));
    return true;
  };
  const say = useRef(ring);
  say.current = ring;
  useEffect(() => hits?.subscribe((s, force) => { if (force) say.current(s, force); }), [hits]);
  useEffect(() => () => plucks.forEach(sleep), [plucks]);
  const play = (s: number, force: number) => { if (ring(s, force)) { click(force * 0.5); onPluck?.(s, force); } };
  const strum = () => strings.forEach((_, s) => setTimeout(() => play(s, 0.75), s * 28));
  const hand = useRef<{ id: number; x: number; t: number } | null>(null);
  const where = (e: PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * W; };
  const root_ = root;
  return (
    <button
      type="button" className={className ? `neck-of ${className}` : "neck-of"} aria-label={`${label}, ${fretted(value)}. Rasguear`}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const at = where(e), s = clamp(Math.round((at - LEFT) / GAP), 0, n - 1); hand.current = { id: e.pointerId, x: at, t: e.timeStamp }; if (Math.abs(at - x(s)) < GAP / 2) play(s, 0.7); }}
      onPointerMove={(e) => {
        const h = hand.current;
        if (h?.id !== e.pointerId) return;
        const to = where(e), dt = Math.max(4, e.timeStamp - h.t), force = clamp(0.35 + Math.abs(to - h.x) / dt / 2.2, 0.35), up = to > h.x;
        const passed = strings.map((_, s) => s).filter((s) => (up ? x(s) > h.x && x(s) <= to : x(s) < h.x && x(s) >= to));
        (up ? passed : passed.reverse()).forEach((s) => play(s, force));
        hand.current = { id: h.id, x: to, t: e.timeStamp };
      }}
      onPointerUp={() => { hand.current = null; }} onPointerCancel={() => { hand.current = null; }} onLostPointerCapture={() => { hand.current = null; }}
      onClick={(e) => { if (!e.detail) strum(); }}
      onKeyDown={(e) => { const s = Number(e.key); if (s >= 1 && s <= n && !e.repeat) play(n - s, 0.75); }}
    >
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {Array.from({ length: ROWS + 1 }, (_, i) => <line key={i} className="fret-line" x1={x(0)} x2={x(n - 1)} y1={TOP + i * TALL} y2={TOP + i * TALL} />)}
        {first === 1 ? <rect className="nut-of" x={x(0) - 1} y={TOP - 6} width={GAP * (n - 1) + 2} height={6} /> : <text className="fret-at" x={x(0) - 16} y={y(first) + 5} textAnchor="end">{first}</text>}
        {strings.map((_, s) => <g key={s} transform={`translate(${x(s)} 0) scale(-1 1) rotate(90)`}><path ref={(p) => { lines.current[s] = p; }} className="string-of" data-off={value.frets[s] == null ? "" : undefined} style={{ strokeWidth: 2.4 - (s / Math.max(1, n - 1)) * 1.4 }} d={swung(TOP, TOP + TALL * ROWS, 0, 0)} /></g>)}
        <Barre at={value.barre ? y(value.barre.fret) : null} from={value.barre ? x(value.barre.from) : x(0)} to={value.barre ? x(value.barre.to) : x(n - 1)} />
        {value.frets.map((f, s) => <Finger key={s} x={x(s)} y={f ? y(f) : TOP - 19} kind={f == null ? "mute" : f ? "down" : "open"} root={root_ != null && f != null && (strings[s] + f - root_) % 12 === 0} under={!!value.barre && f === value.barre.fret && s >= value.barre.from && s <= value.barre.to} />)}
      </svg>
    </button>
  );
}
function Finger({ x, y, kind, root, under }: { x: number; y: number; kind: "mute" | "open" | "down"; root: boolean; under: boolean }) {
  const node = useRef<SVGGElement>(null);
  usePlace(y, (at) => node.current?.setAttribute("transform", `translate(${x} ${at.toFixed(2)})`), { feel: FEEL.travel });
  return (
    <g ref={node} className="finger-of" data-kind={kind} data-under={under ? "" : undefined} data-root={root ? "" : undefined}>
      {kind === "mute" ? <path d="M-5-5 5 5M5-5-5 5" /> : root ? <rect x={kind === "open" ? -6 : -10} y={kind === "open" ? -6 : -10} width={kind === "open" ? 12 : 20} height={kind === "open" ? 12 : 20} /> : <circle r={kind === "open" ? 6 : 10.5} />}
    </g>
  );
}
function Barre({ at, from, to }: { at: number | null; from: number; to: number }) {
  const node = useRef<SVGRectElement>(null), last = useRef(at ?? 0);
  if (at != null) last.current = at;
  usePlace(last.current, (y) => node.current?.setAttribute("y", (y - 10.5).toFixed(2)), { feel: FEEL.travel });
  return <rect ref={node} className="barre-of" data-on={at == null ? undefined : ""} x={from - 10.5} width={to - from + 21} height={21} rx={10.5} />;
}
