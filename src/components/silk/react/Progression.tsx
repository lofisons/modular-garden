// Chords one after the other, each as long as it lasts. A block is carried by
// itself and the others make room; pulled by its end it lasts more or less.
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { FEEL } from "../core/body.ts";
import { click } from "../core/clock.ts";
import { usePaint } from "./Curves.tsx";
import { useBody, useDrag, usePlace } from "./motion.ts";
import type { LiveValue } from "./value.ts";
import { say } from "../core/words.ts";

export type ChordBlock = { id: string; name: string; /** Under it: its notes, its numeral. */ aside?: ReactNode; beats: number };
export type ProgressionProps = {
  label: string;
  blocks: readonly ChordBlock[];
  chosen?: string | null;
  onChoose?: (id: string | null) => void;
  /** Let go in another place. */
  onMove: (from: number, to: number) => void;
  /** How long it lasts now. `done` once, when the hand lets go. */
  /** Without it, how long a chord lasts is not in the hand. */
  onBeats?: (id: string, beats: number, done: boolean) => void;
  onGestureStart?: () => void;
  onRemove?: (id: string) => void;
  /** Where it sounds, in beats; null while it does not. */
  playing?: LiveValue;
  /** Beats in a bar. */
  bar?: number;
  /** It is never drawn shorter than this, in beats. */
  room?: number;
  most?: number;
  empty?: ReactNode;
  className?: string;
};
export function Progression({ label, blocks, chosen, onChoose, onMove, onBeats, onGestureStart, onRemove, playing, bar = 4, room = 16, most = 16, empty, className }: ProgressionProps) {
  const line = useRef<HTMLDivElement>(null), [carry, setCarry] = useState<{ from: number; to: number; at: number } | null>(null);
  const total = blocks.reduce((a, b) => a + b.beats, 0), wide = Math.max(room, Math.ceil(total / bar) * bar), latest = useRef(blocks);
  latest.current = blocks;
  const px = () => line.current!.offsetWidth / wide;
  const order = blocks.map((b) => b.id);
  if (carry) order.splice(carry.to, 0, order.splice(carry.from, 1)[0]);
  const at: Record<string, number> = {};
  let sum = 0;
  for (const id of order) { at[id] = sum; sum += blocks.find((b) => b.id === id)!.beats; }
  const move = (from: number, to: number) => { if (from !== to && to >= 0 && to < blocks.length) { click(0.8); onMove(from, to); } };
  const head = usePaint<number | null, HTMLElement>(playing, (n, v) => {
    n.style.visibility = v == null ? "hidden" : "";
    if (v != null) n.style.transform = `translateX(calc(${v.toFixed(3)} * var(--beat)))`;
    let end = 0;
    for (const b of latest.current) { const from = end; end += b.beats; line.current?.querySelector(`[data-id="${b.id}"]`)?.toggleAttribute("data-live", v != null && v >= from && v < end); }
  });
  return (
    <div className={className ? `chords-of ${className}` : "chords-of"}>
      <div className="chords-line" ref={line} role="group" aria-label={label} style={{ "--wide": wide } as CSSProperties}>
        <div className="chords-bars" aria-hidden="true">{Array.from({ length: Math.ceil(wide / bar) }, (_, i) => <span key={i} style={{ width: `calc(${bar} * var(--beat))` }}>{i + 1}</span>)}</div>
        <div className="chords-bed" style={{ "--bar": bar } as CSSProperties}>
          {!blocks.length && <p className="chords-none">{empty}</p>}
          {blocks.map((b, i) => (
            <Block
              key={b.id} block={b} number={i + 1} count={blocks.length} at={carry?.from === i ? carry.at : at[b.id]} held={carry?.from === i} chosen={chosen === b.id} most={most}
              onChoose={onChoose && (() => onChoose(chosen === b.id ? null : b.id))}
              onKey={(e) => {
                const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
                if (by && e.altKey) { e.preventDefault(); move(i, i + by); }
                else if (by && e.shiftKey) { if (!onBeats) return; const to = Math.min(most, Math.max(1, b.beats + by)); e.preventDefault(); if (to !== b.beats) { onGestureStart?.(); onBeats(b.id, to, true); } }
                else if (by) { e.preventDefault(); line.current!.querySelectorAll<HTMLElement>(".chord-face")[i + by]?.focus(); }
                else if (onRemove && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); const all = line.current!.querySelectorAll<HTMLElement>(".chord-face"); (all[i + 1] ?? all[i - 1])?.focus(); onRemove(b.id); }
              }}
              grab={(x) => {
                const beat = px(), start = at[b.id];
                let to = i, went = false;
                return {
                  move(e) {
                    if (!went && Math.abs(e.clientX - x) < 5) return;
                    went = true;
                    const from = Math.min(total - b.beats + 0.4, Math.max(-0.4, start + (e.clientX - x) / beat)), rest = blocks.filter((_, j) => j !== i);
                    // the place whose beginning is nearest to its own
                    let end = 0, next = 0, near = Math.abs(from);
                    rest.forEach((r, k) => { end += r.beats; const d = Math.abs(from - end); if (d < near) { near = d; next = k + 1; } });
                    if (next !== to) click(0.5);
                    setCarry({ from: i, to: (to = next), at: from });
                  },
                  end(back) { setCarry(null); if (went && !back && latest.current[i]?.id === b.id) move(i, to); return went; },
                };
              }}
              pull={onBeats && ((x) => {
                const k = px(), was = b.beats;
                let now = was;
                return {
                  move(e) { const to = Math.min(most, Math.max(1, Math.round(was + (e.clientX - x) / k))); if (to === now) return; if (now === was) onGestureStart?.(); now = to; click(0.4); onBeats(b.id, to, false); },
                  end(back) { if (now !== was) onBeats(b.id, back ? was : now, true); },
                };
              })}
            />
          ))}
          <i className="chords-head" ref={head as never} />
        </div>
      </div>
    </div>
  );
}

