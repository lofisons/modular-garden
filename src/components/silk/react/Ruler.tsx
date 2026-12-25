// Over a board: the bars, where the time is, and what repeats. And over that,
// the whole of it, with a window on the part in sight.
import { useContext, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { click } from "../core/clock.ts";
import { place, snap } from "../core/time.ts";
import type { View } from "../core/view.ts";
import { Now, useSight } from "./Board.tsx";
import { Counted } from "./meter.ts";
import { useDrag } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";
import { say } from "../core/words.ts";

export type Loop = { from: number; to: number; on: boolean };
export type RulerProps = {
  view: View;
  now: LiveValue;
  /** Where the hand let go. */
  onSeek: (tick: number) => void;
  /** What a hand lands on. */
  grid?: number;
  loop?: Loop;
  onLoop?: (loop: Loop) => void;
  /** The parts of a song. Each lasts until the next. */
  sections?: readonly { at: number; name: string; tone: string }[];
  className?: string;
};

export function Ruler({ view, now, onSeek, grid: given, loop, onLoop, sections, className }: RulerProps) {
  const time = useContext(Counted), { bar: BAR, beat: BEAT } = time, grid = given ?? BEAT;
  const [width, setWidth] = useState(600), [head, setHead] = useState<number | null>(null), [brace, setBrace] = useState<Loop | null>(null);
  const node = useSight(view, setWidth), sight = useSyncExternalStore(view.subscribe, view.getSnapshot, view.getSnapshot);
  const u = width / sight.span, bar = [1, 2, 4, 8, 16, 32].map((n) => n * BAR).find((s) => s * u >= 46) ?? BAR * 64, beats = BEAT * u >= 34;
  const marks: [number, string, string][] = [];
  const every = beats ? BEAT : bar;
  for (let t = Math.floor(sight.from / every) * every; t < sight.from + sight.span; t += every) { const p = place(t, time).split("."); marks.push([t, p[1] === "1" ? p[0] : `${p[0]}.${p[1]}`, p[1] === "1" ? "bar" : "beat"]); }
  const reader = () => { const box = node.current!.getBoundingClientRect(), s = view.getSnapshot(); return (e: { clientX: number; ctrlKey: boolean; metaKey: boolean }, g: number, how = snap) => clamp(how(s.from + ((e.clientX - box.left) / box.width) * s.span, e.ctrlKey || e.metaKey ? 1 : g), 0, view.total); };
  const last = view.total - 1;

  const seek = useDrag<HTMLDivElement>((e) => {
    const read = reader();
    let to = Math.min(last, read(e, grid));
    node.current!.querySelector<HTMLElement>(".flag")?.focus({ preventScroll: true });
    setHead(to);
    return { move(e) { const t = Math.min(last, read(e, grid)); if (t !== to) click(0.3); setHead((to = t)); }, end(back) { setHead(null); if (!back) onSeek(to); } };
  });
  const hold = useDrag<HTMLDivElement>((e) => {
    if (!onLoop) return null;
    const read = reader(), part = (e.target as HTMLElement).closest<HTMLElement>("[data-part]"), x0 = e.clientX, was = loop, at = read(e, BAR, (t, g) => Math.floor(t / g) * g);
    part?.focus({ preventScroll: true });
    let next = was && part ? was : { from: at, to: Math.min(view.total, at + BAR), on: true }, far = false;
    return {
      move(e) {
        if (!far && Math.abs(e.clientX - x0) < 4) return;
        far = true;
        const t = read(e, grid);
        if (was && part?.dataset.part === "from") next = { ...was, from: Math.min(t, was.to - grid), on: true };
        else if (was && part?.dataset.part === "to") next = { ...was, to: Math.max(t, was.from + grid), on: true };
        else if (was && part) { const by = clamp(snap(((e.clientX - x0) / width) * sight.span, grid), -was.from, view.total - was.to); next = { ...was, from: was.from + by, to: was.to + by }; }
        else { const b = read(e, BAR, (t, g) => Math.floor(t / g) * g), a = Math.min(at, b), z = Math.min(view.total, Math.max(at, b) + BAR); next = { from: a, to: z, on: true }; }
        setBrace(next);
      },
      end(back) {
        setBrace(null);
        if (back) return;
        if (far) onLoop(next);
        else if (was && part?.dataset.part === "all") { click(0.8); onLoop({ ...was, on: !was.on }); }
      },
    };
  });
  const edge = (e: KeyboardEvent, part: "from" | "to") => {
    const by = e.key === "ArrowRight" ? grid : e.key === "ArrowLeft" ? -grid : 0;
    if (!by || !loop) return;
    e.preventDefault();
    onLoop!(part === "from" ? { ...loop, from: clamp(loop.from + by, 0, loop.to - grid) } : { ...loop, to: clamp(loop.to + by, loop.from + grid, view.total) });
  };
  const b = brace ?? loop;
  return (
    <div ref={node} className={className ? `ruler ${className}` : "ruler"} data-loop={onLoop ? "" : undefined}>
      {sections && <div className="sections">{sections.map((x, i) => <button key={x.at} type="button" title={`Ir a ${x.name}`} onClick={() => { click(0.6); onSeek(x.at); }} style={{ "--at": x.at, "--long": (sections[i + 1]?.at ?? view.total) - x.at, "--own": x.tone } as CSSProperties}><span>{x.name}</span></button>)}</div>}
      {onLoop && (
        <div className="loop" onPointerDown={hold}>
          {b && (
            <div className="brace" data-on={b.on ? "" : undefined} style={{ "--at": b.from, "--long": b.to - b.from } as CSSProperties}>
              <button type="button" data-part="all" aria-pressed={b.on} aria-label={`${say("Bucle, de", "Loop, from")} ${place(b.from, time)} ${say("a", "to")} ${place(b.to, time)}`} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onLoop({ ...b, on: !b.on }); } }} />
              {(["from", "to"] as const).map((p) => <span key={p} data-part={p} role="slider" tabIndex={0} aria-label={p === "from" ? say("Inicio del bucle", "Loop start") : say("Fin del bucle", "Loop end")} aria-valuemin={0} aria-valuemax={view.total} aria-valuenow={b[p]} aria-valuetext={place(b[p], time)} onKeyDown={(e) => edge(e, p)} />)}
            </div>
          )}
        </div>
      )}
      <div className="bars" onPointerDown={seek}>
        {marks.map(([t, word, kind]) => <span key={t} data-kind={kind} style={{ "--at": t } as CSSProperties}>{word}</span>)}
        <Flag now={now} hold={head} total={view.total} grid={grid} onSeek={onSeek} />
      </div>
    </div>
  );
}

