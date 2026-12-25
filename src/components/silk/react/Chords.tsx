// The types of a chord, from Orchidea, and the glass that says which one it is.
// A type takes the place of the one that was on; held together, they combine.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { keys } from "../../lofisounds/core/geometry";
import { Register } from "../core/body.ts";
import { sleep, wake } from "../core/clock.ts";
import { KINDS, pressed, type Kind } from "../core/harmony.ts";
import { say } from "../core/words.ts";
import { useBody, useComputerKeys, useHeld } from "./motion.ts";

const WORDS: Record<Kind, string> = { dim: "Dim", min: "Min", maj: "Maj", sus: "Sus", "6": "6", "7": "7", M7: "M7", "9": "9" };
const saidOf = (k: Kind) => ({ dim: say("Disminuido", "Diminished"), min: say("Menor", "Minor"), maj: say("Mayor", "Major"), sus: say("Suspendido", "Suspended"), "6": say("Sexta", "Sixth"), "7": say("Séptima", "Seventh"), M7: say("Séptima mayor", "Major seventh"), "9": say("Novena", "Ninth") })[k];
export type ChordTypesProps = {
  label: string;
  value: readonly Kind[];
  onValueChange?: (value: Kind[]) => void;
  /** The computer's 1 to 8 press them. */
  computerKeys?: boolean;
  /** What each says instead, when the app listens for others. */
  letters?: (kind: Kind) => string;
  /** Pressed and let go: the app decides what is on. */
  onHold?: (kind: Kind, down: boolean) => void;
  disabled?: boolean;
  className?: string;
};
export function ChordTypes({ label, value, onValueChange, computerKeys = false, letters, onHold, disabled = false, className }: ChordTypesProps) {
  const now = useRef(value), down = useRef<Kind[]>([]);
  now.current = value;
  const held = useHeld<Kind>(
    (k) => { if (onHold) return onHold(k, true); onValueChange?.((now.current = pressed(now.current, k, down.current)) as Kind[]); down.current = [...down.current, k]; },
    (k) => { onHold?.(k, false); down.current = down.current.filter((x) => x !== k); },
  );
  useComputerKeys(computerKeys && !disabled, (k) => { const i = "12345678".indexOf(k); if (i >= 0) held.take("key:" + k, KINDS[i], 0.8); }, (k) => held.drop("key:" + k));
  return (
    <div className={className ? `kinds-of ${className}` : "kinds-of"} role="group" aria-label={label} onContextMenu={(e) => e.preventDefault()}>
      {KINDS.map((k, i) => <Type key={k} kind={k} on={value.includes(k)} letter={letters ? letters(k) : computerKeys ? String(i + 1) : undefined} disabled={disabled} held={held} />)}
    </div>
  );
}
function Type({ kind, on, letter, disabled, held }: { kind: Kind; on: boolean; letter?: string; disabled: boolean; held: ReturnType<typeof useHeld<Kind>> }) {
  const node = useRef<HTMLButtonElement>(null), body = useBody(6, 0, (z) => node.current?.style.setProperty("--z", z.toFixed(3)));
  useLayoutEffect(() => body.stand(on ? 2 : 6), [on, body]);
  const take = (by: string) => { held.take(by, kind, 0.8); body.press(); node.current!.dataset.held = ""; }, drop = (by: string) => { held.drop(by); body.release(); delete node.current!.dataset.held; };
  const lift = (e: PointerEvent) => drop("pointer:" + e.pointerId);
  return (
    <button
      ref={node} type="button" className="block kind-of" aria-label={saidOf(kind)} aria-pressed={on} disabled={disabled}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); take("pointer:" + e.pointerId); }}
      onPointerUp={lift} onPointerCancel={lift} onLostPointerCapture={lift}
      onKeyDown={(e) => { if (e.key !== " " && e.key !== "Enter") return; e.preventDefault(); if (!e.repeat) take("focus:" + kind); }}
      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); drop("focus:" + kind); } }}
      onBlur={() => drop("focus:" + kind)}
      onClick={(e) => { if (e.detail || held.has(kind)) return; take("click"); setTimeout(() => drop("click"), 90); }}
    >
      <span className="face"><i className="lamp" /><kbd aria-hidden="true">{letter}</kbd><strong>{WORDS[kind]}</strong></span>
    </button>
  );
}

/** The notes of a chord on a small keyboard: the root is a square. */
export const PianoMap = memo(function PianoMap({ notes, root, low, octaves, label }: { notes: readonly number[]; root?: number; low?: number; octaves?: number; label?: string }) {
  const from = low ?? Math.floor(Math.min(60, ...notes) / 12) * 12, count = octaves ?? Math.max(2, Math.ceil((Math.max(...notes, from) + 1 - from) / 12)), { whites, blacks } = keys(from, from + count * 12 - 1), W = 14, H = 52, on = new Set(notes);
  const mark = (p: number, x: number, y: number) => on.has(p) && (root != null && (p - root) % 12 === 0 ? <rect className="pip-of" x={x - 3} y={y - 3} width={6} height={6} /> : <circle className="pip-of" cx={x} cy={y} r={3} />);
  return (
    <svg className="map-of" viewBox={`0 0 ${whites.length * W + 2} ${H + 2}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={!label || undefined}>
      {whites.map((p, i) => <g key={p} data-on={on.has(p) ? "" : undefined}><rect x={1 + i * W} y={1} width={W} height={H} />{mark(p, 1 + i * W + W / 2, H - 8)}</g>)}
      {blacks.map((b) => <g key={b.pitch} className="black" data-on={on.has(b.pitch) ? "" : undefined}><rect x={1 + b.at * W - 4.5} y={1} width={9} height={H * 0.6} />{mark(b.pitch, 1 + b.at * W, H * 0.6 - 6)}</g>)}
    </svg>
  );
});

export type ChordScreenProps = { /** "Cm7", or what it says while nothing sounds. */ name: string; notes?: readonly string[]; /** Its place in the scale. */ numeral?: string; /** The keyboard under it. */ children?: ReactNode; /** Said over it: the tone, the tempo. */ top?: ReactNode; idle?: boolean; className?: string; style?: CSSProperties };
/** A chord just struck is printed at once; its second ink comes after, and is under it when it rests. */
export function ChordScreen({ name, notes, numeral, children, top, idle = false, className, style }: ChordScreenProps) {
  const node = useRef<HTMLElement>(null), off = useMemo(() => new Register(0, { omega: 15, zeta: 0.55 }), []), first = useRef(true);
  const draw = () => node.current?.style.setProperty("--slip", (off.slip * 1).toFixed(4));
  useLayoutEffect(() => { if (first.current) { first.current = false; return; } if (!idle) { off.kick(3.4); wake(off, draw); } }, [name, idle, off]);
  useEffect(() => () => sleep(off), [off]);
  return (
    <div className={className ? `visor-of ${className}` : "visor-of"} data-idle={idle ? "" : undefined} style={style}>
      <div className="visor-top">{top}</div>
      <output className="visor-name" style={{ "--long": Math.max(4, name.length) } as CSSProperties}><b ref={node}>{name}</b>{numeral && <i>{numeral}</i>}</output>
      <div className="visor-notes">{notes?.map((n, i) => <span key={i}>{n}</span>)}</div>
      {children}
    </div>
  );
}