type Hold = { move: (e: globalThis.PointerEvent) => void; end: (back: boolean) => boolean | void };
function Block({ block, number, count, at, held, chosen, most, onChoose, onKey, grab, pull }: { block: ChordBlock; number: number; count: number; at: number; held: boolean; chosen: boolean; most: number; onChoose?: () => void; onKey: (e: KeyboardEvent) => void; grab: (x: number) => Hold; pull?: (x: number) => Hold }) {
  const node = useRef<HTMLDivElement>(null), went = useRef(false), [pulled, setPulled] = useState(false);
  const body = useBody(3, 0, (z) => node.current?.style.setProperty("--z", z.toFixed(3)));
  usePlace(at, (p) => node.current?.style.setProperty("--at", p.toFixed(4)), { feel: FEEL.travel, held });
  usePlace(block.beats, (p) => node.current?.style.setProperty("--beats", p.toFixed(4)), { feel: FEEL.travel });
  useLayoutEffect(() => body.stand(held ? 9 : chosen ? 6 : 3), [held, chosen, body]);
  const take = useDrag<HTMLButtonElement>((e) => { const h = grab(e.clientX); e.currentTarget.focus({ preventScroll: true }); return { move: h.move, end: (back) => { went.current = !!h.end(back); } }; });
  const stretch = useDrag<HTMLSpanElement>((e) => { const h = pull!(e.clientX); setPulled(true); return { move: h.move, end: (back) => { setPulled(false); h.end(back); } }; });
  // where a long name may go on to a second line
  const parts = block.name.split(/(?=sus|add|\(|[♭♯](?:5|9))/);
  return (
    <div ref={node} className="chord-of" data-id={block.id} data-chosen={chosen ? "" : undefined} data-carried={held ? "" : undefined} data-pulled={pulled ? "" : undefined}>
      <button type="button" className="chord-face" aria-pressed={onChoose ? chosen : undefined} aria-label={`${block.name}, ${block.beats} ${block.beats === 1 ? say("tiempo", "beat") : say("tiempos", "beats")}, ${say("puesto", "place")} ${number} ${say("de", "of")} ${count}`} aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Shift+ArrowLeft Shift+ArrowRight Delete"
        onPointerDown={(e) => { went.current = false; take(e); }} onKeyDown={onKey} onClick={() => { if (!went.current) onChoose?.(); went.current = false; }}>
        <b style={{ "--long": Math.max(...parts.map((p) => p.length)) } as CSSProperties}>{parts.map((p, i) => <i key={i}>{p}</i>)}</b>{block.aside && <span>{block.aside}</span>}
      </button>
      {pull && <span className="chord-end" aria-hidden="true" onPointerDown={stretch} title={`${say("Hasta", "Up to")} ${most} ${say("tiempos", "beats")}`} />}
    </div>
  );
}
