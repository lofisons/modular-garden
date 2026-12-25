// Where a sound comes from: operators that bend each other, a table of
// cycles, a cloud of grains.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Knob as K } from "../../lofisounds/primitives/knob/react";
import type { KnobTouch } from "../../lofisounds/primitives/knob/core";
import { click } from "../core/clock.ts";
import { between, depths, line, reaches, shelf, shelfAt, type Links } from "../core/sound.ts";
import { outline, path } from "../core/time.ts";
import { usePaint, type Source } from "./Curves.tsx";
import { Field, useGlide } from "./Field.tsx";
import { useDrag } from "./motion.ts";
import { clamp, useGesture, type Gesture } from "./value.ts";

// ---- FM
const TOUCH: KnobTouch = { fine: 0.2, range: 160, wheel: "focus" }, LETTERS = "ABCDEFGH", said = (v: number) => v.toFixed(2).replace(".", ",");
export type FMProps = Gesture<Links> & { label: string; value: Links; tones: readonly string[]; chosen: number; onChoose: (operator: number) => void; max?: number; className?: string };
const linked = (l: Links, to: number, from: number, v: number): Links => l.map((row, i) => (i === to ? row.map((x, k) => (k === from ? v : x)) : row));

/** Who bends whom, and how much: a square each. Dragged up, more; tapped twice, nothing. */
export function Matrix({ label, value, tones, chosen, onChoose, max = 6, className, ...gesture }: FMProps) {
  const act = useGesture(gesture), n = value.length - 1;
  return (
    <div className={className ? `matrix ${className}` : "matrix"} role="group" aria-label={label} style={{ "--n": n } as CSSProperties}>
      <span />{value[0].map((_, from) => <button key={from} type="button" className="who" aria-label={`Operador ${LETTERS[from]}`} aria-pressed={from === chosen} onClick={() => onChoose(from)} style={{ "--own": tones[from] } as CSSProperties}>{LETTERS[from]}</button>)}
      {value.map((row, to) => to !== n - 1 && [
        <span key={"r" + to} className="to">{to === n ? "Oír" : LETTERS[to]}</span>,
        ...row.map((v, from) => {
          if (!reaches(to, from, n)) return <i key={to + ":" + from} className="none" />;
          const top = to === n ? 1 : max;
          return (
            <K.Root key={to + ":" + from} className="link-cell" data-set={v > 0 || undefined} data-chosen={from === chosen || undefined} value={v} min={0} max={top} step={top / 100} largeStep={top / 10} defaultValue={0} dragMode="vertical" touch={TOUCH} style={{ "--own": tones[from], "--share": v / top } as CSSProperties}
              onValueChange={(x: number) => act.change(linked(value, to, from, x))} onValueCommitted={(x: number) => act.commit(linked(value, to, from, x))}>
              <K.Control className="cell-face" onPointerDown={() => onChoose(from)}><b aria-hidden="true">{v ? said(v) : "·"}</b><K.Thumb className="seat" aria-label={to === n ? `${LETTERS[from]} se oye` : `${LETTERS[from]} mueve a ${LETTERS[to]}`} getAriaValueText={(_: string, x: number) => said(x)} /></K.Control>
            </K.Root>
          );
        }),
      ])}
    </div>
  );
}

