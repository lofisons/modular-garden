// A shelf that is a wheel: the disc is its hub and the titles stand round it.
// It is thrown, it brakes, and it stops on one. The initials inside turn with
// it, each as far as its letter needs.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { FEEL } from "../core/body.ts";
import { click, sleep, wake } from "../core/clock.ts";
import { turned } from "../core/disc.ts";
import { carry, push } from "../core/groove.ts";
import { Notches } from "../core/reel.ts";
import type { Source } from "./Curves.tsx";
import { Disc } from "./Disc.tsx";
import { Glyph } from "./Glyph.tsx";
import { useDrag, usePlace } from "./motion.ts";
import { clamp } from "./value.ts";

export type Album = { id: string; title: string; artist: string; picture?: string };
export type DiscWheelProps = { label: string; discs: readonly Album[]; value: string; onValueChange: (id: string) => void; /** The one that sounds, which may be another. */ playing?: string | null; /** How loud it is, 0 to 1: the chosen name's shadow swells with it. */ level?: Source<number>; /** The one in front, pressed again. */ onOpen: (id: string) => void; className?: string };

/** Between one title and the next, in degrees. */
const STEP = 12.5, LETTER = 17;
/** How much the chosen name's shadow swells, over the size of its letters. It stands 0.08 below them, so up to there it does not show over them. */
const LOUD = 0.075;
const first = (t: string) => t.normalize("NFD").replace(/^(el|la|los|las)\s+/i, "")[0].toUpperCase();
export function DiscWheel({ label, discs, value, playing, level, onValueChange, onOpen, className }: DiscWheelProps) {
  const id = useId(), root = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), last = discs.length - 1;
  const i = Math.max(0, discs.findIndex((d) => d.id === value)), now = useRef(i), [hand, setHand] = useState<number | null>(null);
  now.current = i;
  const letters = useMemo(() => [...new Set(discs.map((d) => first(d.title)))], [discs]), letter = letters.indexOf(first(discs[i].title));
  const lay = (n: HTMLElement | null, at: number, step: number, reach: number) => n && [...n.children].forEach((c, k) => {
    const a = (k - at) * step, far = Math.abs(k - at), e = c as HTMLElement;
    e.style.setProperty("--a", `${a.toFixed(3)}deg`); e.style.setProperty("--push", clamp(k - at, -1, 1).toFixed(3)); e.style.setProperty("--near", clamp(1 - far).toFixed(3));
    e.style.visibility = far > reach ? "hidden" : "";
    e.style.opacity = far > reach - 1 ? clamp(reach - far).toFixed(2) : "";
    e.toggleAttribute("data-front", far < 0.5);
  });
  const place = useRef(i);
  usePlace(hand ?? i, (at) => { place.current = at; lay(ring.current, at, STEP, 3.7); }, { feel: Math.abs((hand ?? i) - place.current) > 6 ? { omega: 14, zeta: 1 } : FEEL.travel, held: hand != null });
  usePlace(letter, (at) => lay(inner.current, at, LETTER, 3.4), { feel: FEEL.travel });
  useEffect(() => {
    const n = root.current!, ink = push(), draw = () => n.style.setProperty("--swell", clamp(ink.x, 0, 0.08).toFixed(4));
    const m = { resting: false, settle() { ink.x = ink.to = 0; ink.v = 0; this.resting = true; }, step(dt: number) { carry(ink, dt, 34, 0.42); this.resting = ink.x === ink.to && !ink.v; } };
    const hear = () => { ink.to = clamp(level?.getSnapshot() ?? 0) ** 1.4 * LOUD; m.resting = false; wake(m, draw); };
    draw();
    const off = level?.subscribe(hear);
    return () => { off?.(); sleep(m); };
  }, [level]);
  const go = (to: number) => { const t = clamp(Math.round(to), 0, last); if (t === now.current) return; now.current = t; click(0.4); onValueChange(discs[t].id); };
  const latest = useRef(go); latest.current = go;
  useEffect(() => {
    const n = root.current!, notches = new Notches();
    const wheel = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); const by = notches.take(e.deltaY || e.deltaX, e.deltaMode, e.timeStamp); if (by) latest.current(now.current + by); };
    n.addEventListener("wheel", wheel, { passive: false });
    return () => n.removeEventListener("wheel", wheel);
  }, []);
  const down = useDrag<HTMLDivElement>((e) => {
    const n = root.current!, hub = n.querySelector(".cd-of")!.getBoundingClientRect(), cx = hub.x + hub.width / 2, cy = hub.y + hub.height / 2, was = now.current, target = (e.target as Element).closest<HTMLElement>("[data-k], [data-letter]"), onDisc = !target && Math.hypot(e.clientX - cx, e.clientY - cy) < hub.width / 2;
    let { clientX: x, clientY: y, timeStamp: t } = e, at = place.current, speed = 0, far = false;
    n.focus({ preventScroll: true });
    return {
      move(m) {
        if (!far && Math.hypot(m.clientX - x, m.clientY - y) < 5) return;
        const by = (-turned(cx, cy, x, y, m.clientX, m.clientY) * 360) / STEP, dt = Math.max(4, m.timeStamp - t);
        if (!far) n.dataset.held = "";
        far = true; at = clamp(at + by, -0.4, last + 0.4); speed = speed * 0.4 + (by / dt) * 0.6;
        ({ clientX: x, clientY: y, timeStamp: t } = m);
        setHand(at); go(at);
      },
      end(back, when) {
        delete n.dataset.held; setHand(null);
        if (back) return go(was);
        if (far) { if (when - t < 90) go(at + clamp(speed * 260, -9, 9)); return; }
        if (target?.dataset.letter) return go(discs.findIndex((d) => first(d.title) === target.dataset.letter));
        if (target) { const k = Number(target.dataset.k); k === now.current ? onOpen(discs[k].id) : go(k); return; }
        if (onDisc) onOpen(discs[now.current].id);
      },
    };
  });
  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const by = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 5, PageUp: -5, Home: -last, End: last } as Record<string, number>)[e.key];
    if (by) { e.preventDefault(); go(now.current + by); return; }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(discs[now.current].id); return; }
    if (e.key.length !== 1) return;
    // the same letter again goes on to its next title
    const l = e.key.toUpperCase(), order = discs.map((_, k) => (now.current + 1 + k) % discs.length), to = order.find((k) => first(discs[k].title) === l);
    if (to != null) { e.preventDefault(); go(to); }
  };
  return (
    <div ref={root} className={className ? `fan-of ${className}` : "fan-of"} role="listbox" tabIndex={0} aria-label={label} aria-activedescendant={`${id}${i}`} onPointerDown={down} onKeyDown={key}>
      <div className="fan-hub"><Disc id={discs[i].id} title={discs[i].title} artist={discs[i].artist} picture={discs[i].picture} /></div>
      <div ref={inner} className="fan-letters" aria-hidden="true">{letters.map((l) => <span key={l} data-letter={l}>{l}</span>)}</div>
      <div ref={ring} className="fan-titles">{discs.map((d, k) => <div key={d.id} id={`${id}${k}`} role="option" aria-selected={k === i} data-k={k} aria-label={`${d.title}, ${d.artist}${d.id === playing ? ", suena" : ""}`}><div className="fan-name"><b>{d.title}{d.id === playing && <Glyph name="sound" />}</b><span>{d.artist}</span></div></div>)}</div>
      <span className="fan-count" aria-hidden="true">{i + 1} / {discs.length}</span>
    </div>
  );
}
