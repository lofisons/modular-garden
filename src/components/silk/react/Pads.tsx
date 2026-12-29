// Pads, from Kinu's: a window with a lamp, a name and the key that plays it.
// Struck near its top it is loud, near its foot soft; held and pulled, it is
// pressed more or less. The lamp is orange under a hand and mint when the
// music strikes it, as long as the hit was hard.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { padCell, padKey, PAD_ROWS } from "../../lofisounds/core/keys";
import { Register } from "../core/body.ts";
import { click, sleep, wake } from "../core/clock.ts";
import type { HitSource } from "../core/held.ts";
import { useBody, useComputerKeys, useHeld } from "./motion.ts";
import { clamp } from "./value.ts";

export type Pad<T extends string | number = string> = { id: T; label: string; waveform?: string };
export type PadsProps<T extends string | number> = {
  label: string;
  pads: readonly Pad<T>[];
  columns?: number;
  /** Struck, this hard (0..1). */
  onStrike: (id: T, force: number) => void;
  onRelease?: (id: T) => void;
  /** Held and pulled up or down: how hard it is pressed now. */
  onPressure?: (id: T, pressure: number) => void;
  /** The pad in hand elsewhere: its lane, its sound. */
  chosen?: T | null;
  /** What the music strikes, as it is heard. */
  hits?: HitSource<T>;
  /** The computer's keys play them as they lie, from "z" at the bottom left. */
  computerKeys?: boolean;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
};

const HIDDEN: CSSProperties = { visibility: "hidden" };
/** What a key plays with: it cannot say how hard it was struck. */
const PLAIN = 0.84;
type Face = { hit: (force: number, hand: boolean) => void; press: (force: number) => void; release: () => void };

export function Pads<T extends string | number>({ label, pads, columns = 4, onStrike, onRelease, onPressure, chosen, hits, computerKeys = false, disabled = false, className, style }: PadsProps<T>) {
  const faces = useRef(new Map<T, Face>());
  const held = useHeld<T>(
    (id, force) => {
      const f = faces.current.get(id);
      f?.press(force);
      f?.hit(force, true);
      onStrike(id, force);
    },
    (id) => {
      faces.current.get(id)?.release();
      onRelease?.(id);
    },
  );
  useEffect(() => { if (disabled) held.clear(); }, [disabled, held]);
  useEffect(() => hits?.subscribe((id, force) => { if (force) faces.current.get(id)?.hit(force, false); }), [hits]);
  const at = (k: string) => pads[padKey(k, columns, pads.length)];
  useComputerKeys(computerKeys && !disabled, (k) => { const p = at(k); if (p) held.take("key:" + k, p.id, PLAIN); }, (k) => held.drop("key:" + k));
  const pressure = useRef(onPressure);
  pressure.current = onPressure;
  const push = useCallback((id: T, p: number) => {
    faces.current.get(id)?.press(p);
    pressure.current?.(id, p);
  }, []);
  const rows = Math.ceil(pads.length / columns);
  return (
    <div className={className ? `pads ${className}` : "pads"} role="group" aria-label={label} style={{ "--columns": columns, ...style } as CSSProperties} onContextMenu={(e) => e.preventDefault()}>
      {pads.map((p, i) => {
        const { row, column } = padCell(i, columns, pads.length);
        const letter = computerKeys ? PAD_ROWS[rows - row]?.[column - 1] : undefined;
        return <One key={p.id} pad={p} letter={letter} place={{ gridRow: row, gridColumn: column }} chosen={chosen === p.id} disabled={disabled} faces={faces.current} held={held} push={push} />;
      })}
    </div>
  );
}