/** The same, drawn as it flows: from above down to what is heard. From one to another a hand draws a link; along one it has, it takes it away. */
export function Algorithm({ label, value, tones, chosen, onChoose, className, ...gesture }: FMProps) {
  const act = useGesture(gesture), node = useRef<HTMLDivElement>(null), n = value.length - 1, deep = depths(value), most = Math.max(1, ...deep.map((d) => d ?? 0));
  const [pull, setPull] = useState<{ from: number; x: number; y: number; to: number | null } | null>(null);
  const shown = useGlide(deep.map((d) => (d == null ? 0.1 : 0.68 - (d / most) * 0.56))), at = (i: number) => (i === n ? { x: 0.5, y: 0.92 } : { x: (i + 0.5) / n, y: shown[i] });
  const down = useDrag<HTMLDivElement>((e) => {
    const own = (e.target as Element).closest<HTMLElement>("[data-op]"), box = node.current!.getBoundingClientRect();
    if (!own) return null;
    const from = Number(own.dataset.op), x0 = e.clientX, y0 = e.clientY;
    let to: number | null = null, far = false;
    own.focus({ preventScroll: true });
    onChoose(from);
    click(0.6);
    return {
      move(e) {
        if (!far && Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return;
        far = true;
        const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
        let best: number | null = null, near = 0.14;
        for (let i = 0; i <= n; i++) if (reaches(i, from, n) && i !== from) { const p = at(i), d = i === n ? Math.max(0, Math.abs(x - p.x) - 0.3) + Math.abs(y - p.y) : Math.hypot(x - p.x, y - p.y); if (d < near) { near = d; best = i; } }
        if (best !== to && best != null) click(0.5);
        setPull({ from, x, y, to: (to = best) });
      },
      end(back) { setPull(null); if (!back && to != null) act.set(linked(value, to, from, value[to][from] ? 0 : to === n ? 0.7 : 1.5)); },
    };
  });
  const wire = (a: { x: number; y: number }, b: { x: number; y: number }) => `M${a.x * 100} ${a.y * 100}C${a.x * 100} ${(a.y + (b.y - a.y) * 0.5) * 100} ${b.x * 100} ${(a.y + (b.y - a.y) * 0.5) * 100} ${b.x * 100} ${b.y * 100}`;
  return (
    <div ref={node} className={className ? `algorithm ${className}` : "algorithm"} role="group" aria-label={label} onPointerDown={down}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {value.flatMap((row, to) => row.map((v, from) => v > 0 && <path key={to + ":" + from} d={wire(at(from), at(to))} style={{ stroke: tones[from], strokeWidth: 1.5 + (v / (to === n ? 1 : 6)) * 4 }} className={pull?.from === from && pull.to === to ? "going" : undefined} />))}
        {pull && <path className="pull" d={wire(at(pull.from), pull.to == null ? pull : at(pull.to))} />}
      </svg>
      {deep.map((d, i) => { const p = at(i); return <button key={i} type="button" className="operator" data-op={i} data-off={d == null ? "" : undefined} data-to={pull?.to === i ? "" : undefined} aria-pressed={i === chosen} aria-label={`Operador ${LETTERS[i]}${d == null ? ", sin salida" : ""}`} onClick={() => onChoose(i)} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, "--own": tones[i] } as CSSProperties}>{LETTERS[i]}</button>; })}
      <span className="heard" data-to={pull?.to === n ? "" : undefined}>Se oye</span>
    </div>
  );
}

// ---- a table of cycles
export type TableProps = Gesture<number> & { label: string; frames: readonly (readonly number[])[]; /** Between the first, 0, and the last. */ value: number; /** Where something else has taken it. */ live?: Source<number | null>; height?: number };
export function Table({ label, frames, value, live, height = 260, ...gesture }: TableProps) {
  const n = frames.length, last = Math.max(1, n - 1);
  const moving = usePaint<number | null, SVGPathElement>(live, (e, v) => { e.style.visibility = v == null ? "hidden" : ""; if (v == null) return; const b = e.ownerSVGElement!.getBoundingClientRect(); e.setAttribute("d", line(between(frames, v), shelf(v, n, b.width, b.height))); });
  return (
    <Field<number>
      className="table-of" label={label} value={value} height={height} {...gesture} pack={(v) => [v / last]} unpack={(s) => clamp(s[0]) * last}
      points={(v) => [{ id: "p", x: 0.035 + (v / last) * 0.14, y: 1 - shelf(v, n, 100, 100).y / 100, label: "Posición", text: said(v + 1), way: "y" }]}
      move={(_, __, ___, y) => shelfAt(y, n)} step={(v, _, dx, dy, fine) => clamp(v + (dx + dy) * (fine ? 0.05 : 0.25), 0, last)} reset={() => 0}
      draw={(v, w, h) => <>
        {Array.from({ length: 22 }, (_, i) => ((21 - i) / 21) * last).map((f) => <path key={f} className="frame" d={line(between(frames, f), shelf(f, n, w, h))} />)}
        <path className="curve under" d={line(between(frames, v), shelf(v, n, w, h))} /><path className="curve hand" d={line(between(frames, v), shelf(v, n, w, h))} /><path ref={moving} className="off line" style={{ visibility: "hidden" }} />
      </>}
    />
  );
}

