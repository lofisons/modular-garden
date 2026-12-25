// A reel behind its window: the choices are printed on it, one is in the
// middle and its neighbours look in. It is turned: by the wheel, by a hand or
// a finger that can throw it, by the arrows. What is above comes with up.
// The value is there at once; only the reel takes its time to arrive.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { FEEL } from "../core/body.ts";
import { click } from "../core/clock.ts";
import { Notches } from "../core/reel.ts";
import { useDrag, usePlace } from "./motion.ts";
import { clamp, typed, useGesture, type Gesture } from "./value.ts";
import { say } from "../core/words.ts";

export type ReelProps<T extends string | number> = Gesture<T> & {
  label: string;
  /** From the top down. For numbers see `numbers`. */
  options: readonly T[];
  value: T;
  format?: (value: T) => string;
  /** Tapped, or as soon as a digit is typed, it is a field. */
  write?: boolean;
  width?: number;
  disabled?: boolean;
  className?: string;
};
/** The numbers of a reel: the highest above. */
export const numbers = (min: number, max: number, step = 1) => Array.from({ length: Math.floor((max - min) / step + 1e-6) + 1 }, (_, i) => Number((min + (Math.floor((max - min) / step + 1e-6) - i) * step).toFixed(6)));

const ROW = 26, SEEN = 3;
export function Reel<T extends string | number>({ label, options, value, format = String, write = false, width = 84, disabled = false, className, ...gesture }: ReelProps<T>) {
  const act = useGesture(gesture), id = useId(), root = useRef<HTMLDivElement>(null), strip = useRef<HTMLDivElement>(null);
  const i = Math.max(0, options.indexOf(value)), last = options.length - 1, now = useRef(i), [hand, setHand] = useState<number | null>(null), [draft, setDraft] = useState<string | null>(null);
  now.current = i;
  const latest = useRef({ options, format, act, disabled });
  latest.current = { options, format, act, disabled };

  // seven words are enough for any reel: they are printed again as they go by
  const print = (at: number) => {
    const base = Math.round(at), { options, format } = latest.current;
    [...strip.current!.children].forEach((n, k) => {
      const w = base + k - SEEN, word = options[w] == null ? "" : format(options[w]);
      if (n.textContent !== word) n.textContent = word;
      (n as HTMLElement).style.transform = `translateY(${((w - at) * ROW).toFixed(2)}px)`;
      n.toggleAttribute("data-on", w === base);
    });
  };
  const place = useRef(i);
  const far = Math.abs((hand ?? i) - place.current);
  usePlace(hand ?? i, (at) => { place.current = at; print(at); }, { feel: far > 12 ? { omega: 16, zeta: 1 } : FEEL.travel, held: hand != null });
  useLayoutEffect(() => print(place.current));

  const turn = (to: number) => {
    const t = clamp(to, 0, last);
    if (t === now.current) return false;
    now.current = t;
    click(0.35);
    act.change(options[t]);
    return true;
  };

  // the wheel turns what is under it. One that began on the page stays the page's
  useEffect(() => {
    const n = root.current!, notches = new Notches();
    let elsewhere = -1e9, mine = -1e9, timer = 0, moved = false;
    const settle = () => { clearTimeout(timer); if (moved) latest.current.act.commit(latest.current.options[now.current]); moved = false; };
    const page = (e: WheelEvent) => { if (!(e.target as Element).closest?.(".reel .slot")) elsewhere = e.timeStamp; };
    const wheel = (e: WheelEvent) => {
      if (latest.current.disabled || e.ctrlKey || e.metaKey) return;
      if (e.timeStamp - elsewhere < 220 && e.timeStamp - mine > 220) { elsewhere = e.timeStamp; return; }
      mine = e.timeStamp;
      e.preventDefault();
      const by = notches.take(e.deltaY || e.deltaX, e.deltaMode, e.timeStamp);
      if (by && go.current(now.current + by)) moved = true;
      clearTimeout(timer);
      timer = window.setTimeout(settle, 400);
    };
    n.addEventListener("wheel", wheel, { passive: false });
    addEventListener("wheel", page, { passive: true, capture: true });
    addEventListener("pointerdown", settle, true);
    addEventListener("keydown", settle, true);
    return () => { settle(); n.removeEventListener("wheel", wheel); removeEventListener("wheel", page, true); removeEventListener("pointerdown", settle, true); removeEventListener("keydown", settle, true); };
  }, []);
  const go = useRef(turn);
  go.current = turn;

  const down = useDrag<HTMLDivElement>((e) => {
    if (disabled || draft != null) return null;
    const n = root.current!, box = n.getBoundingClientRect(), was = now.current, y0 = e.clientY, long = last > 40;
    let at = was, y = y0, t = e.timeStamp, speed = 0, far = false;
    n.focus({ preventScroll: true });
    n.dataset.held = "";
    return {
      move(e) {
        if (!far && Math.abs(e.clientY - y0) < 4) return;
        const dy = e.clientY - (far ? y : y0), dt = Math.max(1, e.timeStamp - t), v = dy / dt;
        far = true;
        // a long reel runs under a quick hand; Shift keeps it to the hand
        at = clamp(at - (dy / ROW) * (long && !e.shiftKey ? 1 + clamp(Math.abs(v) - 0.3, 0, 3) * 2 : 1), -0.4, last + 0.4);
        speed = speed * 0.5 + v * 0.5; y = e.clientY; t = e.timeStamp;
        setHand(at);
        turn(Math.round(at));
      },
      end(back) {
        delete n.dataset.held;
        setHand(null);
        if (back) { if (turn(was) || far) act.commit(options[was]); return; }
        if (!far) {
          const side = y0 < box.top + (box.height - ROW) / 2 ? -1 : y0 > box.bottom - (box.height - ROW) / 2 ? 1 : 0;
          if (side) { if (turn(was + side)) act.commit(options[now.current]); }
          else if (write) setDraft(format(value));
          return;
        }
        // thrown, it is where it will stop
        if (performance.now() - t < 60) turn(Math.round(at - (speed * 180) / ROW));
        if (now.current !== was) act.commit(options[now.current]);
      },
    };
  });

  const read = (text: string) => { const v = typed(text); return v == null ? null : (options.find((o) => o === v) ?? null); };
  const letters = useRef({ word: "", at: 0 });
  const key = (e: KeyboardEvent) => {
    if (disabled || draft != null) return;
    const by = { ArrowUp: -1, ArrowRight: -1, ArrowDown: 1, ArrowLeft: 1, PageUp: -10, PageDown: 10, Home: -last, End: last }[e.key];
    if (by && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); e.stopPropagation(); if (turn(now.current + by * (e.shiftKey && Math.abs(by) === 1 ? 10 : 1))) act.commit(options[now.current]); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (write && (e.key === "Enter" || /^[\d]$/.test(e.key))) { e.preventDefault(); setDraft(e.key === "Enter" ? format(value) : e.key); return; }
    if (write || e.key.length !== 1 || e.key === " ") return;
    // a list is found by its letters
    const l = letters.current, word = (l.word = (e.timeStamp - l.at < 700 ? l.word : "") + e.key.toLowerCase());
    l.at = e.timeStamp;
    const to = options.findIndex((o) => format(o).toLowerCase().startsWith(word));
    e.preventDefault();
    if (to >= 0 && turn(to)) act.commit(options[now.current]);
  };
  const close = (keep: boolean, back = false) => {
    const v = keep && draft != null ? read(draft) : null;
    setDraft(null);
    if (v != null && v !== value) act.set(v);
    if (back) root.current!.focus({ preventScroll: true });
  };
  const digits = useMemo(() => Array.from({ length: SEEN * 2 + 1 }, (_, k) => <span key={k} />), []);
  return (
    <div className={className ? `reel ${className}` : "reel"} style={{ width, "--row": `${ROW}px` } as CSSProperties} data-off={disabled ? "" : undefined}>
      <span className="legend" id={id}>{label}</span>
      <div
        ref={root} className="slot" role="spinbutton" tabIndex={disabled ? -1 : 0} aria-labelledby={id} aria-disabled={disabled || undefined}
        aria-valuemin={typeof value === "number" ? Number(options[last]) : 0} aria-valuemax={typeof value === "number" ? Number(options[0]) : last} aria-valuenow={typeof value === "number" ? value : i} aria-valuetext={format(value)}
        data-first={i === 0 ? "" : undefined} data-last={i === last ? "" : undefined} data-writing={draft != null ? "" : undefined} onPointerDown={down} onKeyDown={key}
      >
        <div ref={strip} className="print" aria-hidden="true">{digits}</div>
        {draft != null && (
          <input
            className="figure" type="text" inputMode="numeric" autoComplete="off" autoFocus aria-label={`${label}, ${say("valor", "value")}`} aria-invalid={read(draft) == null || undefined} value={draft}
            onFocus={(e) => draft === format(value) && e.currentTarget.select()} onChange={(e) => setDraft(e.currentTarget.value)} onBlur={() => close(true)} onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") read(draft) == null ? e.currentTarget.select() : close(true, true); if (e.key === "Escape") close(false, true); }}
          />
        )}
      </div>
    </div>
  );
}