function One<T extends string | number>({ pad, letter, place, chosen, disabled, faces, held, push }: { pad: Pad<T>; letter?: string; place: CSSProperties; chosen: boolean; disabled: boolean; faces: Map<T, Face>; held: ReturnType<typeof useHeld<T>>; push: (id: T, p: number) => void }) {
  const node = useRef<HTMLButtonElement>(null), slip = useRef<HTMLSpanElement>(null);
  const body = useBody(6, 0, (z) => node.current?.style.setProperty("--z", z.toFixed(3)));
  // the lamp holds while the hand does, and goes out like one when it leaves
  const lamp = useMemo(() => ({
    s: 0, on: false,
    get resting() { return this.on || this.s < 0.01; },
    settle() { if (!this.on) this.s = 0; },
    step(dt: number) { if (!this.on) this.s *= Math.exp(-dt * 9); },
  }), []);
  const off = useMemo(() => new Register(0), []);
  useLayoutEffect(() => {
    const n = node.current!;
    const light = () => n.style.setProperty("--glow", lamp.s.toFixed(3));
    // at rest it is under its pad, exactly, and so not seen
    const slide = () => { slip.current!.style.visibility = off.resting ? "hidden" : ""; slip.current!.style.transform = `translate(${(off.slip * 7).toFixed(2)}px, ${(off.slip * 4).toFixed(2)}px)`; };
    faces.set(pad.id, {
      hit(force, hand) {
        n.dataset.by = hand || lamp.on ? "hand" : "music";
        lamp.s = Math.max(force, lamp.on ? lamp.s : 0);
        light();
        wake(lamp, light);
        off.kick(22 * force);
        wake(off, slide);
        if (hand) click(force);
        else body.strike(5 * force);
      },
      press(force) {
        n.dataset.held = "";
        lamp.on = true;
        lamp.s = force;
        light();
        body.press(0.35 + 0.65 * force);
      },
      release() {
        delete n.dataset.held;
        lamp.on = false;
        wake(lamp, light);
        body.release();
      },
    });
    return () => { faces.delete(pad.id); sleep(lamp); sleep(off); };
  }, [pad.id, faces, lamp, off, body]);
  const pull = useRef(new Map<number, { y: number; force: number; tall: number; moving: boolean }>());
  const lift = (id: number) => { pull.current.delete(id); held.drop("pointer:" + id); };
  return (
    <button
      ref={node} type="button" className="block pad" aria-label={pad.label} disabled={disabled} style={place} data-chosen={chosen ? "" : undefined}
      onPointerDown={(e) => {
        if (e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const r = e.currentTarget.getBoundingClientRect();
        const force = e.pointerType === "pen" && e.pressure ? e.pressure : clamp(1 - ((e.clientY - r.top) / r.height) * 0.68, 0.1);
        pull.current.set(e.pointerId, { y: e.clientY, force, tall: r.height, moving: false });
        held.take("pointer:" + e.pointerId, pad.id, force);
      }}
      onPointerMove={(e) => {
        const p = pull.current.get(e.pointerId);
        if (!p) return;
        if (Math.abs(e.clientY - p.y) > 6) p.moving = true;
        if (p.moving) push(pad.id, clamp(p.force + (p.y - e.clientY) / p.tall, 0.1));
      }}
      onPointerUp={(e) => lift(e.pointerId)}
      onPointerCancel={(e) => lift(e.pointerId)}
      onLostPointerCapture={(e) => lift(e.pointerId)}
      onKeyDown={(e) => { if (e.key !== " " && e.key !== "Enter") return; e.preventDefault(); if (!e.repeat) held.take("focus", pad.id, PLAIN); }}
      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); held.drop("focus"); } }}
      onBlur={() => held.at("focus") === pad.id && held.drop("focus")}
      // a screen reader's press: a click no pointer and no key made
      onClick={(e) => { if (e.detail || held.has(pad.id)) return; held.take("click", pad.id, PLAIN); setTimeout(() => held.drop("click"), 90); }}
    >
      <span className="slip" ref={slip} style={HIDDEN} />
      <span className="face"><span className="lamp" /><kbd aria-hidden="true">{letter}</kbd>{pad.waveform && (
        <svg className="pad-wave" aria-hidden="true" viewBox="0 0 80 32" preserveAspectRatio="none">
          <path d={pad.waveform} fill="currentColor" />
        </svg>
      )}<strong>{pad.label}</strong></span>
    </button>
  );
}
