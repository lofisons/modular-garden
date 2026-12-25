// What every part that holds a number shares.
import { useRef } from "react";

/** A gesture is one step of undo: its start is said once, before its first change. */
export type Gesture<T> = {
  /** Once a gesture, before its first change. */
  onGestureStart?: () => void;
  onValueChange: (value: T) => void;
  /** Once, when the hand lets go of a value it changed. */
  onValueCommitted?: (value: T) => void;
  /** The gesture was given up and its value is back: there is nothing to undo. Without it, it is committed. */
  onGestureCancel?: () => void;
};

export function useGesture<T>({ onGestureStart, onValueChange, onValueCommitted, onGestureCancel }: Gesture<T>) {
  const latest = useRef({ onGestureStart, onValueChange, onValueCommitted, onGestureCancel });
  latest.current = { onGestureStart, onValueChange, onValueCommitted, onGestureCancel };
  const made = useRef<{ change: (v: T) => void; commit: (v: T) => void; set: (v: T) => void; back: (v: T) => void }>(null);
  if (!made.current) {
    let moving = false;
    const change = (v: T) => {
      if (!moving) {
        moving = true;
        latest.current.onGestureStart?.();
      }
      latest.current.onValueChange(v);
    };
    const commit = (v: T) => {
      moving = false;
      latest.current.onValueCommitted?.(v);
    };
    made.current = { change, commit, set: (v) => (change(v), commit(v)), back: (v) => { change(v); if (!latest.current.onGestureCancel) return commit(v); moving = false; latest.current.onGestureCancel(); } };
  }
  return made.current;
}

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** A value that lives outside React, read by whoever draws it: what an LFO or an automation makes of a knob. */
export type LiveValue = { getSnapshot: () => number | null; subscribe: (listener: () => void) => () => void };

/** A figure as it is typed: "2,5", "−6 dB". Null when it is not one. */
export function typed(text: string): number | null {
  const m = text.trim().replace(",", ".").replace("−", "-").match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*[^\d]*$/);
  return m ? Number(m[1]) : null;
}
