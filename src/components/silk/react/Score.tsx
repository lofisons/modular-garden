// Sheet music that is played and written on: LOWKEY-FM's, engraved. A note is
// pressed to hear it and carried by the steps of its key. The lines of a staff
// are strings: what sounds plucks the nearest, and the note gets its second ink.
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { FEEL, Register } from "../core/body.ts";
import { click, motion, sleep, wake } from "../core/clock.ts";
import type { Tonality } from "../core/harmony.ts";
import { page, spot, xOf, type HeadAt, type Print, type System } from "../core/paper.ts";
import { MIDDLE, pitchAt, scored, type Hands, type ScoreNote } from "../core/score.ts";
import { SIGNS } from "../core/signs.ts";
import { Pluck, swung } from "../core/string.ts";
import { pitchName, place } from "../core/time.ts";
import { Counted } from "./meter.ts";
import { useDrag, usePlace } from "./motion.ts";
import { clamp, useGesture, type Gesture, type LiveValue } from "./value.ts";

export type ScoreProps = Gesture<ScoreNote[]> & {
  label: string;
  notes: readonly ScoreNote[];
  tonality: Tonality;
  /** All its ticks. */
  total: number;
  /** Which clefs. By itself it chooses the ones that fit. */
  hands?: Hands;
  /** A staff space, in px. */
  size?: number;
  now: LiveValue;
  chosen: string | null;
  onChoose: (id: string | null) => void;
  onStrike: (pitch: number, force: number) => void;
  /** Pressed where there is no note. */
  onSeek?: (tick: number) => void;
  /** With a length it writes: a press puts a note that long. */
  write?: number | null;
  /** Names for the new notes. */
  name: () => string;
  /** Written over the bars. */
  chords?: readonly { at: number; name: string }[];
  /** It scrolls inside this. Without it, it is as tall as its music. */
  height?: number | string;
  className?: string;
};
const LOW = 24, HIGH = 96;

