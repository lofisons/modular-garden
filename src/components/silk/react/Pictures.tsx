// Chosen by how it looks: each one is a small picture of itself, a print that
// stands on its edge and goes down when it is the one that is there.
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { click } from "../core/clock.ts";
import { useBody, usePress } from "./motion.ts";

export type PictureOption<T extends string> = { value: T; label: string; note?: string; /** What is seen: a canvas, an image, a drawing. */ picture: ReactNode };
export function Pictures<T extends string>({ label, options, value, onValueChange, ratio = 16 / 9, className }: { label: string; options: readonly PictureOption<T>[]; value: T | null; onValueChange: (value: T) => void; /** Its picture's, width by height. */ ratio?: number; className?: string }) {
  const root = useRef<HTMLDivElement>(null), at = options.findIndex((o) => o.value === value);
  const go = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault(); e.stopPropagation();
    const i = (Math.max(0, at) + by + options.length) % options.length;
    click(0.5); onValueChange(options[i].value); root.current!.querySelectorAll<HTMLElement>("button")[i].focus();
  };
  return <div ref={root} role="radiogroup" aria-label={label} className={className ? `prints ${className}` : "prints"} style={{ "--ratio": ratio } as object} onKeyDown={go}>{options.map((o, i) => <Print key={o.value} {...o} on={i === at} first={i === Math.max(0, at)} onPick={() => { click(0.7); onValueChange(o.value); }} />)}</div>;
}
function Print({ label, note, picture, on, first, onPick }: { label: string; note?: string; picture: ReactNode; on: boolean; first: boolean; onPick: () => void }) {
  const node = useRef<HTMLSpanElement>(null), body = useBody(on ? 0 : 4, 0, (z) => node.current?.style.setProperty("--z", z.toFixed(3)));
  return <button type="button" role="radio" aria-checked={on} aria-label={note ? `${label}, ${note}` : label} tabIndex={first ? 0 : -1} className="print-of" onClick={onPick} {...usePress(body, !on)}><span ref={node}><i aria-hidden="true">{picture}</i><b>{label}</b>{note && <small>{note}</small>}</span></button>;
}
