// Meters: how loud, how full, how alike the two sides are, and what a
// compressor takes off. Each paints itself from its source, never through
// React, and what it shows is for the eye: its name is what a reader hears.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { levelShare } from "../../lofisounds/core/geometry";
import type { LevelSource } from "../../lofisounds/core/level";
import { at as point } from "../core/caps.ts";
import { sleep, wake } from "../core/clock.ts";
import { Hold, Needle, toVu, VU_MARKS, vuShare, type ReadingSource } from "../core/meter.ts";
import type { LiveValue } from "./value.ts";
import { say as say_ } from "../core/words.ts";

type Common = { label: string; className?: string; style?: CSSProperties };
const say = (db: number) => (db <= -70 ? "−∞" : `${db > 0.05 ? "+" : db < -0.05 ? "−" : ""}${Math.abs(db).toFixed(1)}`);

// ---- VU

const C = { x: 120, y: 142 }, R = 98, SWEEP = 92;
const angle = (share: number) => -SWEEP / 2 + SWEEP * share;
const from = (turn: number, r: number) => { const [x, y] = point(0, turn, r); return [(x + C.x).toFixed(2), (y + C.y).toFixed(2)] as const; };
const arc = (a: number, b: number, r: number) => { const p = from(angle(a), r), q = from(angle(b), r); return `M${p[0]} ${p[1]}A${r} ${r} 0 0 1 ${q[0]} ${q[1]}`; };

/**
 * A needle, with the weight the VU standard gives it: it reads how full a
 * sound is, not its peaks. Those light the lamp, which stays on until touched.
 */
export function Vu({ label, source, channel = 0, zero = -18, word, className, style }: Common & {
  source: ReadingSource;
  /** Which side it reads. */
  channel?: number;
  /** What 0 VU is, in dBFS. */
  zero?: number;
  /** Printed small at its corner: "Izq". */
  word?: string;
}) {
  const hand = useRef<SVGGElement>(null), [over, setOver] = useState(false);
  useEffect(() => {
    const n = new Needle();
    const draw = () => hand.current?.setAttribute("transform", `rotate(${angle(n.at).toFixed(2)} ${C.x} ${C.y})`);
    const hear = () => {
      const r = source.getSnapshot();
      n.to(vuShare(toVu(r.rms?.[channel] ?? r.levels[channel] ?? -120, zero)));
      if ((r.levels[channel] ?? -120) >= 0) setOver(true);
      wake(n, draw);
    };
    draw();
    hear();
    const off = source.subscribe(hear);
    return () => { off(); sleep(n); };
  }, [source, channel, zero]);
  const top = from(angle(0.5), R + 6);
  return (
    <div className={className ? `vu ${className}` : "vu"} style={style} role="group" aria-label={label}>
      <svg viewBox="0 0 240 124" aria-hidden="true">
        <path className="line" d={arc(0, vuShare(0), R)} />
        <path className="hot" d={arc(vuShare(0), 1, R - 3.5)} />
        {VU_MARKS.map((m) => {
          const a = angle(vuShare(m)), p = from(a, R), q = from(a, R + (m === 0 ? 11 : 7)), t = from(a, R + 17);
          return (
            <g key={m} className={m >= 0 ? "mark over" : "mark"}>
              <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} />
              {![-2, -1, 1, 2].includes(m) && <text x={t[0]} y={t[1]} transform={`rotate(${a} ${t[0]} ${t[1]})`} textAnchor="middle">{Math.abs(m)}</text>}
            </g>
          );
        })}
        <text className="name" x={top[0]} y={92} textAnchor="middle">VU</text>
        {word && <text className="side" x={12} y={114}>{word}</text>}
        <g ref={hand}><line className="hand" x1={C.x} y1={C.y} x2={C.x} y2={C.y - R - 5} /></g>
        <path className="hub" d="M84 124a36 22 0 0172 0z" />
      </svg>
      <button type="button" className="clip" data-over={over ? "" : undefined} aria-label={over ? `${label}: ${say_("ha pasado de 0. Apagar el aviso", "went over 0. Clear the warning")}` : `${label}: ${say_("sin saturar", "not clipping")}`} onClick={() => setOver(false)} />
    </div>
  );
}

// ---- both sides, lying down

