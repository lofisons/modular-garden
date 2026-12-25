// A metronome drawn with a line. Its weight is the tempo: the higher, the
// slower. A push starts it, a hand on its rod stops it, and it comes to rest
// as a rod does. Beside it, the beats and how hard each is struck.
import { useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { accentsOf, LEAST, lean, MOST, Taps, tempoAt, tempoName, weightAt, type Accent } from "../core/beat.ts";
import { Register } from "../core/body.ts";
import { click, sleep, wake } from "../core/clock.ts";
import { Key, type KeyProps } from "./Key.tsx";
import { useDrag, usePlace } from "./motion.ts";
import { clamp, useGesture, type Gesture, type LiveValue } from "./value.ts";
export { accentsOf, tempoName, type Accent };

export type MetronomeProps = Gesture<number> & {
  label: string;
  /** Beats a minute. */
  value: number;
  min?: number;
  max?: number;
  /** The beats since it began, with their part; null while it is still. */
  now: LiveValue;
  /** A hand pushed its rod. */
  onPush?: () => void;
  /** A hand took it while it went. */
  onHold?: () => void;
  className?: string;
};
const X = 130, Y = 262, FAR = 222, NEAR = 62, WIDE = 23, MARKS = [40, 60, 80, 100, 120, 160, 208];
export function Metronome({ label, value, min = LEAST, max = MOST, now, onPush, onHold, className, ...gesture }: MetronomeProps) {
  const g = useGesture(gesture), svg = useRef<SVGSVGElement>(null), rod = useRef<SVGGElement>(null), late = useRef<SVGGElement>(null), weights = useRef<(SVGGElement | null)[]>([]);
  const swing = useMemo(() => new Register(0, { omega: 8, zeta: 0.13 }), []), wide = useMemo(() => new Register(0, { omega: 7, zeta: 1 }), []), at = useRef({ a: 0, was: 0, hand: false });
  const far = (bpm: number) => FAR - weightAt(bpm, min, max) * (FAR - NEAR), latest = useRef(value);
  latest.current = value;
  const draw = (a: number, b: number) => { at.current.a = a; rod.current?.setAttribute("transform", `rotate(${a.toFixed(3)} ${X} ${Y})`); late.current?.setAttribute("transform", `rotate(${b.toFixed(3)} ${X} ${Y})`); };
  usePlace(far(value), (r) => { for (const n of weights.current) n?.setAttribute("transform", `translate(${X} ${(Y - r).toFixed(2)})`); }, { feel: { omega: 30, zeta: 0.8 } });
  useLayoutEffect(() => {
    // left alone, it swings a little less each time
    const free = () => { const w = at.current; draw(swing.at, w.was + (swing.at - w.was) * 0.4); w.was += (swing.at - w.was) * 0.4; };
    let going = false;
    const put = () => {
      const t = now.getSnapshot(), w = at.current;
      if (t == null) { if (going && !w.hand) { swing.snap(w.a); swing.follow(0); wake(swing, free); } going = false; return; }
      if (!going) { going = true; sleep(swing); wide.snap(0); wide.follow(1); wake(wide, () => {}); }
      if (w.hand) return;
      const a = lean(t) * WIDE * wide.at, b = lean(t - 0.045 * (latest.current / 100)) * WIDE * wide.at;
      draw(a, b); w.was = b;
    };
    put();
    const off = now.subscribe(put);
    return () => { off(); sleep(swing); sleep(wide); };
  }, [now, swing, wide]);

  const down = useDrag<SVGSVGElement>((e) => {
    const r = svg.current!.getBoundingClientRect(), k = 260 / r.width, x = (e: { clientX: number }) => (e.clientX - r.left) * k - X, y = (e: { clientY: number }) => Y - (e.clientY - r.top) * k, grip = (e.target as Element).closest("[data-weight]"), was = value;
    if (grip) {
      (grip as SVGGElement).focus({ preventScroll: true });
      const off = Math.hypot(x(e), y(e)) - far(value);
      let last = value;
      return { move(e) { const v = tempoAt((FAR - (Math.hypot(x(e), y(e)) - off)) / (FAR - NEAR), min, max); if (v === last) return; click(0.25); g.change((last = v)); }, end(back) { if (last === was && !back) return; back ? last !== was && g.back(was) : g.commit(last); } };
    }
    if (!(e.target as Element).closest("[data-rod]")) return null;
    const w = at.current, going = now.getSnapshot() != null, a0 = w.a, turn = (e: { clientX: number; clientY: number }) => (Math.atan2(x(e), Math.max(20, y(e))) * 180) / Math.PI, t0 = turn(e);
    w.hand = true;
    sleep(swing);
    click(0.6);
    if (going) onHold?.();
    let a = a0;
    return {
      move(e) { a = clamp(a0 + turn(e) - t0, -WIDE - 6, WIDE + 6); draw(a, a); w.was = a; },
      end(back) {
        w.hand = false;
        swing.snap(a); swing.follow(0);
        wake(swing, () => { draw(swing.at, w.was + (swing.at - w.was) * 0.4); w.was += (swing.at - w.was) * 0.4; });
        // from where it was left it goes on by itself
        if (!back && Math.abs(a) > 7 && (!going || Math.abs(a - a0) > 7)) { click(0.8); onPush?.(); }
      },
    };
  });
  const weight = (n: number, second?: boolean) => <g ref={(e) => { weights.current[n] = e; }}><path className={second ? "second-of" : "weight-of"} d="M-17-13H17L12 13H-12Z" />{!second && <path className="grip-of" d="M-9-5H9M-8 0H8M-7 5H7" />}</g>;
  return (
    <svg ref={svg} viewBox="0 0 260 300" className={className ? `metronome ${className}` : "metronome"} onPointerDown={down}>
      <path className="case-of" d="M95 14H165L214 286H46Z" /><path className="case-fine" d="M58 238H202M101 24H159" />
      {MARKS.filter((m) => m >= min && m <= max).map((m, i) => <g key={m} className="mark-of"><path d={`M${X - 5} ${Y - far(m)}h10`} /><text x={X + (i % 2 ? 13 : -13)} y={Y - far(m) + 3.5} textAnchor={i % 2 ? "start" : "end"}>{m}</text></g>)}
      <g ref={late} className="late-of" aria-hidden="true"><path className="rod-line" d={`M${X} ${Y}V22`} />{weight(0, true)}</g>
      <g ref={rod} className="rod-of">
        <path data-rod="" className="rod-reach" d={`M${X} ${Y - 26}V18`} /><path className="rod-line" d={`M${X} ${Y}V22`} />
        <g data-weight="" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={`${value} por minuto, ${tempoName(value)}`} onKeyDown={(e) => { const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key], to = e.key === "Home" ? min : e.key === "End" ? max : by && value + by * (e.shiftKey ? 5 : 1); if (to == null) return; e.preventDefault(); g.set(clamp(to, min, max)); }}>
          <g ref={(e) => { weights.current[1] = e; }}><rect className="weight-reach" x={-26} y={-24} width={52} height={48} /><path className="weight-of" d="M-17-13H17L12 13H-12Z" /><path className="grip-of" d="M-9-5H9M-8 0H8M-7 5H7" /></g>
        </g>
      </g>
      <circle className="pin-of" cx={X} cy={Y} r={6} />
    </svg>
  );
}