/** One cycle, drawn by hand. */
export function Cycle({ label, value, height = 260, tone, ...gesture }: Gesture<number[]> & { label: string; value: readonly number[]; height?: number; tone?: string }) {
  const node = useRef<HTMLDivElement>(null), act = useGesture(gesture), n = value.length, shown = useGlide(value.map((v) => (v + 1) / 2)), [now, setNow] = useState<number[] | null>(null), seen = now ?? shown.map((s) => s * 2 - 1);
  const down = useDrag<HTMLDivElement>((e) => {
    const box = node.current!.getBoundingClientRect(), was = [...value], next = [...value];
    let last: [number, number] | null = null;
    const go = (e: { clientX: number; clientY: number }) => {
      const i = clamp(Math.round(((e.clientX - box.left) / box.width) * (n - 1)), 0, n - 1), v = clamp(1 - ((e.clientY - box.top) / box.height) * 2, -1, 1), [a, y] = last ?? [i, v], d = Math.abs(i - a);
      for (let k = 0; k <= d; k++) next[a + Math.sign(i - a) * k] = y + (v - y) * (d ? k / d : 1);
      last = [i, v];
      setNow([...next]);
      act.change([...next]);
    };
    go(e);
    return { move: go, end(back) { back ? act.back(was) : act.commit([...next]); setNow(null); } };
  });
  return (
    <div ref={node} className="field cycle" role="img" aria-label={label} style={{ height, ...(tone && { "--own": tone }) } as CSSProperties} onPointerDown={down}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height={height} aria-hidden="true">
        {[25, 50, 75].map((x) => <line key={x} className="rule" x1={x} x2={x} y1={0} y2={100} />)}<line className="rule zero" x1={0} x2={100} y1={50} y2={50} />
        <path className="part" d={line(seen, { x: 0, y: 50, width: 100, tall: 50 }) + "L100 50L0 50z"} /><path className="curve hand" d={line(seen, { x: 0, y: 50, width: 100, tall: 50 })} />
      </svg>
    </div>
  );
}
/** A cycle, small. */
export const Thumb = ({ cycle }: { cycle: readonly number[] }) => <svg className="glance" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d={line(cycle, { x: 2, y: 20, width: 96, tall: 17 })} /></svg>;

// ---- a cloud of grains
export type Cloud = { at: number; spread: number };
/** Each grain as it is heard: where in the recording, its side, how hard, how long. */
export type GrainSource = { subscribe: (hear: (g: { at: number; pan: number; force: number; long: number }) => void) => () => void };
export type GrainsProps = Gesture<Cloud> & { label: string; data: Float32Array; value: Cloud; grains?: GrainSource; height?: number };
export function Grains({ label, data, value, grains, height = 260, ...gesture }: GrainsProps) {
  const sky = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const free: HTMLElement[] = [], box = sky.current!, still = matchMedia("(prefers-reduced-motion: reduce)");
    const off = grains?.subscribe((g) => {
      const n = free.pop() ?? (box.childElementCount < 60 ? box.appendChild(document.createElement("i")) : null);
      if (!n) return;
      n.style.left = `${g.at * 100}%`; n.style.top = `${50 + g.pan * 38}%`; n.style.setProperty("--size", `${(5 + g.force * 9).toFixed(0)}px`);
      n.animate(still.matches ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.2 }], { duration: Math.max(90, g.long * 1000), easing: "linear" }).finished.then(() => free.push(n), () => {});
    });
    return () => { off?.(); box.replaceChildren(); };
  }, [grains]);
  const shape = useRef({ key: "", d: "" });
  return (
    <Field<Cloud>
      className="grains" label={label} value={value} height={height} {...gesture} pack={(v) => [v.at, v.spread]} unpack={(s) => ({ at: s[0], spread: s[1] })}
      points={(v) => [{ id: "at", x: v.at, y: 0.5, label: "Lectura", text: `${Math.round(v.at * 100)} %`, way: "x" }, { id: "spread", x: v.at + v.spread < 0.98 ? v.at + v.spread : v.at - v.spread, y: 0.1, label: "Dispersión", text: `${Math.round(v.spread * 100)} %`, way: "x" }]}
      move={(was, id, x) => (id === "at" ? { ...was, at: x } : { ...was, spread: clamp(Math.abs(x - was.at), 0, 0.5) })} step={(v, id, dx, dy, fine) => { const k = (dx + dy) * (fine ? 0.002 : 0.02); return id === "at" ? { ...v, at: clamp(v.at + k) } : { ...v, spread: clamp(v.spread + k, 0, 0.5) }; }} reset={(v, id) => (id === "at" ? { ...v, at: 0.25 } : { ...v, spread: 0.05 })}
      draw={(v, w, h) => {
        const key = w + ":" + h, a = clamp(v.at - v.spread), b = clamp(v.at + v.spread);
        if (shape.current.key !== key) shape.current = { key, d: path(outline(data, 0, data.length, Math.round(w)), h / 2) };
        return <><path className="all" d={shape.current.d} /><path className="heard" d={shape.current.d} style={{ clipPath: `inset(0 ${(1 - b) * 100}% 0 ${a * 100}%)`, clipBox: "view-box" } as CSSProperties} /><line className="cross" x1={a * w} x2={a * w} y1={0} y2={h} /><line className="cross" x1={b * w} x2={b * w} y1={0} y2={h} /><line className="read-at" x1={v.at * w} x2={v.at * w} y1={0} y2={h} /></>;
      }}
    ><div ref={sky} className="sky" aria-hidden="true" /></Field>
  );
}