const MARKS = [-40, -20, -12, -6, 0];
/** Two sides: solid is how full (RMS), hatched how high (peak), and a tick the highest of the last moment. */
export function StereoMeter({ label, source, className, style }: Common & { source: ReadingSource }) {
  const root = useRef<HTMLDivElement>(null), [over, setOver] = useState([false, false]);
  useEffect(() => {
    const holds = [new Hold(), new Hold()], rows = [...root.current!.querySelectorAll<HTMLElement>(".side")];
    const paint = () => {
      const r = source.getSnapshot(), now = performance.now() / 1000;
      rows.forEach((n, i) => {
        const peak = r.levels[i] ?? r.levels[0] ?? -120, held = levelShare(holds[i].see(peak, now));
        n.style.setProperty("--peak", levelShare(peak).toFixed(4));
        n.style.setProperty("--rms", levelShare(r.rms ? (r.rms[i] ?? r.rms[0]) : peak).toFixed(4));
        n.style.setProperty("--held", held.toFixed(4));
        if (peak >= 0) setOver((o) => (o[i] ? o : o.map((x, k) => x || k === i)));
      });
    };
    paint();
    return source.subscribe(paint);
  }, [source]);
  return (
    <div ref={root} className={className ? `stereo ${className}` : "stereo"} style={style} role="group" aria-label={label}>
      <div className="scale" aria-hidden="true">{MARKS.map((m) => <span key={m} style={{ left: `${levelShare(m) * 100}%` }}>{m ? `−${-m}` : "0"}</span>)}</div>
      {["L", "R"].map((s, i) => (
        <div key={s} className="side">
          <b aria-hidden="true">{s}</b>
          <span className="way" aria-hidden="true"><i className="peak" /><i className="rms" /><i className="held" /></span>
          <button type="button" className="clip" data-over={over[i] ? "" : undefined} aria-label={over[i] ? `${label}, ${s}: ${say_("ha pasado de 0. Apagar el aviso", "went over 0. Clear the warning")}` : `${label}, ${s}: ${say_("sin saturar", "not clipping")}`} onClick={() => setOver((o) => o.map((x, k) => (k === i ? false : x)))} />
        </div>
      ))}
    </div>
  );
}

/** How alike the two sides are: at the right they add up in mono, at the left they cancel. */
export function Phase({ label, source, className, style }: Common & { source: ReadingSource }) {
  const hand = useRef<HTMLElement>(null), way = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // it is read over a moment, or it would only shiver
    let p = 0, last = performance.now();
    const at = hand.current!, line = way.current!;
    const paint = () => {
      const now = performance.now(), to = source.getSnapshot().phase ?? 0;
      p += (to - p) * (1 - Math.exp(-(now - last) / 180));
      last = now;
      at.style.left = `${(50 + 50 * p).toFixed(1)}%`;
      p < -0.05 ? (line.dataset.bad = "") : delete line.dataset.bad;
    };
    paint();
    return source.subscribe(paint);
  }, [source]);
  return (
    <div className={className ? `phase ${className}` : "phase"} style={style} role="img" aria-label={label}>
      <b>−1</b><span className="way" ref={way}><i className="zero" /><i className="hand" ref={hand} /></span><b>+1</b>
    </div>
  );
}

/** What a compressor takes off, in dB, from the right: the colour of what something else moves. */
export function Reduction({ label, source, range = 18, className, style }: Common & { source: LiveValue; range?: number }) {
  const bar = useRef<HTMLElement>(null), figure = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let said = "";
    const ink = bar.current!, word = figure.current!;
    const paint = () => {
      const db = Math.max(0, source.getSnapshot() ?? 0), text = db < 0.05 ? "0.0" : `−${db.toFixed(1)}`;
      ink.style.transform = `scaleX(${Math.min(1, db / range).toFixed(4)})`;
      if (text !== said) word.textContent = said = text;
    };
    paint();
    return source.subscribe(paint);
  }, [source, range]);
  return <span className={className ? `taken ${className}` : "taken"} style={style} role="img" aria-label={label}><span className="way"><i ref={bar} /></span><span ref={figure} aria-hidden="true" /></span>;
}

/** The highest a signal has been since it was last touched. Over 0 it fills, and stays so. */
export function Peak({ label, source, since, className }: Omit<Common, "style"> & {
  source: LevelSource;
  /** Forget it when this changes: a key that clears them all. */
  since?: number;
}) {
  const node = useRef<HTMLButtonElement>(null), top = useRef(-120), draw = useRef(() => {});
  useEffect(() => {
    let said = "";
    draw.current = () => {
      const text = say(top.current);
      if (text === said || !node.current) return;
      node.current.textContent = said = text;
      node.current.setAttribute("aria-label", `${label}: ${text} dB. Borrar`);
      top.current >= 0 ? (node.current.dataset.over = "") : delete node.current.dataset.over;
    };
    const hear = () => { const now = Math.max(...source.getSnapshot().levels); if (now > top.current) { top.current = now; draw.current(); } };
    draw.current();
    hear();
    return source.subscribe(hear);
  }, [source, label]);
  const clear = () => { top.current = -120; draw.current(); };
  useEffect(clear, [since]);
  return <button ref={node} type="button" className={className ? `peak ${className}` : "peak"} onClick={clear} />;
}
