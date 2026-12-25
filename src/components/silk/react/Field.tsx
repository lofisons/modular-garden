// A plane with points on it that a hand takes: the ground of the equaliser,
// the compressor, the envelope, the XY pad, the table and the grains. The
// value changes with the hand. A value that comes from elsewhere (an undo, a
// preset) is there at once, and the drawing travels to it.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { FEEL, Register } from "../core/body.ts";
import { click, sleep, wake } from "../core/clock.ts";
import { useBody, useDrag } from "./motion.ts";
import { clamp, useGesture, type Gesture } from "./value.ts";

/** A set of numbers on its way, all together. Held, they are where the hand is. */
export function useGlide(values: readonly number[], held = false): readonly number[] {
  const [shown, show] = useState(values), made = useRef<{ all: Register[]; body: Parameters<typeof wake>[0] }>(null), key = values.join();
  if (!made.current || made.current.all.length !== values.length) {
    if (made.current) sleep(made.current.body);
    const all = values.map((v) => new Register(v, FEEL.travel));
    made.current = { all, body: { step: (dt) => { for (const r of all) r.step(dt); }, settle: () => { for (const r of all) r.settle(); }, get resting() { return all.every((r) => r.resting); } } };
  }
  const { all, body } = made.current, first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    if (held) { sleep(body); all.forEach((r, i) => r.snap(values[i])); show(values); return; }
    all.forEach((r, i) => r.follow(values[i]));
    wake(body, () => show(all.map((r) => r.at)));
  }, [key, held, body]);
  useEffect(() => () => sleep(body), [body]);
  return held || shown.length !== values.length ? values : shown;
}

/** A point: its place in shares, y from the foot. */
export type Point = { id: string; x: number; y: number; label: string; text: string; mark?: string; tone?: string; off?: boolean; /** The way it goes. */ way?: "x" | "y" };
export type FieldProps<T> = Gesture<T> & {
  label: string;
  value: T;
  /** The value as shares, and back: what the drawing travels through. */
  pack: (value: T) => number[];
  unpack: (shares: readonly number[], value: T) => T;
  points: (value: T) => Point[];
  /** The value once a point is at a place; `was` is what it was when it was taken. */
  move: (was: T, id: string, x: number, y: number) => T;
  /** One press of an arrow. */
  step: (value: T, id: string, dx: number, dy: number, fine: boolean) => T;
  /** Tapped twice. */
  reset?: (value: T, id: string) => T;
  /** The wheel over a point, or Page Up and Page Down: up is 1. */
  turn?: (value: T, id: string, by: number) => T;
  chosen?: string;
  onChoose?: (id: string) => void;
  /** Pressed anywhere, the point comes. */
  jump?: boolean;
  onHold?: (held: boolean) => void;
  height?: number;
  square?: boolean;
  draw: (value: T, w: number, h: number) => ReactNode;
  children?: ReactNode;
  className?: string;
};

