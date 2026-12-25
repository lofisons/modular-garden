// A number between two keys. Held, a key repeats and hurries; the word drags.
import { useEffect, useRef, type PointerEvent } from "react";
import { say } from "../core/words.ts";
import { Figure } from "./Figure.tsx";
import { Key } from "./Key.tsx";
import { clamp, useGesture, type Gesture } from "./value.ts";

export type NumberBoxProps = Gesture<number> & {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  parse?: (text: string) => number | null;
  /** The words of its two keys, before the label in lower case. */
  words?: { less: string; more: string };
  disabled?: boolean;
  className?: string;
};

export function NumberBox({ label, value, min, max, step = 1, format, parse, words = { less: say("Bajar", "Lower"), more: say("Subir", "Raise") }, disabled, className, ...gesture }: NumberBoxProps) {
  const act = useGesture(gesture);
  const now = useRef(value);
  now.current = value;
  const round = (v: number) => clamp(Math.round((v - min) / step) * step + min, min, max);
  const by = (n: number) => {
    const v = round(now.current + n * step);
    if (v === now.current) return false;
    now.current = v;
    act.change(v);
    return true;
  };
  // one gesture at a time: how to end it, and whether to put back what was there
  const running = useRef<((back: boolean) => void) | null>(null);
  const begin = (stop: () => void) => {
    running.current?.(false);
    const was = now.current;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      running.current?.(true);
    };
    const lost = () => running.current?.(true);
    addEventListener("keydown", esc, true);
    addEventListener("blur", lost);
    running.current = (back) => {
      running.current = null;
      stop();
      removeEventListener("keydown", esc, true);
      removeEventListener("blur", lost);
      if (back && now.current !== was) act.set((now.current = was));
      else if (now.current !== was) act.commit(now.current);
    };
  };
  useEffect(() => () => running.current?.(false), []);

  const held = useRef(false);
  const side = (d: 1 | -1) => ({
    onPointerDown: (e: PointerEvent) => {
      if (e.button || disabled) return;
      let timer = 0, wait = 340, count = 0;
      begin(() => clearTimeout(timer));
      held.current = true;
      by(d);
      const again = () => {
        // at its end there is nothing left to hold for
        if (!by(d * (count++ > 24 ? 5 : 1))) return running.current?.(false);
        wait = Math.max(38, wait * 0.8);
        timer = window.setTimeout(again, wait);
      };
      timer = window.setTimeout(again, wait);
    },
    onPointerUp: () => running.current?.(false),
    onPointerLeave: () => running.current?.(false),
    onPointerCancel: () => running.current?.(false),
    // a click no finger made: the keyboard, a screen reader
    onClick: () => {
      if (!held.current && by(d)) act.commit(now.current);
      held.current = false;
    },
  });
  const drag = useRef({ id: -1, y: 0, at: 0 });
  return (
    <div className={className ? `numbox ${className}` : "numbox"} role="group" aria-label={label}>
      <span
        className="legend"
        onPointerDown={(e) => {
          if (e.button || disabled) return;
          e.preventDefault();
          const n = e.currentTarget, id = e.pointerId;
          n.setPointerCapture(id);
          drag.current = { id, y: e.clientY, at: now.current };
          begin(() => { drag.current.id = -1; if (n.hasPointerCapture(id)) n.releasePointerCapture(id); });
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d.id !== e.pointerId) return;
          d.at = clamp(d.at + ((d.y - e.clientY) / 4) * step * (e.shiftKey ? 0.2 : 1), min, max);
          d.y = e.clientY;
          const v = round(d.at);
          if (v !== now.current) act.change((now.current = v));
        }}
        onPointerUp={() => running.current?.(false)}
        onPointerCancel={() => running.current?.(true)}
      >
        {label}
      </span>
      <div className="row">
        <HeldKey icon="minus" name={`${words.less} ${label.toLowerCase()}`} disabled={disabled || value <= min} on={side(-1)} />
        <Figure
          label={`${label}, ${say("valor", "value")}`} value={value} min={min} max={max} format={format} parse={parse} disabled={disabled}
          onValue={(v) => act.set(round(v))}
          onKeyDown={(e) => {
            const d = { ArrowUp: 1, ArrowDown: -1 }[e.key];
            if (!d) return;
            e.preventDefault();
            if (by(d * (e.shiftKey ? 10 : 1))) act.commit(now.current);
          }}
        />
        <HeldKey icon="plus" name={`${words.more} ${label.toLowerCase()}`} disabled={disabled || value >= max} on={side(1)} />
      </div>
    </div>
  );
}

/** The key's own press moves it; what surrounds it hears how long. */
function HeldKey({ icon, name, disabled, on: { onClick, ...hold } }: { icon: "plus" | "minus"; name: string; disabled?: boolean; on: Record<"onPointerDown" | "onPointerUp" | "onPointerLeave" | "onPointerCancel", (e: PointerEvent) => void> & { onClick: () => void } }) {
  return <span className="held" {...hold}><Key icon={icon} aria-label={name} disabled={disabled} onClick={onClick} /></span>;
}
