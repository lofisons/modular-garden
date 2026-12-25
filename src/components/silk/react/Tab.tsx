// A tablature: numbers on their strings, and between them what the hand does,
// drawn as it is done. A number is carried in time and from string to string;
// digits write it. When it sounds, its string swings from the finger on.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { FEEL } from "../core/body.ts";
import { click, motion, sleep, wake } from "../core/clock.ts";
import { pitchName } from "../core/harmony.ts";
import { Pluck, swung } from "../core/string.ts";
import { useDrag, usePlace } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";

/** Hammered, pulled off, slid up, slid down, bent, let down, shaken. */
export type TabMark = "h" | "p" | "/" | "\\" | "b" | "r" | "~";
export type TabNote = { /** Null is a muted string. */ fret: number | null; mark?: TabMark };
/** What each string plays, the lowest first. */
export type TabStep = readonly (TabNote | null)[];
type Cell = { step: number; string: number };
export type TabProps = {
  label: string;
  steps: readonly TabStep[];
  /** The open strings, the lowest first. */
  strings: readonly number[];
  /** Steps in a bar. */
  bar?: number;
  at: Cell;
  onAt: (at: Cell) => void;
  onNote: (at: Cell, note: TabNote | null) => void;
  /** Carried from one place to another. */
  onMove: (from: Cell, to: Cell) => void;
  /** Touched: let it be heard. */
  onHear?: (at: Cell) => void;
  /** The step that sounds, as it is heard. */
  playing?: LiveValue;
  most?: number;
  className?: string;
};
const ROW = 27, HEAD = 30, LEAD = 30, LEAST = 38;
export const TAB_SAYS: Record<TabMark, string> = { h: "ligado", p: "tirado", "/": "sube deslizando", "\\": "baja deslizando", b: "estirada", r: "soltada", "~": "vibrato" };

export function Tab({ label, steps, strings, bar = 8, at, onAt, onNote, onMove, onHear, playing, most = 24, className }: TabProps) {
  const root = useRef<HTMLDivElement>(null), [wide, setWide] = useState(0), n = strings.length, digit = useRef<{ step: number; string: number; v: number; t: number } | null>(null);
  useLayoutEffect(() => { const w = new ResizeObserver(([e]) => setWide(Math.floor(e.contentRect.width))); w.observe(root.current!); return () => w.disconnect(); }, []);
  const bars = Math.ceil(steps.length / bar), fit = clamp(Math.floor((wide - LEAD) / (bar * LEAST)), 1, bars), /* no line with one bar left over */ each = [fit, fit - 1, fit - 2].find((k) => k > 1 && bars % k === 0) ?? (bars > fit && fit > 2 ? 2 : fit), one = (wide - LEAD) / (each * bar);
  // what sounds, or what is being written, is in sight when the lines are more than its height
  const reach = (step: number) => { const r = root.current, line = r?.querySelectorAll<HTMLElement>(".tab-line")[Math.floor(step / (each * bar))]; if (!r || !line || r.scrollHeight <= r.clientHeight + 2) return; const top = line.offsetTop - r.offsetTop; if (top < r.scrollTop || top + line.offsetHeight > r.scrollTop + r.clientHeight) r.scrollTo({ top: top - Math.max(0, (r.clientHeight - line.offsetHeight) / 2), behavior: motion.still ? "auto" : "smooth" }); }, seek = useRef(reach);
  seek.current = reach;
  useEffect(() => { let was = -1; return playing?.subscribe(() => { const v = playing.getSnapshot(), l = v == null ? -1 : Math.floor(v / (each * bar)); if (l !== was && v != null) seek.current(v); was = l; }); }, [playing, each, bar]);
  useEffect(() => seek.current(at.step), [at.step]);
  const note = steps[at.step]?.[at.string] ?? null;
  const go = (step: number, string: number) => onAt({ step: clamp(step, 0, steps.length - 1), string: clamp(string, 0, n - 1) });
  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey) return;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key], string = { ArrowUp: 1, ArrowDown: -1 }[e.key], k = e.key.toLowerCase();
    if (step && e.altKey || string && e.altKey) { const to = { step: at.step + (step ?? 0), string: at.string + (string ?? 0) }; if (note && steps[to.step] && to.string >= 0 && to.string < n) { onMove(at, to); onAt(to); } }
    else if (step) go(at.step + step, at.string);
    else if (string) go(at.step, at.string + string);
    else if (/^\d$/.test(k)) {
      const was = digit.current, two = was && was.step === at.step && was.string === at.string && performance.now() - was.t < 900 ? was.v * 10 + Number(k) : NaN, v = two <= most ? two : Number(k);
      digit.current = { ...at, v, t: performance.now() };
      onNote(at, { ...note, fret: v });
    } else if (k === "x") onNote(at, { fret: null });
    else if (k === "delete" || k === "backspace") onNote(at, null);
    else if (note && note.fret != null && k in TAB_SAYS) { const { mark, ...plain } = note; onNote(at, mark === k ? plain : { ...plain, mark: k as TabMark }); }
    else if (k === "enter" || k === " ") onHear?.(at);
    else return;
    e.preventDefault();
  };
  const says = note ? (note.fret == null ? "apagada" : `traste ${note.fret}`) + (note.mark ? `, ${TAB_SAYS[note.mark]}` : "") : "vacío";
  return (
    <div ref={root} className={className ? `tab-of ${className}` : "tab-of"} role="group" tabIndex={0} aria-label={`${label}. Las flechas mueven el puesto y los números escriben`} onKeyDown={key}>
      <span className="unseen-of" aria-live="polite">{`Compás ${Math.floor(at.step / bar) + 1}, paso ${(at.step % bar) + 1}, cuerda ${pitchName(strings[at.string])} ${n - at.string}: ${says}`}</span>
      {wide > 0 && Array.from({ length: Math.ceil(bars / each) }, (_, s) => (
        <System key={s} first={s * each * bar} count={Math.min(each * bar, steps.length - s * each * bar)} {...{ steps, strings, bar, one, at, playing }}
          onTake={(c) => { root.current!.focus({ preventScroll: true }); onAt(c); if (steps[c.step][c.string]) onHear?.(c); }}
          onDrop={(a, b) => { onMove(a, b); onAt(b); }} />
      ))}
    </div>
  );
}