export type BeatsProps = {
  label: string;
  value: readonly Accent[];
  onValueChange: (value: Accent[]) => void;
  /** The beats since it began, as the metronome's. */
  now: LiveValue;
  /** In how many parts each is heard. */
  parts?: number;
  className?: string;
};
const SAID = ["callado", "normal", "fuerte"];
/** One key a beat: as full as it is struck. A press goes from strong to normal to silent. */
export function Beats({ label, value, onValueChange, now, parts = 1, className }: BeatsProps) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const all = [...root.current!.children] as HTMLElement[];
    const put = () => {
      const t = now.getSnapshot(), i = t == null || t < 0 ? -1 : Math.floor(t + 1e-6) % value.length, part = t == null ? 0 : t - Math.floor(t + 1e-6);
      all.forEach((n, k) => { const on = k === i; n.toggleAttribute("data-now", on); if (on) n.style.setProperty("--glow", Math.exp(-Math.max(0, part) * 4.5).toFixed(3)); [...n.querySelectorAll("small i")].forEach((d, j) => d.toggleAttribute("data-on", on && j === Math.floor(part * parts + 1e-6))); });
    };
    put();
    return now.subscribe(put);
  }, [now, value.length, parts]);
  return (
    <div ref={root} className={className ? `beats-of ${className}` : "beats-of"} role="group" aria-label={label} style={{ "--n": value.length } as CSSProperties} data-many={value.length > 7 ? "" : undefined}>
      {value.map((a, i) => (
        <button key={i} type="button" data-a={a} aria-label={`Tiempo ${i + 1}, ${SAID[a]}`} onClick={() => { click(0.6); onValueChange(value.map((x, k) => (k === i ? (((x + 2) % 3) as Accent) : x))); }}>
          <i /><b>{i + 1}</b>{parts > 1 && <small aria-hidden="true">{Array.from({ length: parts }, (_, k) => <i key={k} />)}</small>}
        </button>
      ))}
    </div>
  );
}

/** A key that takes the tempo of the hand that taps it. It counts from the press, not from the lift. */
export function TapTempo({ onTempo, children = "Marcar", ...props }: { onTempo: (bpm: number) => void } & Omit<KeyProps, "onClick">) {
  const taps = useRef(new Taps());
  const tap = (ms: number) => { const bpm = taps.current.tap(ms); if (bpm) onTempo(bpm); };
  return <Key {...props} onPointerDown={(e: any) => { if (!e.button) tap(e.timeStamp); }} onClick={(e) => { if (!e.detail) tap(e.timeStamp); }}>{children}</Key>;
}
