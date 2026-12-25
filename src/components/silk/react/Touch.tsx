// What Kinu's hardware puts beside the knobs: a strip that is touched where
// one wants it, a ball that goes on rolling, a pedal, and a row of memories.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { FEEL } from "../core/body.ts";
import { click, motion, sleep, wake } from "../core/clock.ts";
import { Key } from "./Key.tsx";
import { useDrag, usePlace } from "./motion.ts";
import { clamp, useGesture, type Gesture } from "./value.ts";

type One = Gesture<number> & { label: string; value: number; legend?: boolean; format?: (v: number) => string; disabled?: boolean; className?: string; style?: CSSProperties };
const percent = (v: number) => `${Math.round(v * 100)} %`;
/** The keys of a part whose value goes from 0 to 1. */
const steps = (value: number, rest: number, set: (v: number) => void) => (e: KeyboardEvent) => {
  const by = e.shiftKey ? 0.002 : 0.01, to = ({ ArrowRight: value + by, ArrowUp: value + by, ArrowLeft: value - by, ArrowDown: value - by, PageUp: value + 0.1, PageDown: value - 0.1, Home: 0, End: 1, Backspace: rest, Delete: rest } as Record<string, number>)[e.key];
  if (to == null) return;
  e.preventDefault();
  set(clamp(Number(to.toFixed(4))));
};
const slider = (label: string, value: number, format: (v: number) => string, disabled?: boolean) => ({ role: "slider", tabIndex: disabled ? -1 : 0, "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(value * 100), "aria-valuetext": format(value), "aria-disabled": disabled || undefined }) as const;

/** It goes to where it is touched. With `returns` it is back at `rest` when the finger leaves it. */
export function Ribbon({ label, value, rest = 0, returns = false, legend = true, format = percent, disabled, className, style, ...gesture }: One & { rest?: number; returns?: boolean }) {
  const act = useGesture(gesture), node = useRef<HTMLDivElement>(null), ink = useRef<HTMLElement>(null), slip = useRef<HTMLElement>(null), [held, hold] = useState(false);
  const put = (n: HTMLElement | null, v: number) => { if (n) { n.style.left = `${Math.min(v, rest) * 100}%`; n.style.width = `${Math.abs(v - rest) * 100}%`; } };
  usePlace(value, (v) => { put(ink.current, v); node.current?.style.setProperty("--at", String(v)); }, { held, feel: FEEL.travel });
  usePlace(value, (v) => put(slip.current, v));
  const down = useDrag<HTMLDivElement>((e) => {
    if (disabled) return null;
    const b = e.currentTarget.getBoundingClientRect(), was = value, go = (x: number) => act.change(clamp((x - b.x - 6) / (b.width - 12)));
    hold(true); click(0.4); e.currentTarget.focus({ preventScroll: true }); go(e.clientX);
    return { move: (m) => go(m.clientX), end: (back) => { hold(false); back ? act.back(was) : returns ? act.set(rest) : act.commit(last.current); } };
  });
  const last = useRef(value); last.current = value;
  return (
    <div className={["ribbon-of", className].filter(Boolean).join(" ")} data-off={disabled || undefined} style={style}>
      {legend && <span className="over-of"><span className="legend">{label}</span><span className="count-of">{format(value)}</span></span>}
      <div ref={node} className="strip-of" data-held={held || undefined} {...slider(label, value, format, disabled)} onPointerDown={down} onDoubleClick={() => !disabled && !returns && act.set(rest)} onKeyDown={disabled ? undefined : steps(value, rest, act.set)}>
        <span className="lane-of"><i ref={slip} className="lane-slip" /><i ref={ink} className="lane-ink" /></span><span className="finger" />
      </div>
    </div>
  );
}

export type BallValue = { x: number; y: number };
const DOTS = (() => { const all: number[][] = []; for (let i = 0; i < 190; i++) { const y = 1 - (2 * (i + 0.5)) / 190, r = Math.sqrt(1 - y * y), a = i * 2.39996; all.push([r * Math.cos(a), y, r * Math.sin(a)]); } return all; })();
/** Let go while it rolls, it goes on by itself and slows down. A touch stops it. */
export function Ball({ label, names, value, format = percent, legend = true, size = 132, disabled, className, ...gesture }: Gesture<BallValue> & { label: string; names: [string, string]; value: BallValue; format?: (v: number, axis: "x" | "y") => string; legend?: boolean; size?: number; disabled?: boolean; className?: string }) {
  const act = useGesture(gesture), dots = useRef<SVGPathElement>(null), now = useRef(value), roll = useRef<{ stop: (commit: boolean) => void } | null>(null);
  now.current = value;
  const REACH = 260, R = 46;
  const draw = (x: number, y: number) => {
    const a = x * 5.2, b = y * 5.2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    let d = "";
    for (const [px, py, pz] of DOTS) {
      const x1 = px * ca + pz * sa, z1 = -px * sa + pz * ca, y1 = py * cb - z1 * sb, z = py * sb + z1 * cb;
      if (z < 0.05) continue;
      const r = 0.35 + 1.05 * z, cx = 60 + x1 * R, cy = 60 + y1 * R;
      d += `M${(cx - r).toFixed(1)} ${cy.toFixed(1)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0`;
    }
    dots.current?.setAttribute("d", d);
  };
  usePlace(value.x, (x) => { at.current.x = x; draw(at.current.x, at.current.y); }, { held: true });
  const at = useRef({ ...value });
  usePlace(value.y, (y) => { at.current.y = y; draw(at.current.x, at.current.y); }, { held: true });
  useEffect(() => { draw(value.x, value.y); return () => roll.current?.stop(true); }, []);
  const down = useDrag<HTMLDivElement>((e) => {
    if (disabled) return null;
    roll.current?.stop(true);
    const was = now.current, n = e.currentTarget; let [px, py] = [e.clientX, e.clientY], v = { ...was }, sx = 0, sy = 0, when = e.timeStamp;
    n.dataset.held = ""; click(0.4);
    return {
      move: (m) => {
        const k = (m.shiftKey ? 0.2 : 1) / REACH, dx = (m.clientX - px) * k, dy = -(m.clientY - py) * k, t = m.timeStamp, dt = Math.max(4, t - when) / 1000;
        [px, py, when] = [m.clientX, m.clientY, t];
        if (!dx && !dy) return;
        sx = sx * 0.4 + (dx / dt) * 0.6; sy = sy * 0.4 + (dy / dt) * 0.6;
        v = { x: clamp(v.x + dx), y: clamp(v.y + dy) };
        act.change(v);
      },
      end: (back, let_go) => {
        delete n.dataset.held;
        if (back) return act.back(was);
        if (motion.still || let_go - when > 90 || Math.hypot(sx, sy) < 0.25) return act.commit(v);
        // its own weight carries it: the value is where the ball is, all the way
        const body = { resting: false, settle() { this.resting = true; }, step(dt: number) { v = { x: clamp(v.x + sx * dt), y: clamp(v.y + sy * dt) }; const k = Math.exp(-dt * 3.2); if (v.x === 0 || v.x === 1) sx = 0; if (v.y === 0 || v.y === 1) sy = 0; sx *= k; sy *= k; if (Math.hypot(sx, sy) < 0.02) this.resting = true; act.change(v); if (this.resting) roll.current?.stop(true); } };
        roll.current = { stop: () => { sleep(body); body.resting = true; roll.current = null; act.commit(v); } };
        wake(body, () => {});
      },
    };
  });
  const axis = (k: "x" | "y", i: 0 | 1) => <input type="range" className="unseen" min={0} max={1000} value={Math.round(value[k] * 1000)} disabled={disabled} aria-label={`${label}, ${names[i]}`} aria-valuetext={format(value[k], k)} onChange={() => {}} onKeyDown={(e) => { roll.current?.stop(true); steps(value[k], 0.5, (v) => act.set({ ...value, [k]: v }))(e); }} />;
  return (
    <div className={["ball-of", className].filter(Boolean).join(" ")} role="group" aria-label={label} data-off={disabled || undefined}>
      {legend && <span className="legend">{label}</span>}
      <div className="ball" onPointerDown={down} onDoubleClick={() => { if (disabled) return; roll.current?.stop(true); act.set({ x: 0.5, y: 0.5 }); }} style={{ width: size, height: size }}>
        <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true"><circle className="ball-ring" cx={60} cy={60} r={56} /><circle className="orb" cx={60} cy={60} r={R + 2} /><path ref={dots} className="lattice" /></svg>
        {axis("x", 0)}{axis("y", 1)}
      </div>
      {legend && <span className="ball-says"><span>{names[0]} <b>{format(value.x, "x")}</b></span><span>{names[1]} <b>{format(value.y, "y")}</b></span></span>}
    </div>
  );
}

/** Seen from above, on its pivot: the toe goes down as it opens. */
export function Pedal({ label, value, legend = true, format = percent, disabled, className, style, rest = 1, height = 150, ...gesture }: One & { rest?: number; height?: number }) {
  const act = useGesture(gesture), art = useRef<SVGSVGElement>(null), last = useRef(value), [held, hold] = useState(false);
  last.current = value;
  usePlace(value, (t) => {
    const n = art.current; if (!n) return;
    const toe = 12 * (1 - t), heel = 12 * t, top = 16 - toe, low = 138 - heel, a = 14 + t * 3, b = 11 + (1 - t) * 3; // what is up is nearer, and wider
    n.querySelector(".pedal-top")!.setAttribute("d", `M${a} ${top}H${92 - a}L${92 - b} ${low}H${b}z`);
    [...n.querySelectorAll(".treads line")].forEach((l, i, all) => { const k = (i + 1) / (all.length + 1), y = top + (low - top) * k, x = a + (b - a) * k + 8; l.setAttribute("x1", String(x)); l.setAttribute("x2", String(92 - x)); l.setAttribute("y1", y.toFixed(2)); l.setAttribute("y2", y.toFixed(2)); });
  }, { held, feel: FEEL.travel });
  const down = useDrag<HTMLDivElement>((e) => {
    if (disabled) return null;
    const was = value; let y = e.clientY, v = value;
    hold(true); click(0.6); e.currentTarget.focus({ preventScroll: true });
    return { move: (m) => { v = clamp(v - ((m.clientY - y) / 130) * (m.shiftKey ? 0.2 : 1)); y = m.clientY; if (v !== last.current) act.change(v); }, end: (back) => { hold(false); back ? act.back(was) : act.commit(v); } };
  });
  return (
    <div className={["pedal-of", className].filter(Boolean).join(" ")} data-off={disabled || undefined} style={style}>
      {legend && <span className="legend">{label}</span>}
      <div className="pedal" data-held={held || undefined} {...slider(label, value, format, disabled)} aria-orientation="vertical" onPointerDown={down} onDoubleClick={() => !disabled && act.set(rest)} onKeyDown={disabled ? undefined : steps(value, rest, act.set)}>
        <svg ref={art} viewBox="0 0 92 150" height={height} width={(height * 92) / 150} aria-hidden="true"><path className="pedal-foot" d="M4 4H88V146H4z" /><path className="pedal-top" /><g className="treads">{Array.from({ length: 11 }, (_, i) => <line key={i} />)}</g></svg>
        <span className="pedal-scale" aria-hidden="true"><i style={{ height: `${value * 100}%` }} /></span>
      </div>
      {legend && <span className="count-of">{format(value)}</span>}
    </div>
  );
}

/** Memories. One key says where to keep what is there now, and the next number keeps it. */
export function Bank({ label, slots, value, changed = false, onRecall, onSave, columns = 4 }: { label: string; /** The name of what each keeps, or null. */ slots: readonly (string | null)[]; value: number | null; /** What is there now is no longer what was recalled. */ changed?: boolean; onRecall: (i: number) => void; onSave: (i: number) => void; columns?: number }) {
  const [saving, save] = useState(false);
  useEffect(() => { if (!saving) return; const k = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); save(false); } }; addEventListener("keydown", k, true); return () => removeEventListener("keydown", k, true); }, [saving]);
  return (
    <div className="bank-of" role="group" aria-label={label} data-saving={saving || undefined}>
      <span className="over-of"><span className="legend">{label}</span><span className="count-of" role="status">{saving ? "¿En cuál?" : value == null ? "" : `${slots[value] ?? ""}${changed ? ", cambiada" : ""}`}</span></span>
      <div className="slots" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {slots.map((s, i) => <Key key={i} className="memory" data-empty={s == null ? "" : undefined} data-lit={i === value ? (changed ? "half" : "full") : undefined} aria-label={`Memoria ${i + 1}, ${s ?? "vacía"}`} aria-current={i === value ? "true" : undefined} disabled={s == null && !saving} onClick={() => { if (saving) { onSave(i); save(false); } else onRecall(i); }}>{i + 1}</Key>)}
      </div>
      <Key size="compact" icon="save" pressed={saving} onClick={() => save((v) => !v)}>Guardar en…</Key>
    </div>
  );
}