/** The flag of the head. While a hand has it, it is where the hand is. */
function Flag({ now, hold, total, grid, onSeek }: { now: LiveValue; hold: number | null; total: number; grid: number; onSeek: (t: number) => void }) {
  const time = useContext(Counted), live = useRef(now), tick = () => live.current.getSnapshot() ?? 0;
  live.current = now;
  const key = (e: KeyboardEvent<HTMLElement>) => {
    const to = { ArrowRight: Math.floor(tick() / grid + 1 + 1e-6) * grid, ArrowLeft: Math.ceil(tick() / grid - 1 - 1e-6) * grid, Home: 0 }[e.key];
    if (to == null) return;
    e.preventDefault();
    onSeek(clamp(to, 0, total - 1));
  };
  // read when it is asked for: a moving time is shown, not announced
  return (
    <span className="flag" role="slider" tabIndex={0} aria-label={say("Cabezal", "Playhead")} aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.round(hold ?? tick())} aria-valuetext={place(hold ?? tick(), time)} onKeyDown={key} data-taken={hold != null ? "" : undefined}>
      <Now at={now} />{hold != null && <i className="now taken" style={{ "--at": hold } as CSSProperties} />}
    </span>
  );
}

/** The whole of it. Its window is carried, or taken by an end to look closer. */
export function Overview({ view, label = "Todo", children, className }: { view: View; label?: string; /** Drawn over its whole length. */ children?: ReactNode; className?: string }) {
  const time = useContext(Counted), node = useRef<HTMLDivElement>(null), s = useSyncExternalStore(view.subscribe, view.getSnapshot, view.getSnapshot);
  const down = useDrag<HTMLDivElement>((e) => {
    const box = node.current!.getBoundingClientRect(), was = view.getSnapshot(), at = (x: number) => ((x - box.left) / box.width) * view.total, part = (e.target as HTMLElement).dataset.end;
    let from = was.from;
    node.current!.querySelector<HTMLElement>(".window")!.focus({ preventScroll: true });
    if (!part && !(e.target as Element).closest(".window")) { from = clamp(at(e.clientX) - was.span / 2, 0, view.total - was.span); view.go(from); }
    const x0 = e.clientX;
    return {
      move(e) {
        const by = at(e.clientX) - at(x0), end = was.from + was.span;
        if (part === "from") { const a = clamp(was.from + by, 0, end - view.least); view.set(a, end - a); }
        else if (part === "to") view.set(was.from, Math.min(was.span + by, view.total - was.from));
        else view.set(from + by, was.span);
      },
      end(back) { if (back) view.go(was.from, was.span); },
    };
  });
  const key = (e: KeyboardEvent) => {
    const by = { ArrowRight: 0.25, ArrowLeft: -0.25, PageDown: 1, PageUp: -1 }[e.key], z = { "+": 0.5, "=": 0.5, "-": 2 }[e.key];
    if (by) view.go(s.from + s.span * by); else if (z) view.zoom(z, 0.5, true); else if (e.key === "Home") view.go(0); else if (e.key === "End") view.go(view.total); else return;
    e.preventDefault();
  };
  return (
    <div ref={node} className={className ? `whole ${className}` : "whole"} onPointerDown={down}>
      {children}
      <div className="window" role="slider" tabIndex={0} aria-label={`${label}: ${say("lo que se ve", "what is in view")}`} aria-valuemin={0} aria-valuemax={view.total} aria-valuenow={Math.round(s.from)} aria-valuetext={`${say("de", "from")} ${place(s.from, time)} ${say("a", "to")} ${place(s.from + s.span, time)}`} onKeyDown={key} style={{ left: `${(s.from / view.total) * 100}%`, width: `${(s.span / view.total) * 100}%` }}>
        <i data-end="from" /><i data-end="to" />
      </div>
    </div>
  );
}
