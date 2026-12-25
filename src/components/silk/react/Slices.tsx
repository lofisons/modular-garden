// A sound cut in pieces, over the pads that play them: LOWKEY-FM's pool and
// Lowkey's Chop Shop. A piece is played where it is pressed; its cut is
// carried by its flag, and stops where the sound crosses nothing.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { click, sleep, wake } from "../core/clock.ts";
import type { HitSource } from "../core/held.ts";
import { pieceAt, slid, split } from "../core/slices.ts";
import { clock, outline, path, quiet } from "../core/time.ts";
import type { View } from "../core/view.ts";
import { Now, useSight } from "./Board.tsx";
import { useDrag, useHeld } from "./motion.ts";
import { clamp, useGesture, type Gesture, type LiveValue } from "./value.ts";

export type SlicesProps = Gesture<number[]> & {
  label: string;
  data: Float32Array;
  rate: number;
  /** In samples. */
  view: View;
  /** Where each piece begins, in samples and in order. It lasts until the next. */
  cuts: readonly number[];
  chosen?: number | null;
  onChoose?: (i: number) => void;
  /** Struck, this hard (0..1). */
  onStrike: (i: number, force: number) => void;
  onRelease?: (i: number) => void;
  /** The pieces that the pads or the music strike. */
  hits?: HitSource<number>;
  /** The sample that is heard. */
  now: LiveValue;
  /** No more than these. */
  most?: number;
  height?: number;
  tone?: string;
  className?: string;
};
const FLAG = 22;
export function Slices({ label, data, rate, view, cuts, chosen, onChoose, onStrike, onRelease, hits, now, most = 16, height = 170, tone, className, ...gesture }: SlicesProps) {
  const [size, setSize] = useState({ w: 0, from: 0, span: 1 }), g = useGesture(gesture), lamps = useRef(new Map<number, (force: number, hand: boolean) => void>()), tap = useRef({ at: 0, x: 0, flag: -1 });
  const node = useSight(view, (w) => { const s = view.getSnapshot(); setSize((o) => (o.w === w && o.from === s.from && o.span === s.span ? o : { w, ...s })); });
  const least = Math.round(rate * 0.02), end = size.from + size.span, tall = height - FLAG, latest = useRef(cuts);
  latest.current = cuts;
  const held = useHeld<number>((i, f) => { lamps.current.get(i)?.(f, true); onStrike(i, f); }, (i) => onRelease?.(i));
  useEffect(() => hits?.subscribe((i, f) => { if (f) lamps.current.get(i)?.(f, false); }), [hits]);
  const wave = useMemo(() => (size.w ? path(outline(data, size.from, end, size.w), tall / 2 - 6) : ""), [data, size, tall]);
  const free = (at: number) => cuts.length < most && split(cuts, at, data.length, least) !== cuts;
  const cutAt = (s: number) => { const at = quiet(data, s, Math.round(rate * 0.004)); if (!free(at)) return; const next = [...split(cuts, at, data.length, least)]; click(1); g.set(next); onChoose?.(next.indexOf(at)); };
  const drop = (i: number) => { if (cuts.length < 2) return; click(0.8); g.set(cuts.filter((_, k) => k !== i)); };

  const carry = useDrag<HTMLDivElement>((e) => {
    const grip = (e.target as Element).closest<HTMLElement>("[data-cut]");
    if (!grip) return null;
    const box = node.current!.getBoundingClientRect(), s = view.getSnapshot(), i = Number(grip.dataset.cut), was = [...cuts], read = (x: number) => s.from + ((x - box.left) / box.width) * s.span, off = read(e.clientX) - was[i], x0 = e.clientX;
    let last = was, moved = false;
    grip.focus({ preventScroll: true });
    grip.dataset.held = "";
    onChoose?.(i);
    click(0.5);
    return {
      move(e) {
        if (!moved && Math.abs(e.clientX - x0) < 3) return;
        moved = true;
        const to = read(e.clientX) - off, z = e.ctrlKey || e.metaKey ? to : quiet(data, clamp(to, 0, data.length), Math.round(rate * 0.004)), next = slid(was, i, z, data.length, least);
        if (next[i] !== last[i]) g.change((last = next));
      },
      end(back) {
        delete grip.dataset.held;
        if (moved) return back ? g.back(was) : g.commit(last);
        const t = performance.now(), twice = tap.current.flag === i && t - tap.current.at < 340;
        tap.current = { at: twice ? 0 : t, x: 0, flag: twice ? -1 : i };
        if (twice && !back) drop(i);
      },
    };
  });
  const key = (e: KeyboardEvent, i: number) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key], a = cuts[i], b = cuts[i + 1] ?? data.length;
    if (by) g.set(slid(cuts, i, a + by * rate * (e.shiftKey ? 0.001 : 0.01), data.length, least));
    else if (e.key === "Delete" || e.key === "Backspace") drop(i);
    else if (e.key === "Enter") cutAt((a + b) / 2);
    else if (e.key === " ") { if (!e.repeat) held.take("key", i, 0.84); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const pc = (s: number) => `${((s - size.from) / size.span) * 100}%`;
  const lift = (id: number) => held.drop("pointer:" + id);
  return (
    <div ref={node} className={className ? `slices ${className}` : "slices"} role="group" aria-label={label} style={{ height, ...(tone && { "--own": tone }) } as CSSProperties} onPointerDown={carry}>
      <div
        className="slices-wave"
        onPointerDown={(e) => {
          if (e.button) return;
          const box = e.currentTarget.getBoundingClientRect(), s = view.getSnapshot(), at = s.from + ((e.clientX - box.left) / box.width) * s.span, i = pieceAt(cuts, at), t = performance.now();
          if (t - tap.current.at < 340 && Math.abs(e.clientX - tap.current.x) < 10 && tap.current.flag < 0) { tap.current.at = 0; held.clear(); return cutAt(at); }
          tap.current = { at: t, x: e.clientX, flag: -1 };
          if (i < 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          onChoose?.(i);
          held.take("pointer:" + e.pointerId, i, clamp(1 - ((e.clientY - box.top) / box.height) * 0.68, 0.1));
        }}
        onPointerUp={(e) => lift(e.pointerId)} onPointerCancel={(e) => lift(e.pointerId)} onLostPointerCapture={(e) => lift(e.pointerId)}
      >
        {cuts.map((c, i) => <Piece key={i} i={i} lamps={lamps.current} chosen={chosen === i} odd={i % 2 === 1} left={pc(c)} right={pc(cuts[i + 1] ?? data.length)} />)}
        {size.w > 0 && <svg width={size.w} height={tall} aria-hidden="true"><g transform="translate(0 6)"><path className="lost-of" d={wave} /><path className="kept-of" style={{ clipPath: `inset(-20px 0 -20px ${clamp((cuts[0] - size.from) / size.span) * 100}%)`, clipBox: "view-box" } as CSSProperties} d={wave} /></g></svg>}
      </div>
      {cuts.map((c, i) => c >= size.from - size.span * 0.02 && c <= end && (
        <span key={i} data-cut={i} className="slice-flag" data-chosen={chosen === i ? "" : undefined} data-tight={((cuts[i + 1] ?? data.length) - c) / size.span * size.w < 20 ? "" : undefined} role="slider" tabIndex={0} aria-label={`Corte ${i + 1}`} aria-valuemin={0} aria-valuemax={data.length} aria-valuenow={c} aria-valuetext={clock(c / rate)} style={{ left: pc(c) }} onKeyDown={(e) => key(e, i)} onKeyUp={(e) => { if (e.key === " ") held.drop("key"); }} onBlur={() => held.drop("key")} onFocus={() => onChoose?.(i)}><b>{i + 1}</b></span>
      ))}
      <Now at={now} />
    </div>
  );
}

/** A piece: it lights as its pad does, orange under a hand and mint when the music strikes it. */
function Piece({ i, lamps, chosen, odd, left, right }: { i: number; lamps: Map<number, (force: number, hand: boolean) => void>; chosen: boolean; odd: boolean; left: string; right: string }) {
  const node = useRef<HTMLElement>(null);
  useEffect(() => {
    const lamp = { s: 0, get resting() { return this.s < 0.01; }, settle() { this.s = 0; }, step(dt: number) { this.s *= Math.exp(-dt * 5); } }, draw = () => node.current?.style.setProperty("--glow", lamp.s.toFixed(3));
    lamps.set(i, (force, hand) => { node.current!.dataset.by = hand ? "hand" : "music"; lamp.s = 0.35 + 0.65 * force; draw(); wake(lamp, draw); });
    return () => { lamps.delete(i); sleep(lamp); };
  }, [i, lamps]);
  return <i ref={node} className="piece-of" data-odd={odd ? "" : undefined} data-chosen={chosen ? "" : undefined} style={{ left, width: `calc(${right} - ${left})` }} />;
}
