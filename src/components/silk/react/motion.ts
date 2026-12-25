// What moves, drawn straight into the page: React says what a part is, these
// say how it gets there, and no frame re-renders anything.
import { useEffect, useLayoutEffect, useRef, type PointerEvent, type KeyboardEvent } from "react";
import { Body, FEEL, Register } from "../core/body.ts";
import { click, sleep, wake } from "../core/clock.ts";
import { Held } from "../core/held.ts";

type Feel = { omega: number; zeta: number };
export type BodyRef = Pick<Body, "press" | "release" | "stand" | "strike">;

/** A height: `draw(z)` on the first paint and on every frame until it rests. */
export function useBody(rest: number, down: number, draw: (z: number) => void): BodyRef {
  const latest = useRef(draw);
  latest.current = draw;
  const made = useRef<{ b: Body; api: BodyRef; paint: () => void }>(null);
  if (!made.current) {
    const b = new Body(rest, down), paint = () => latest.current(b.z), run = () => wake(b, paint);
    made.current = { b, paint, api: { press: (f) => (b.press(f), run()), release: () => (b.release(), run()), stand: (z) => (b.stand(z), run()), strike: (px) => (b.strike(px), run()) } };
  }
  const { b, api, paint } = made.current;
  useLayoutEffect(() => {
    paint();
    return () => sleep(b);
  }, [b, paint]);
  // a new resting height: it goes there, but the first is where it was made
  const at = useRef(rest);
  useLayoutEffect(() => {
    if (at.current === rest) return;
    at.current = rest;
    api.stand(rest);
  }, [rest, api]);
  return api;
}

/** A place on its way to `value`; `held`, it is there at once, as the hand is. */
export function usePlace(value: number, draw: (at: number, slip: boolean) => void, { feel = FEEL.register, held = false, off = false }: { feel?: Feel; held?: boolean; off?: boolean } = {}) {
  const latest = useRef(draw);
  latest.current = draw;
  const made = useRef<{ r: Register; paint: () => void }>(null);
  if (!made.current) {
    const r = new Register(value, feel);
    made.current = { r, paint: () => latest.current(r.at, !r.resting) };
  }
  const { r, paint } = made.current;
  useLayoutEffect(() => {
    paint();
    return () => sleep(r);
  }, [r, paint]);
  const at = useRef(value);
  useLayoutEffect(() => {
    if (off) return;
    if (at.current === value && !held) return;
    at.current = value;
    if (held) {
      r.snap(value);
      sleep(r);
      paint();
    } else {
      r.follow(value);
      wake(r, paint);
    }
  }, [value, held, off, r, paint]);
  return made.current;
}

/** The handlers that push a body: a finger, a mouse, and Space or Enter. */
export function usePress(body: BodyRef, enabled = true, force = 0.6) {
  const held = useRef(false);
  const node = useRef<HTMLElement>(null);
  const down = (n: HTMLElement) => {
    if (!enabled || held.current) return;
    held.current = true;
    node.current = n;
    n.dataset.held = "";
    body.press();
    if (force) click(force);
  };
  const up = () => {
    if (!held.current) return;
    held.current = false;
    delete node.current?.dataset.held;
    body.release();
  };
  // what is turned off under a finger does not stay down
  useEffect(() => {
    if (!enabled) up();
  });
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (!e.button) down(e.currentTarget); },
    onPointerUp: up,
    onPointerCancel: up,
    onPointerLeave: up,
    onBlur: up,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) down(e.currentTarget); },
    onKeyUp: up,
  };
}

/** What a drag does: `end(true)` puts back what was there. */
export type Drag = { move: (e: globalThis.PointerEvent) => void; end: (back: boolean, /** When it was let go, as the browser saw it. */ at: number) => void };

/** One hand on one part, with its ways out: Escape, a lost pointer and a lost window put it back. */
export function useDrag<T extends HTMLElement | SVGElement>(start: (e: PointerEvent<T>) => Drag | null) {
  const stop = useRef<((back: boolean, at?: number) => void) | null>(null);
  useEffect(() => () => stop.current?.(true), []);
  return (e: PointerEvent<T>) => {
    if (e.button || stop.current) return;
    const drag = start(e);
    if (!drag) return;
    e.preventDefault();
    const n = e.currentTarget as HTMLElement, id = e.pointerId;
    n.setPointerCapture(id);
    const mine = (f: (e: globalThis.PointerEvent) => void) => (e: globalThis.PointerEvent) => { if (e.pointerId === id) f(e); };
    const move = mine(drag.move), up = mine((e) => stop.current?.(false, e.timeStamp)), lost = mine(() => stop.current?.(true));
    const blur = () => stop.current?.(true);
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      stop.current?.(true);
    };
    const all = [["pointermove", move], ["pointerup", up], ["pointercancel", lost], ["lostpointercapture", lost]] as const;
    for (const [t, f] of all) n.addEventListener(t, f);
    addEventListener("blur", blur);
    addEventListener("keydown", key, true);
    stop.current = (back, at = performance.now()) => {
      stop.current = null;
      for (const [t, f] of all) n.removeEventListener(t, f);
      removeEventListener("blur", blur);
      removeEventListener("keydown", key, true);
      if (n.hasPointerCapture(id)) n.releasePointerCapture(id);
      drag.end(back, at);
    };
  };
}

/** The computer's keys as an instrument: not while typing, nor with a modifier. */
export function useComputerKeys(on: boolean, down: (key: string) => void, up: (key: string) => void) {
  const latest = useRef({ down, up });
  latest.current = { down, up };
  useEffect(() => {
    if (!on) return;
    const held = new Set<string>();
    const press = (e: globalThis.KeyboardEvent) => {
      const t = e.target;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (t instanceof HTMLElement && (t.isContentEditable || t.matches("textarea, select, input:not([type=range])")))) return;
      const k = e.key.toLowerCase();
      if (k.length !== 1) return;
      held.add(k);
      latest.current.down(k);
    };
    const lift = (k: string) => { if (held.delete(k)) latest.current.up(k); };
    const release = (e: globalThis.KeyboardEvent) => lift(e.key.toLowerCase());
    const all = () => [...held].forEach(lift);
    addEventListener("keydown", press);
    addEventListener("keyup", release);
    addEventListener("blur", all);
    return () => {
      removeEventListener("keydown", press);
      removeEventListener("keyup", release);
      removeEventListener("blur", all);
      all();
    };
  }, [on]);
}

/** What plays, holds and lets go: struck once a hit, and nothing left sounding when it goes. */
export function useHeld<T>(on: (id: T, force: number) => void, off: (id: T) => void) {
  const latest = useRef({ on, off });
  latest.current = { on, off };
  const held = useRef<Held<T>>(null);
  held.current ??= new Held<T>((id, f) => latest.current.on(id, f), (id) => latest.current.off(id));
  useEffect(() => {
    const h = held.current!, clear = () => h.clear();
    addEventListener("blur", clear);
    return () => { removeEventListener("blur", clear); clear(); };
  }, []);
  return held.current;
}