function System({ first, count, steps, strings, bar, one, at, playing, onTake, onDrop }: Pick<TabProps, "steps" | "strings" | "at" | "playing"> & { first: number; count: number; bar: number; one: number; onTake: (c: Cell) => void; onDrop: (a: Cell, b: Cell) => void }) {
  const n = strings.length, W = LEAD + count * one, H = HEAD + ROW * n, x = (step: number) => LEAD + (step - first + 0.5) * one, y = (string: number) => HEAD + (n - 1 - string + 0.5) * ROW;
  const plucks = useMemo(() => strings.map((_, i) => new Pluck(1 - i / Math.max(1, n - 1))), [strings, n]), lines = useRef<(SVGPathElement | null)[]>([]), box = useRef<HTMLDivElement>(null), [carry, setCarry] = useState<{ from: Cell; to: Cell; x: number; y: number } | null>(null);
  const latest = useRef({ steps, x, y, W });
  latest.current = { steps, x, y, W };
  const ring = (string: number, step: number, force: number) => { const p = plucks[string]; p.strike(force); wake(p, () => lines.current[string]?.setAttribute("d", swung(LEAD, latest.current.W, latest.current.y(string), p.at * 4, latest.current.steps[step]?.[string]?.fret ? latest.current.x(step) + 9 : LEAD))); };
  useEffect(() => () => plucks.forEach(sleep), [plucks]);
  useEffect(() => {
    if (!playing) return;
    let last: number | null = null;
    const hear = () => {
      const v = playing.getSnapshot(), step = v == null ? null : Math.floor(v);
      if (step === last) return;
      last = step;
      const mine = step != null && step >= first && step < first + count;
      box.current?.querySelectorAll("[data-now]").forEach((e) => e.removeAttribute("data-now"));
      const head = box.current?.querySelector<HTMLElement>(".tab-now");
      if (head) { head.style.visibility = mine ? "" : "hidden"; if (mine) head.style.transform = `translateX(${latest.current.x(step).toFixed(1)}px)`; }
      if (!mine) return;
      latest.current.steps[step].forEach((note, s) => { if (note) { ring(s, step, 0.8); box.current?.querySelector(`[data-cell="${step}:${s}"]`)?.setAttribute("data-now", ""); } });
    };
    hear();
    return playing.subscribe(hear);
  }, [playing, first, count]);
  const cell = (e: { clientX: number; clientY: number }): Cell => { const r = box.current!.getBoundingClientRect(); return { step: first + clamp(Math.floor((e.clientX - r.left - LEAD) / one), 0, count - 1), string: clamp(n - 1 - Math.floor((e.clientY - r.top - HEAD) / ROW), 0, n - 1) }; };
  const down = useDrag<HTMLDivElement>((e) => {
    const from = cell(e), has = !!steps[from.step][from.string], x0 = e.clientX, y0 = e.clientY;
    onTake(from);
    if (has) ring(from.string, from.step, 0.7);
    if (!has) return null;
    let to = from, went = false;
    return {
      move(m) { if (!went && Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return; went = true; const next = cell(m); if (next.step !== to.step || next.string !== to.string) click(0.4); to = next; const r = box.current!.getBoundingClientRect(); setCarry({ from, to, x: m.clientX - r.left, y: m.clientY - r.top }); },
      end(back) { setCarry(null); if (!back && went && (to.step !== from.step || to.string !== from.string)) onDrop(from, to); },
    };
  });
  const all = steps.slice(first, first + count).flatMap((s, i) => s.flatMap((note, string) => (note ? [{ note, step: first + i, string }] : [])));
  /** The next number on its string, in this line. */
  const after = (step: number, string: number) => all.filter((a) => a.string === string && a.step > step).sort((a, b) => a.step - b.step)[0];
  const seen = at.step >= first && at.step < first + count;
  return (
    <div ref={box} className="tab-line" style={{ width: W, height: H }} onPointerDown={down}>
      <svg width={W} height={H} aria-hidden="true">
        {strings.map((s, i) => <text key={"n" + i} className="tab-name" x={2} y={y(i) + 4}>{pitchName(s)}</text>)}
        {Array.from({ length: Math.ceil(count / bar) + 1 }, (_, b) => <line key={"b" + b} className="tab-bar" x1={LEAD + Math.min(count, b * bar) * one} x2={LEAD + Math.min(count, b * bar) * one} y1={y(n - 1)} y2={y(0)} />)}
        {Array.from({ length: Math.ceil(count / bar) }, (_, b) => <text key={"c" + b} className="tab-count" x={LEAD + b * bar * one + 4} y={13}>{Math.floor(first / bar) + b + 1}</text>)}
        {strings.map((_, i) => <path key={i} ref={(p) => { lines.current[i] = p; }} className="string-of" style={{ strokeWidth: 2 - (i / Math.max(1, n - 1)) * 1.1 }} d={swung(LEAD, W, y(i), 0)} />)}
      </svg>
      {seen && <Cursor x={x(at.step)} y={y(at.string)} />}
      <i className="tab-now" style={{ visibility: "hidden", height: ROW * n, top: HEAD }} />
      {all.map(({ note, step, string }) => { const on = carry?.from.step === step && carry.from.string === string; return <span key={`${step}:${string}`} className="tab-note" data-cell={`${step}:${string}`} data-carried={on ? "" : undefined} style={{ left: on ? carry!.x : x(step), top: on ? carry!.y : y(string) }}>{note.fret ?? "×"}</span>; })}
      {carry && <i className="tab-to" style={{ left: x(carry.to.step), top: y(carry.to.string) }} />}
      <svg className="tab-marks" width={W} height={H} aria-hidden="true">
        {all.map(({ note, step, string }) => note.mark && !(carry?.from.step === step && carry.from.string === string) && <Mark key={`${step}:${string}`} mark={note.mark} x={x(step)} y={y(string)} to={after(step, string) ? x(after(step, string)!.step) : null} one={one} />)}
      </svg>
    </div>
  );
}
function Cursor({ x, y }: { x: number; y: number }) {
  const node = useRef<HTMLElement>(null), p = useRef({ x, y }), put = () => { if (node.current) node.current.style.transform = `translate(${p.current.x.toFixed(1)}px, ${p.current.y.toFixed(1)}px)`; };
  usePlace(x, (v) => { p.current.x = v; put(); }, { feel: FEEL.travel });
  usePlace(y, (v) => { p.current.y = v; put(); }, { feel: FEEL.travel });
  return <i className="tab-at" ref={node} />;
}
/** What is done with a note, drawn as it is done. */
function Mark({ mark, x, y, to, one }: { mark: TabMark; x: number; y: number; to: number | null; one: number }) {
  const end = to ?? x + one * 0.9, m = (x + end) / 2;
  if (mark === "h" || mark === "p") return <g><path d={`M${x + 5} ${y - 11}Q${m} ${y - 23} ${end - 5} ${y - 11}`} /><text x={m} y={y - 20}>{mark.toUpperCase()}</text></g>;
  if (mark === "/" || mark === "\\") { const d = mark === "/" ? 5 : -5; return <path d={`M${x + 12} ${y + d}L${end - 12} ${y - d}`} />; }
  if (mark === "~") { const a = x + 11, k = Math.max(3, Math.floor((Math.min(end, x + one * 1.7) - a - 8) / 7)); return <path d={`M${a} ${y - 9}` + Array.from({ length: k }, () => "q1.75 -5 3.5 0t3.5 0").join("")} />; }
  const up = mark === "b", tip = up ? y - 24 : y + 13, a = x + 11, b = x + 22;
  return <g><path d={`M${a} ${y}Q${b} ${y} ${b} ${tip}`} /><path d={`M${b - 3.5} ${tip + (up ? 5 : -5)}L${b} ${tip}L${b + 3.5} ${tip + (up ? 5 : -5)}`} /></g>;
}
