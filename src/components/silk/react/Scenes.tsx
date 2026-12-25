// The scenes of a piece, one after the other, each as wide as it lasts. A
// press sends one in at the next bar; carried, it changes place, and pulled
// by its end it goes round more times.
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { FEEL } from "../core/body.ts";
import { click } from "../core/clock.ts";
import { useBody, useDrag, usePlace } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";
import { say } from "../core/words.ts";

export type Scene = { id: string; name: string; /** How long it is once, in bars. */ bars: number; /** How many times it goes round. */ times: number; /** Which of the channels' colours it wears. */ hue?: number };
export type ScenesProps = {
  label: string;
  scenes: readonly Scene[];
  /** The one that sounds. */
  playing: string | null;
  /** The one that waits for its bar. */
  queued?: string | null;
  /** How far the one that sounds is, 0 to 1. */
  now: LiveValue;
  /** How near its turn is the one that waits, 0 to 1. */
  wait?: LiveValue;
  chosen?: string | null;
  /** Pressed: it sends it in, or takes back one that waits. */
  onCue: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onTimes: (id: string, times: number, done: boolean) => void;
  onGestureStart?: () => void;
  onRemove?: (id: string) => void;
  most?: number;
  className?: string;
};
const LEAST = 58, GAP = 6;
export function Scenes({ label, scenes, playing, queued, now, wait, chosen, onCue, onMove, onTimes, onGestureStart, onRemove, most = 8, className }: ScenesProps) {
  const line = useRef<HTMLDivElement>(null), [room, setRoom] = useState(600), [carry, setCarry] = useState<{ from: number; to: number; x: number } | null>(null), latest = useRef(scenes);
  latest.current = scenes;
  useLayoutEffect(() => { const n = line.current!, look = () => setRoom(n.clientWidth - 8); look(); const o = new ResizeObserver(look); o.observe(n); return () => o.disconnect(); }, []);
  // all get enough for a finger, and what is left goes by how long they are
  const long = (s: Scene) => s.bars * s.times, all = scenes.reduce((a, s) => a + long(s), 0) || 1, spare = Math.max(0, room - scenes.length * LEAST - (scenes.length - 1) * GAP), wide = (s: Scene) => LEAST + (spare * long(s)) / all;
  const order = scenes.map((s) => s.id);
  if (carry) order.splice(carry.to, 0, order.splice(carry.from, 1)[0]);
  const at: Record<string, number> = {};
  let x = 0;
  for (const id of order) { at[id] = x; x += wide(scenes.find((s) => s.id === id)!) + GAP; }
  useLayoutEffect(() => {
    const put = () => {
      const l = line.current!;
      l.querySelector<HTMLElement>("[data-playing]")?.style.setProperty("--done", clamp(now.getSnapshot() ?? 0).toFixed(4));
      l.querySelector<HTMLElement>("[data-queued]")?.style.setProperty("--wait", clamp(wait?.getSnapshot() ?? 0).toFixed(4));
    };
    put();
    const a = now.subscribe(put), b = wait?.subscribe(put);
    return () => { a(); b?.(); };
  }, [now, wait, playing, queued]);
  // the one that sounds is always in sight
  useLayoutEffect(() => { const n = line.current!.querySelector<HTMLElement>("[data-playing]"), l = line.current!; if (n && l.scrollWidth > l.clientWidth) l.scrollLeft = clamp(at[playing!] - 20, 0, l.scrollWidth - l.clientWidth); }, [playing]);
  const move = (from: number, to: number) => { if (from !== to && to >= 0 && to < scenes.length) { click(0.8); onMove(from, to); } };
  const faces = () => line.current!.querySelectorAll<HTMLElement>(".scene-face");
  return (
    <div ref={line} className={className ? `scenes ${className}` : "scenes"} role="group" aria-label={label}>
      <div className="scenes-all" style={{ width: Math.max(0, x - GAP) }}>
        {scenes.map((s, i) => (
          <Block key={s.id} scene={s} number={i + 1} count={scenes.length} x={carry?.from === i ? carry.x : at[s.id]} w={wide(s)} held={carry?.from === i} playing={playing === s.id} queued={queued === s.id} chosen={chosen === s.id} most={most}
            onCue={() => { click(0.8); onCue(s.id); }}
            onKey={(e) => {
              const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
              if (by && e.altKey) move(i, i + by);
              else if (by && e.shiftKey) { const to = clamp(s.times + by, 1, most); if (to !== s.times) { onGestureStart?.(); onTimes(s.id, to, true); } }
              else if (by) faces()[i + by]?.focus();
              else if (onRemove && (e.key === "Delete" || e.key === "Backspace")) { (faces()[i + 1] ?? faces()[i - 1])?.focus(); onRemove(s.id); }
              else return;
              e.preventDefault();
            }}
            grab={(x0) => {
              const from = at[s.id], w = wide(s);
              let to = i, went = false;
              return {
                move(e) {
                  if (!went && Math.abs(e.clientX - x0) < 6) return;
                  went = true;
                  const px = clamp(from + e.clientX - x0, -10, Math.max(0, x - GAP - w) + 10);
                  let end = 0, next = 0, near = Math.abs(px);
                  scenes.filter((_, j) => j !== i).forEach((r, k) => { end += wide(r) + GAP; const d = Math.abs(px - end); if (d < near) { near = d; next = k + 1; } });
                  if (next !== to) click(0.5);
                  setCarry({ from: i, to: (to = next), x: px });
                },
                end(back) { setCarry(null); if (went && !back && latest.current[i]?.id === s.id) move(i, to); return went; },
              };
            }}
            pull={(x0) => {
              // a step for the hand is always the same, however the others make room
              const was = s.times;
              let last = was;
              return { move(e) { const to = clamp(Math.round(was + (e.clientX - x0) / 34), 1, most); if (to === last) return; if (last === was) onGestureStart?.(); last = to; click(0.4); onTimes(s.id, to, false); }, end(back) { if (last !== was) onTimes(s.id, back ? was : last, true); } };
            }} />
        ))}
      </div>
    </div>
  );
}
type Hold = { move: (e: globalThis.PointerEvent) => void; end: (back: boolean) => boolean | void };
function Block({ scene: s, number, count, x, w, held, playing, queued, chosen, most, onCue, onKey, grab, pull }: { scene: Scene; number: number; count: number; x: number; w: number; held: boolean; playing: boolean; queued: boolean; chosen: boolean; most: number; onCue: () => void; onKey: (e: KeyboardEvent) => void; grab: (x: number) => Hold; pull: (x: number) => Hold }) {
  const node = useRef<HTMLDivElement>(null), went = useRef(false);
  const body = useBody(3, 0, (z) => node.current?.style.setProperty("--z", z.toFixed(3)));
  usePlace(x, (p) => node.current?.style.setProperty("--x", `${p.toFixed(2)}px`), { feel: FEEL.travel, held });
  usePlace(w, (p) => node.current?.style.setProperty("--w", `${p.toFixed(2)}px`), { feel: FEEL.travel });
  useLayoutEffect(() => body.stand(held ? 9 : playing ? 1 : 3), [held, playing, body]);
  const take = useDrag<HTMLButtonElement>((e) => { const h = grab(e.clientX); e.currentTarget.focus({ preventScroll: true }); return { move: h.move, end: (back) => { went.current = !!h.end(back); } }; });
  const stretch = useDrag<HTMLSpanElement>((e) => pull(e.clientX) as never);
  return (
    <div ref={node} className="scene-of" data-id={s.id} data-playing={playing ? "" : undefined} data-queued={queued ? "" : undefined} data-chosen={chosen ? "" : undefined} data-carried={held ? "" : undefined} style={{ "--hue": `var(--channel-${s.hue ?? 0})` } as CSSProperties}>
      <button type="button" className="scene-face" aria-current={playing ? "true" : undefined} aria-label={`${s.name}, ${s.bars} ${s.bars === 1 ? say("compás", "bar") : say("compases", "bars")}${s.times > 1 ? `, ${s.times} ${say("veces", "times")}` : ""}, ${say("puesto", "place")} ${number} ${say("de", "of")} ${count}${playing ? say(", suena", ", playing") : queued ? say(", espera su turno", ", waiting its turn") : ""}`} aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Shift+ArrowLeft Shift+ArrowRight Delete"
        onPointerDown={(e) => { went.current = false; take(e); }} onKeyDown={onKey} onClick={() => { if (!went.current) onCue(); went.current = false; }}>
        <i className="scene-done" /><b>{s.name}</b><span>{s.bars * s.times}{s.times > 1 && <em>×{s.times}</em>}</span>
      </button>
      <span className="scene-end" aria-hidden="true" title={`${say("Hasta", "Up to")} ${most} ${say("veces", "times")}`} onPointerDown={stretch} />
    </div>
  );
}
