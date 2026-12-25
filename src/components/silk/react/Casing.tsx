// The body of an instrument, as lofisounds draws one: an outline for the body,
// hairlines for its details, nothing filled and nothing under it. It is there
// to be found, not to be looked at; colour is for what the cables carry.
import { useRef, type CSSProperties, type ReactNode } from "react";
import { usePaint, type Source } from "./Curves.tsx";
import { usePlace } from "./motion.ts";

/** How many times `value` has changed. */
function useTurns(value: unknown) {
  const last = useRef({ value, n: 0 });
  if (last.current.value !== value) last.current = { value, n: last.current.n + 1 };
  return last.current.n;
}

export type ScrewHead = "ranura" | "cruz" | "hexagonal" | "estrella" | "remache";
const ring = (n: number, r: (i: number) => number) => Array.from({ length: n }, (_, i) => { const a = (i * 2 * Math.PI) / n; return `${(12 + r(i) * Math.sin(a)).toFixed(1)},${(12 - r(i) * Math.cos(a)).toFixed(1)}`; }).join(" ");
const STAR = ring(12, (i) => (i % 2 ? 3.2 : 5.4)), HEX = ring(6, () => 5);
/** `turn`: each whole one is a turn, and it goes there. */
export function Screw({ head = "ranura", turn = 0, rest = 20, size = 11 }: { head?: ScrewHead; turn?: number; /** How it was left, in degrees. */ rest?: number; size?: number }) {
  const g = useRef<SVGGElement>(null);
  usePlace(turn, (t) => g.current?.setAttribute("transform", `rotate(${(t * 360 + rest).toFixed(1)} 12 12)`), { feel: { omega: 13, zeta: 0.8 } });
  return (
    <svg className="screw" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx={12} cy={12} r={10.5} />
      <g ref={g}>
        {head === "ranura" && <path d="M4 12h16" />}
        {head === "cruz" && <path d="M6 12h12M12 6v12" />}
        {head === "hexagonal" && <polygon points={HEX} />}
        {head === "estrella" && <polygon points={STAR} />}
        {head === "remache" && <circle cx={12} cy={12} r={4.5} />}
      </g>
    </svg>
  );
}

/** A row of short strokes: where the air goes. With a `level`, 0 to 1, it is a meter too, and as many are lit. */
export function Grille({ count = 14, level }: { count?: number; level?: Source<number> }) {
  const g = usePaint<number, SVGPathElement>(level, (n, v) => n.setAttribute("d", strokes(level ? Math.round(Math.min(1, Math.max(0, v)) * count) : 0)));
  return <svg className="grille" width={count * 5} height={12} aria-hidden="true"><path d={strokes(count)} /><path ref={g} className="lit-of" /></svg>;
}
const strokes = (n: number) => Array.from({ length: n }, (_, i) => `M${i * 5 + 1} 0v12`).join("");

/** What it is hearing: one line, and the same line printed again a little off. */
export function Trace({ label, source, height = 76 }: { label: string; source: Source<Float32Array | null>; height?: number }) {
  const g = usePaint<Float32Array | null, SVGGElement>(source, (n, v) => {
    let d = "M0 50H400";
    if (v?.length) { const k = 400 / (v.length - 1); d = Array.from(v, (y, i) => `${i ? "L" : "M"}${(i * k).toFixed(1)} ${(50 - Math.max(-1, Math.min(1, y)) * 46).toFixed(1)}`).join(""); }
    for (const p of n.children) p.setAttribute("d", d);
  });
  return <svg className="trace-of" role="img" aria-label={label} width="100%" height={height} viewBox="0 0 400 100" preserveAspectRatio="none"><g ref={g}><path className="again-of" vectorEffect="non-scaling-stroke" transform="translate(2 4)" /><path vectorEffect="non-scaling-stroke" /></g></svg>;
}

/** Where a lead of a Rack goes in: `at` is how far down its side, 0 to 1. */
export type Port = { id: string; side: "left" | "right"; at?: number };
const Plug = ({ id, side, at = 0.5 }: Port) => (
  <svg className="port-of" data-port={id} data-side={side} style={{ top: `${at * 100}%` }} width={30} height={20} viewBox="0 0 30 20" aria-hidden="true">
    <g transform={side === "left" ? "matrix(-1 0 0 1 30 0)" : undefined}><path className="shell-of" d="M0 1.500h21v17H0zM21 4.500h7.500v11H21z" /><path d="M5 5v10M8.500 5v10M12 5v10M15.500 5v10" /></g>
  </svg>
);

export type CasingProps = {
  name?: ReactNode; /** Its name again, in katakana. */ kana?: string;
  /** What is at the other end of its name. */
  right?: ReactNode;
  /** A line down each side, as a thing that goes in a rack has. */
  ears?: boolean;
  screws?: ScrewHead | false; ports?: readonly Port[];
  label?: string; children?: ReactNode; className?: string;
};
export function Casing({ name, kana, right, ears = false, screws = "ranura", ports, label, children, className }: CasingProps) {
  const turn = useTurns(screws);
  return (
    <section className={["casing", className].filter(Boolean).join(" ")} data-ears={ears || undefined} aria-label={label ?? (typeof name === "string" ? name : undefined)}>
      {screws && [-45, -20, 30, -60].map((rest, i) => <span key={i} className="screw-at"><Screw head={screws} turn={turn} rest={rest} /></span>)}
      {(name || right) && <div className="nameplate"><div className="maker"><b>{name}</b>{kana && <span aria-hidden="true">{kana}</span>}</div>{right}</div>}
      {children}
      {ports?.map((p) => <Plug key={p.id} {...p} />)}
    </section>
  );
}

/** A plate with its two lines, riveted. */
export const Plaque = ({ name, serial, screws = "remache" }: { name: string; serial: string; screws?: ScrewHead }) => (
  <div className="plaque"><Screw head={screws} size={9} rest={15} /><div><b>{name}</b><span>{serial}</span></div><Screw head={screws} size={9} rest={48} /></div>
);

/** A lamp the size of a letter, in ink. How bright is the signal itself, never eased. `tone` only where the colour says something its word does not. */
export function Lamp({ label, shape = "redondo", tone, on = 0, level }: { label: string; shape?: "redondo" | "capsula" | "cuadrado"; tone?: string; /** 0 to 1. */ on?: number; level?: Source<number> }) {
  const lit = usePaint<number, HTMLElement>(level, (n, v) => { n.style.opacity = String(Math.min(1, Math.max(0, v))); });
  return <span className="lamp-of"><span className="lens" data-shape={shape} style={tone ? ({ "--glow": tone } as CSSProperties) : undefined}><i ref={lit} style={level ? undefined : { opacity: on }} /></span><span>{label}</span></span>;
}
