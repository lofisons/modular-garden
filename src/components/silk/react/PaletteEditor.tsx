// Three colours make a palette: the paper, the ink and the accent. Each is
// looked for by how light and how strong it is, in cells: where there are
// none, no screen can show it. And it says at once whether it can be read.
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { click } from "../core/clock.ts";
import { mended, PALETTES, reads, tinted, type Palette, type Tint } from "../core/palettes.ts";
import { hexed, hexOf, lch, within, type Lch } from "../core/tint.ts";
import { say } from "../core/words.ts";
import { Glyph } from "./Glyph.tsx";
import { Key } from "./Key.tsx";
import { useDrag, usePlace } from "./motion.ts";
import { clamp, useGesture, type Gesture } from "./value.ts";
export { mended, reads, tinted, type Tint };

const COLS = 20, ROWS = 12, MOST = 0.3, HUES = 36;
/** One colour, by its light and its strength in cells, its hue in a strip, or typed. */
export function ColourField({ label, value, ...gesture }: Gesture<string> & { label: string; value: string }) {
  const g = useGesture(gesture), plane = useRef<HTMLDivElement>(null), dot = useRef<HTMLElement>(null), pin = useRef<HTMLElement>(null), [held, setHeld] = useState(false);
  // a grey has no hue of its own: it keeps the one it was looked for with
  const kept = useRef<Lch>(lch(value));
  if (hexed(kept.current) !== value) { const c = lch(value); kept.current = c[1] < 0.004 ? [c[0], 0, kept.current[2]] : c; }
  const [L, C, H] = kept.current, [typing, type] = useState<string | null>(null);
  const cells = useMemo(() => Array.from({ length: ROWS * COLS }, (_, i) => { const l = 1 - (Math.floor(i / COLS) + 0.5) / ROWS, c = (((i % COLS) + 0.5) / COLS) * MOST; return c - MOST / COLS / 2 <= within(l, H) ? hexed([l, c, H]) : null; }), [Math.round(H)]);
  const strip = useMemo(() => Array.from({ length: HUES }, (_, i) => { const h = ((i + 0.5) * 360) / HUES; return hexed([0.74, 0.15, h]); }), []);
  usePlace(C / MOST, (x) => dot.current?.style.setProperty("left", `${clamp(x) * 100}%`), { held }); usePlace(1 - L, (y) => dot.current?.style.setProperty("top", `${clamp(y) * 100}%`), { held }); usePlace(H / 360, (x) => pin.current?.style.setProperty("left", `${clamp(x) * 100}%`), { held });
  const to = (c: Lch) => { const l = clamp(c[0]), h = c[2]; kept.current = [l, clamp(c[1], 0, Math.min(MOST, within(l, h))), h]; return hexed(kept.current); };
  const drag = (make: (e: { clientX: number; clientY: number }, r: DOMRect, from: Lch) => Lch) => (e: { currentTarget: Element; clientX: number; clientY: number }) => {
    const r = e.currentTarget.getBoundingClientRect(), from = kept.current, was = value;
    let last = was;
    const put = (e: { clientX: number; clientY: number }) => { const v = to(make(e, r, from)); if (v !== last) g.change((last = v)); };
    (e.currentTarget.querySelector("[role=slider]") as HTMLElement).focus({ preventScroll: true });
    setHeld(true); click(0.4); put(e);
    return { move: put, end(back: boolean) { setHeld(false); if (back) kept.current = from; if (last !== was) back ? g.back(was) : g.commit(last); } };
  };
  const onPlane = useDrag<HTMLDivElement>(drag((e, r, from) => [1 - (e.clientY - r.top) / r.height, ((e.clientX - r.left) / r.width) * MOST, from[2]]));
  const onStrip = useDrag<HTMLDivElement>(drag((e, r, from) => [from[0], from[1], clamp((e.clientX - r.left) / r.width, 0, 0.9999) * 360]));
  const key = (move: (x: number, y: number) => Lch) => (e: KeyboardEvent) => { const k = e.shiftKey ? 5 : 1, by = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, k], ArrowDown: [0, -k] }[e.key]; if (!by) return; e.preventDefault(); const v = to(move(by[0], by[1])); if (v !== value) g.set(v); };
  const write = () => { const v = typing == null ? null : hexOf(typing); type(null); if (v && v !== value) g.set(v); };
  return (
    <div className="colour" role="group" aria-label={label}>
      <div ref={plane} className="colour-plane" onPointerDown={onPlane}>
        <svg viewBox={`0 0 ${COLS} ${ROWS}`} preserveAspectRatio="none" aria-hidden="true">{cells.map((c, i) => c && <rect key={i} x={i % COLS + 0.04} y={Math.floor(i / COLS) + 0.04} width={0.92} height={0.92} fill={c} />)}</svg>
        <i ref={dot} role="slider" tabIndex={0} aria-label={`${label}: ${say("luz y fuerza", "light and strength")}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(L * 100)} aria-valuetext={`${say("Luz", "Light")} ${Math.round(L * 100)}, ${say("fuerza", "strength")} ${Math.round((C / MOST) * 100)}`} onKeyDown={key((x, y) => [L + y / 100, C + (x * MOST) / 100, H])} style={{ "--is": value } as CSSProperties} />
      </div>
      <div className="colour-strip" onPointerDown={onStrip}>{strip.map((c) => <span key={c} style={{ background: c }} />)}<i ref={pin} role="slider" tabIndex={0} aria-label={`${label}: ${say("tono", "hue")}`} aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(H)} aria-valuetext={`${Math.round(H)} ${say("grados", "degrees")}`} onKeyDown={key((x, y) => [L, C, (H + (x + y) * 2 + 360) % 360])} /></div>
      <label className="colour-hex"><i style={{ background: value }} /><input aria-label={`${label}, ${say("escrito", "written")}`} spellCheck={false} maxLength={7} value={typing ?? value} onFocus={(e) => e.target.select()} onChange={(e) => type(e.target.value)} onBlur={write} onKeyDown={(e) => { if (e.key === "Enter") write(); else if (e.key === "Escape" && typing != null) { e.stopPropagation(); type(null); } }} /></label>
    </div>
  );
}

const PARTS = ["paper", "ink", "tone"] as const, nameOf = (k: keyof Tint) => ({ paper: say("Fondo", "Ground"), ink: say("Tinta", "Ink"), tone: say("Acento", "Accent") })[k];
/** The three of a palette, and whether they can be read. */
export function PaletteEditor({ label, value, className, ...gesture }: Gesture<Tint> & { label: string; value: Tint; className?: string }) {
  const g = useGesture(gesture), [part, setPart] = useState<keyof Tint>("tone"), r = reads(value), latest = useRef(value), root = useRef<HTMLDivElement>(null);
  latest.current = value;
  const ok = r.words && r.marks, said = !r.words ? say("La tinta no se lee sobre el fondo", "The ink cannot be read on the ground") : !r.marks ? say("El acento no se distingue del fondo", "The accent is lost on the ground") : say("Se lee bien", "It reads well"), name = nameOf(part);
  const pick = (k: keyof Tint) => { click(0.5); setPart(k); };
  return (
    <div ref={root} className={className ? `tint ${className}` : "tint"} role="group" aria-label={label}>
      <div className="tint-parts" role="radiogroup" aria-label={say("Cuál de los tres", "Which of the three")} onKeyDown={(e) => { const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return; e.preventDefault(); const i = (PARTS.indexOf(part) + by + 3) % 3; pick(PARTS[i]); root.current!.querySelectorAll<HTMLElement>(".tint-parts button")[i].focus(); }}>
        {PARTS.map((k) => <button key={k} type="button" role="radio" aria-checked={part === k} tabIndex={part === k ? 0 : -1} onClick={() => pick(k)}><i style={{ background: value[k] }} /><span>{nameOf(k)}</span></button>)}
      </div>
      <ColourField key={part} label={name} value={value[part]} onGestureStart={gesture.onGestureStart} onGestureCancel={gesture.onGestureCancel} onValueChange={(c) => gesture.onValueChange({ ...latest.current, [part]: c })} onValueCommitted={(c) => gesture.onValueCommitted?.({ ...latest.current, [part]: c })} />
      <div className="tint-reads" data-bad={ok ? undefined : ""}><Glyph name={ok ? "check" : "warn"} /><span role="status">{said}</span><b>{r.ink.toFixed(1)} : 1</b>{!ok && <Key size="compact" onClick={() => g.set(mended(value))}>{say("Arreglar", "Mend")}</Key>}</div>
    </div>
  );
}
/** Palettes to choose from, each in its own colours. */
export function PaletteCards({ label, palettes = PALETTES, value, onValueChange, className }: { label: string; palettes?: readonly Palette[]; value: string; onValueChange: (id: string) => void; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const b = root.current!, n = b.querySelector<HTMLElement>('[aria-checked="true"]'); if (n && (n.offsetTop < b.scrollTop || n.offsetTop + n.offsetHeight > b.scrollTop + b.clientHeight)) b.scrollTop = n.offsetTop - 8; }, [value]);
  const go = (e: KeyboardEvent) => { const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return; e.preventDefault(); const i = (Math.max(0, palettes.findIndex((p) => p.id === value)) + by + palettes.length) % palettes.length; click(0.4); onValueChange(palettes[i].id); root.current!.querySelectorAll<HTMLElement>("button")[i]?.focus(); };
  const some = palettes.some((p) => p.id === value);
  return (
    <div ref={root} className={className ? `cards-of ${className}` : "cards-of"} role="radiogroup" aria-label={label} onKeyDown={go}>
      {palettes.map((p, i) => <button key={p.id} type="button" role="radio" aria-checked={p.id === value} tabIndex={p.id === value || (!some && !i) ? 0 : -1} style={{ background: p.tokens.ground, color: p.tokens.ink } as CSSProperties} onClick={() => { click(0.6); onValueChange(p.id); }}><span>{p.name}</span><i>{[p.tokens.tone, ...p.channels.slice(0, 5)].map((c, k) => <em key={k} style={{ background: c }} />)}</i></button>)}
    </div>
  );
}
/** The accent worn over a palette: the seven, its own, and one of the hand's (its colour opens under them). */
export function Accents({ label, palette, value, onValueChange, own, className }: { label: string; palette: Palette; /** An accent's id, or a colour. */ value: string; onValueChange: (value: string) => void; /** Whether any colour can be given. */ own?: boolean; className?: string }) {
  const root = useRef<HTMLDivElement>(null), free = value.startsWith("#"), all = [...palette.accents.map((a) => ({ id: a.id, name: a.name, tone: a.tone })), ...(own ? [{ id: "#", name: say("Otro color", "Another colour"), tone: free ? value : "" }] : [])];
  const some = all.findIndex((a) => (free ? a.id === "#" : a.id === value)), at = Math.max(0, some);
  const pick = (id: string) => { click(0.5); onValueChange(id === "#" ? all[at].tone : id); };
  const go = (e: KeyboardEvent) => { const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return; e.preventDefault(); const i = (at + by + all.length) % all.length; pick(all[i].id); root.current!.querySelectorAll<HTMLElement>("button")[i].focus(); };
  return (
    <div className={className ? `tones-of ${className}` : "tones-of"}>
      <div ref={root} role="radiogroup" aria-label={label} onKeyDown={go}>{all.map((a, i) => <button key={a.id} type="button" role="radio" aria-checked={i === at} aria-label={a.name} title={a.name} tabIndex={i === at ? 0 : -1} onClick={() => i !== at && pick(a.id)} style={{ "--is": a.tone || undefined } as CSSProperties}><i>{!a.tone && <Glyph name="plus" />}</i></button>)}</div>
      {free && own && <ColourField label={all[at].name} value={value} onValueChange={onValueChange} />}
    </div>
  );
}