export function Field<T>({ label, value, pack, unpack, points, move, step, reset, turn, chosen, onChoose, jump, onHold, height = 260, square, draw, children, className, ...gesture }: FieldProps<T>) {
  const root = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), [held, setHeld] = useState<string | null>(null), g = useGesture(gesture), tap = useRef({ id: "", at: 0 });
  const seen = unpack(useGlide(pack(value), held != null), value), told = points(value), all = points(seen).map((p, i) => ({ ...p, text: told[i].text, now: told[i].way === "y" ? told[i].y : told[i].x }));
  const latest = useRef({ value, move, turn, g });
  latest.current = { value, move, turn, g };
  useLayoutEffect(() => {
    const n = root.current!, put = () => setSize({ w: n.clientWidth, h: n.clientHeight }), o = new ResizeObserver(put);
    put();
    o.observe(n);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    const n = root.current!;
    const wheel = (e: WheelEvent) => {
      const { turn, value, g } = latest.current, id = (e.target as Element).closest<HTMLElement>(".point")?.dataset.id;
      if (!turn || !id || !e.deltaY || e.ctrlKey) return;
      e.preventDefault();
      g.set(turn(value, id, -Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 60)));
    };
    n.addEventListener("wheel", wheel, { passive: false });
    return () => n.removeEventListener("wheel", wheel);
  }, []);
  const down = useDrag<HTMLDivElement>((e) => {
    const box = root.current!.getBoundingClientRect(), was = value, now = points(value), touch = e.pointerType === "touch";
    const own = (e.target as Element).closest<HTMLElement>(".point")?.dataset.id;
    const far = (p: Point) => Math.hypot(box.left + p.x * box.width - e.clientX, box.top + (1 - p.y) * box.height - e.clientY);
    const p = own ? now.find((p) => p.id === own)! : [...now].sort((a, b) => far(a) - far(b))[0];
    if (!p || (!own && !jump && far(p) > (touch ? 44 : 26))) return null;
    let x = p.x, y = p.y, lx = e.clientX, ly = e.clientY, moved = false, last = was;
    const put = () => { last = latest.current.move(was, p.id, clamp(x), clamp(y)); g.change(last); };
    root.current!.querySelector<HTMLElement>(`[data-id="${p.id}"]`)?.focus({ preventScroll: true });
    onChoose?.(p.id);
    onHold?.(true);
    setHeld(p.id);
    click(0.6);
    if (!own && jump) { x = (e.clientX - box.left) / box.width; y = 1 - (e.clientY - box.top) / box.height; moved = true; put(); }
    return {
      move(e) {
        if (!moved && Math.hypot(e.clientX - lx, e.clientY - ly) < (touch ? 5 : 2)) return;
        moved = true;
        const k = e.shiftKey ? 0.2 : 1;
        x += ((e.clientX - lx) / box.width) * k; y -= ((e.clientY - ly) / box.height) * k;
        // past the edge it waits for the hand to come back
        if (k === 1) { x = clamp(x, -0.5, 1.5); y = clamp(y, -0.5, 1.5); } else { x = clamp(x); y = clamp(y); }
        lx = e.clientX; ly = e.clientY;
        put();
      },
      end(back) {
        setHeld(null);
        onHold?.(false);
        if (back) { if (moved) g.back(was); return; }
        if (moved) { g.commit(last); tap.current.id = ""; return; }
        const t = performance.now(), twice = tap.current.id === p.id && t - tap.current.at < 340;
        tap.current = { id: twice ? "" : p.id, at: t };
        if (twice && reset) g.set(reset(was, p.id));
      },
    };
  });
  const key = (e: KeyboardEvent, id: string) => {
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key], page = { PageUp: 1, PageDown: -1 }[e.key];
    if (way) g.set(step(value, id, way[0], way[1], e.shiftKey));
    else if (page && turn) g.set(turn(value, id, page));
    else if ((e.key === "Backspace" || e.key === "Delete") && reset) g.set(reset(value, id));
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div ref={root} className={className ? `field ${className}` : "field"} role="group" aria-label={label} data-jump={jump ? "" : undefined} data-square={square ? "" : undefined} style={square ? undefined : { height }} onPointerDown={down}>
      {size.w > 0 && <svg width={size.w} height={size.h} aria-hidden="true">{draw(seen, size.w, size.h)}</svg>}
      {children}
      {all.map((p) => <Dot key={p.id} point={p} held={held === p.id} chosen={chosen === p.id} onKey={(e) => key(e, p.id)} onFocus={() => onChoose?.(p.id)} />)}
    </div>
  );
}

function Dot({ point: p, held, chosen, onKey, onFocus }: { point: Point & { now: number }; held: boolean; chosen: boolean; onKey: (e: KeyboardEvent) => void; onFocus: () => void }) {
  const node = useRef<HTMLSpanElement>(null), body = useBody(2, 0, (z) => node.current?.style.setProperty("--z", z.toFixed(3)));
  useEffect(() => body.stand(held ? 5 : 2), [held, body]);
  return (
    <span
      ref={node} className="point" role="slider" tabIndex={0} data-id={p.id} data-plain={p.mark ? undefined : ""} data-way={p.way} data-held={held ? "" : undefined} data-chosen={chosen ? "" : undefined} data-off={p.off ? "" : undefined}
      aria-label={p.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.now * 100)} aria-valuetext={p.text}
      onKeyDown={onKey} onFocus={onFocus} style={{ left: `${p.x * 100}%`, top: `${(1 - p.y) * 100}%`, ...(p.tone && { "--own": p.tone }) } as CSSProperties}
    ><b>{p.mark}</b></span>
  );
}