export function Score({ label, notes, tonality, total, hands = "auto", size = 9, now, chosen, onChoose, onStrike, onSeek, write = null, name, chords, height, className, ...gesture }: ScoreProps) {
  const time = useContext(Counted), g = useGesture(gesture), box = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0), [held, setHeld] = useState<string | null>(null), [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const n = sheet.current!, look = () => setWidth(n.clientWidth);
    look();
    const o = new ResizeObserver(look);
    o.observe(n);
    return () => o.disconnect();
  }, []);
  const score = useMemo(() => scored(notes, { tonality, meter: time, total, hands }), [notes, tonality.root, tonality.minor, time, total, hands]);
  const paper = useMemo(() => (width > 60 ? page(score, width, size, chords ? size * 2.4 : 0) : null), [score, width, size, !chords]);
  const latest = useRef({ paper, notes });
  latest.current = { paper, notes };
  const systems = useRef<(SVGSVGElement | null)[]>([]), hit = useRef<Map<string, (force: number) => void>>(new Map());

  // the head, what it lights, and the page that turns
  const cursor = useRef<HTMLElement>(null), away = useRef(-1), seen = useRef(-1), roll = useMemo(() => new Register(0, FEEL.travel), []);
  useLayoutEffect(() => {
    if (!paper) return;
    const lit = new Set<Element>(), marks = paper.systems.flatMap((s, i) => s.heads.map((h, k) => ({ h, i, k })));
    let first = true;
    const put = () => {
      const t = now.getSnapshot(), c = cursor.current!;
      c.hidden = t == null;
      for (const { h, i, k } of marks) {
        const n = systems.current[i]?.querySelector(`[data-k="${k}"]`), on = t != null && t >= h.at && t < h.at + h.len;
        if (!n || on === lit.has(n)) continue;
        n.toggleAttribute("data-lit", on);
        if (on) { lit.add(n); if (!h.tied && !first && t! - h.at < 14) hit.current.get(`${i}:${k}`)?.(0.7); } else lit.delete(n);
      }
      first = false;
      if (t == null) { seen.current = -1; return; }
      const at = xOf(paper, Math.min(t, total - 0.01)), s = paper.systems[at.system];
      c.style.transform = `translate(${(at.x + size * 0.6).toFixed(1)}px, ${(s.y + s.staves[0] - size).toFixed(1)}px)`;
      c.style.height = `${s.staves.at(-1)! - s.staves[0] + size * 6}px`;
      if (at.system === seen.current) return;
      seen.current = at.system;
      // it goes on only from what a hand has not left
      const b = box.current!;
      if (away.current === at.system || b.scrollHeight <= b.clientHeight + 1) return;
      away.current = -1;
      if (s.y >= b.scrollTop && s.y + s.h <= b.scrollTop + b.clientHeight) return;
      const to = clamp(s.y - size, 0, b.scrollHeight - b.clientHeight), paint = () => { b.scrollTop = roll.at; };
      if (motion.still) { b.scrollTop = to; return; }
      roll.snap(b.scrollTop); roll.follow(to); wake(roll, paint);
    };
    put();
    const off = now.subscribe(put);
    return () => { off(); for (const n of lit) n.removeAttribute("data-lit"); };
  }, [paper, now, total, size, roll]);
  useEffect(() => () => sleep(roll), [roll]);
  const hold = () => { sleep(roll); away.current = seen.current; };

  const strike = (i: number, k: number, pitch: number) => { hit.current.get(`${i}:${k}`)?.(0.8); onStrike(pitch, 0.8); };
  const carried = (all: readonly ScoreNote[], id: string, pitch: number) => all.map((n) => (n.id === id ? { ...n, pitch: clamp(pitch, LOW, HIGH) } : n));
  const used = useRef(0);
  const down = useDrag<HTMLDivElement>((e) => {
    const n = (e.target as Element).closest<SVGGElement>("[data-k]");
    if (!n || !paper) return null;
    const i = Number(n.dataset.i), k = Number(n.dataset.k), h = paper.systems[i].heads[k], was = [...notes], y0 = e.clientY;
    used.current = performance.now();
    if (e.altKey && write != null) { click(0.8); g.set(was.filter((x) => x.id !== h.id)); onChoose(null); return null; }
    n.focus({ preventScroll: true });
    onChoose(h.id);
    click(0.5);
    strike(i, k, h.pitch);
    let pitch = h.pitch, last = was, moved = false;
    return {
      move(e) {
        const by = Math.round((y0 - e.clientY) / (size / 2)), to = by ? clamp(pitchAt(h.step + by, score.fifths), LOW, HIGH) : h.pitch;
        if (Math.abs(e.clientY - y0) > 3) setHeld(h.id);
        if (to === pitch) return;
        pitch = to; moved = true;
        click(0.35);
        onStrike(pitch, 0.6);
        g.change((last = carried(was, h.id, pitch)));
      },
      end(back) { used.current = performance.now(); setHeld(null); if (moved) back ? g.back(was) : g.commit(last); },
    };
  });
  const under = (e: { clientX: number; clientY: number }) => { const r = sheet.current!.getBoundingClientRect(); return spot(paper!, score, e.clientX - r.left, e.clientY - r.top); };
  const ground = (e: MouseEvent) => {
    if (!paper || performance.now() - used.current < 400 || (e.target as Element).closest("[data-k]")) return;
    const p = under(e);
    if (write == null) { if (chosen) onChoose(null); return onSeek?.(p.tick); }
    const id = name(), at = Math.floor(p.tick / Math.min(48, write) + 0.25) * Math.min(48, write);
    click(0.8);
    onStrike(p.pitch, 0.8);
    g.set([...notes, { id, pitch: p.pitch, ...(score.clefs.length > 1 && { hand: p.staff ? "left" as const : "right" as const }), start: clamp(at, 0, total - 1), length: Math.min(write, total - at) }]);
    onChoose(id);
  };
  const hover = (e: PointerEvent) => {
    if (write == null || !paper || e.pointerType === "touch" || (e.target as Element).closest("[data-k]")) return setGhost(null);
    const p = under(e), s = paper.systems[p.system], x = xOf(paper, Math.floor(p.tick / Math.min(48, write) + 0.25) * Math.min(48, write)).x, y = s.y + s.staves[p.staff] + 2 * size - ((p.step - MIDDLE[score.clefs[p.staff]]) * size) / 2;
    setGhost((g) => (g?.x === x && g.y === y ? g : { x, y }));
  };
  useEffect(() => { if (write == null) setGhost(null); }, [write]);

  // one stop of Tab for the whole of it: the arrows go from note to note
  const order = useMemo(() => paper?.systems.flatMap((s, i) => s.heads.map((h, k) => ({ h, i, k }))).filter((x) => !x.h.tied).sort((a, b) => a.h.at - b.h.at || b.h.pitch - a.h.pitch) ?? [], [paper]), stop = order.some((x) => x.h.id === chosen) ? chosen : order[0]?.h.id;
  const reach = (id: string | undefined) => { if (!id) return box.current!.focus({ preventScroll: true }); onChoose(id); requestAnimationFrame(() => { const n = box.current?.querySelector<SVGGElement>(`[data-id="${CSS.escape(id)}"][tabindex="0"]`); n?.focus({ preventScroll: true }); n?.scrollIntoView({ block: "nearest" }); }); };
  const key = (e: KeyboardEvent) => {
    const n = (e.target as Element).closest<SVGGElement>("[data-k]"), at = order.findIndex((x) => x.h.id === n?.dataset.id), here = order[at];
    if (!here) return;
    const { h, i, k } = here, way = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (way) { const pitch = clamp(e.altKey ? h.pitch + way : e.shiftKey ? h.pitch + way * 12 : pitchAt(h.step + way, score.fifths), LOW, HIGH); g.set(carried(notes, h.id, pitch)); onStrike(pitch, 0.7); reach(h.id); }
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const to = order[at + (e.key === "ArrowRight" ? 1 : -1)]; if (to) { strike(to.i, to.k, to.h.pitch); reach(to.h.id); } }
    else if (e.key === "Delete" || e.key === "Backspace") { g.set(notes.filter((x) => x.id !== h.id)); const to = order[at + 1] ?? order[at - 1]; reach(to?.h.id); }
    else if (e.key === "Enter" || e.key === " ") strike(i, k, h.pitch);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div ref={box} className={className ? `score ${className}` : "score"} role="group" aria-label={label} tabIndex={-1} style={{ height, "--sp": `${size}px` } as CSSProperties} data-write={write != null ? "" : undefined} onWheel={hold} onTouchMove={hold} onPointerDown={down} onClick={ground} onPointerMove={hover} onPointerLeave={() => setGhost(null)} onKeyDown={key}>
      <div ref={sheet} className="score-page" style={{ height: paper?.height }}>
        {paper?.systems.map((s, i) => <Line key={i} at={i} s={s} sp={size} width={width} mids={score.clefs.map((c) => MIDDLE[c])} chosen={chosen} held={held} stop={stop} node={(n) => { systems.current[i] = n; }} hit={hit.current} chords={chords?.filter((c) => s.bars.some((b) => b.index === Math.floor(c.at / score.bar))).map((c) => ({ name: c.name, x: xOf(paper, c.at).x }))} say={(h) => `${pitchName(h.pitch)}, en ${place(h.at, time)}`} />)}
        <i ref={cursor} className="score-now" hidden />
        {ghost && write != null && <svg className="score-ghost" aria-hidden="true" style={{ transform: `translate(${ghost.x}px, ${ghost.y}px)` }}><Ink p={{ sign: write >= 192 ? "whole" : write >= 96 ? "half" : "head", x: 0, y: 0 }} sp={size} /></svg>}
      </div>
    </div>
  );
}
const Ink = ({ p, sp, className }: { p: Print; sp: number; className?: string }) => <path className={className ?? (p.soft ? "soft-of" : undefined)} d={SIGNS[p.sign][1]} transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${((sp / 250) * (p.sx ?? 1)).toFixed(5)} ${((-sp / 250) * (p.sy ?? 1)).toFixed(5)})`} />;

type LineProps = { at: number; s: System; sp: number; width: number; mids: number[]; chosen: string | null; held: string | null; stop?: string | null; node: (n: SVGSVGElement | null) => void; hit: Map<string, (force: number) => void>; chords?: { name: string; x: number }[]; say: (h: HeadAt) => string };
function Line({ at, s, sp, width, mids, chosen, held, stop, node, hit, chords, say }: LineProps) {
  const strings = useRef<(SVGPathElement | null)[]>([]), plucks = useRef<Pluck[]>([]), latest = useRef(s);
  latest.current = s;
  const yOf = (n: number) => s.staves[Math.floor(n / 5)] + (n % 5) * sp;
  useLayoutEffect(() => { plucks.current = s.staves.flatMap(() => [0, 1, 2, 3, 4].map(() => new Pluck(0.35))); return () => plucks.current.forEach(sleep); }, [s.staves.length]);
  const pluck = (h: HeadAt, force: number) => {
    const n = h.staff * 5 + clamp(Math.round((mids[h.staff] + 4 - h.step) / 2), 0, 4), p = plucks.current[n];
    if (!p) return;
    p.strike(force);
    wake(p, () => { const s = latest.current, i = Math.floor(n / 5); if (s.staves[i] != null) strings.current[n]?.setAttribute("d", swung(s.left, s.right, s.staves[i] + (n % 5) * sp, p.at * sp * 0.22)); });
  };
  return (
    <svg ref={node} className="score-line" width={width} height={s.h} style={{ top: s.y }} aria-hidden={s.heads.length ? undefined : true}>
      {s.staves.flatMap((_, i) => [0, 1, 2, 3, 4].map((l) => <path key={i * 5 + l} ref={(p) => { strings.current[i * 5 + l] = p; }} className="staff-of" d={`M${s.left} ${yOf(i * 5 + l)}H${s.right}`} />))}
      <path className="thin-of" d={s.thin} />
      {s.prints.map((p, i) => <Ink key={i} p={p} sp={sp} />)}
      {chords?.map((c) => <text key={c.x} x={c.x} y={sp * 1.6}>{c.name}</text>)}
      <path className="ink-of" d={s.ink} />
      {s.heads.map((h, k) => <Note key={`${h.id}:${h.at}`} h={h} i={at} k={k} sp={sp} chosen={chosen === h.id} held={held === h.id} stop={!h.tied && stop === h.id} say={say(h)} hit={hit} pluck={pluck} />)}
    </svg>
  );
}
function Note({ h, i, k, sp, chosen, held, stop, say, hit, pluck }: { h: HeadAt; i: number; k: number; sp: number; chosen: boolean; held: boolean; stop: boolean; say: string; hit: Map<string, (force: number) => void>; pluck: (h: HeadAt, force: number) => void }) {
  const node = useRef<SVGGElement>(null), late = useRef<SVGGElement>(null), off = useMemo(() => new Register(0, { omega: 16, zeta: 0.5 }), []), w = (SIGNS[h.sign][0] / 250) * sp;
  // a step up or down is a way, not a jump
  usePlace(h.y, (y) => node.current?.setAttribute("transform", `translate(${h.x.toFixed(2)} ${y.toFixed(2)})`), { feel: held ? { omega: 60, zeta: 0.9 } : FEEL.travel });
  useLayoutEffect(() => {
    const id = `${i}:${k}`;
    hit.set(id, (force) => { pluck(h, force); off.kick(sp * 9 * force); wake(off, () => late.current?.setAttribute("transform", `translate(${(off.slip * 1.2).toFixed(2)} ${(off.slip * 0.8).toFixed(2)})`)); });
    return () => { hit.delete(id); };
  });
  useEffect(() => () => sleep(off), [off]);
  const reach = Math.max(11, sp * 1.1);
  return (
    <g ref={node} className="note-of" data-i={i} data-k={k} data-id={h.id} data-chosen={chosen ? "" : undefined} data-held={held ? "" : undefined} role="slider" tabIndex={stop ? 0 : -1} aria-label={say} aria-valuemin={LOW} aria-valuemax={HIGH} aria-valuenow={h.pitch} aria-valuetext={pitchName(h.pitch)}>
      <rect className="reach-of" x={-reach} y={-reach * 0.75} width={reach * 2} height={reach * 1.5} />
      <g ref={late} className="late-of"><Ink p={{ sign: h.sign, x: -w / 2, y: 0 }} sp={sp} /></g>
      <Ink p={{ sign: h.sign, x: -w / 2, y: 0 }} sp={sp} className="head-of" />
    </g>
  );
}
