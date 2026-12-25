// A keyboard. Its keys turn on their far end: pressed, the front goes down and
// the ink rises in it as far as it was struck. Orange is the hand, mint is
// what the music plays. A finger slides from key to key, and several play.
import { memo, useEffect, useLayoutEffect, useRef, type CSSProperties, type PointerEvent } from "react";
import { keys } from "../../lofisounds/core/geometry";
import { isNamed, noteName, noteSpoken, PIANO_ROW, scaleMark, type Scale as Tonality } from "../../lofisounds/core/keys";
import { click } from "../core/clock.ts";
import type { HitSource } from "../core/held.ts";
import { useBody, useComputerKeys, useHeld, type BodyRef } from "./motion.ts";
import { clamp } from "./value.ts";

export type KeysProps = {
  label: string;
  /** The lowest key, a MIDI pitch: 60 is the middle C. */
  low?: number;
  octaves?: number;
  onNoteOn: (pitch: number, force: number) => void;
  onNoteOff: (pitch: number) => void;
  /** What the music plays, as it is heard. */
  hits?: HitSource<number>;
  /** Its notes carry a dot, its root a square. */
  scale?: Tonality | null;
  /** "awsedftgyhujkolp" plays from the lowest key. */
  computerKeys?: boolean;
  /** What each key says instead, when the app listens for others. */
  letters?: (pitch: number) => string | undefined;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
};

const PLAIN = 0.84;
type One = { n: HTMLButtonElement; body: BodyRef; music: boolean };

export function Keys({ label, low = 60, octaves = 2, onNoteOn, onNoteOff, hits, scale, computerKeys = false, letters, disabled = false, className, style }: KeysProps) {
  const { whites, blacks } = keys(low, low + octaves * 12), high = whites[whites.length - 1];
  const root = useRef<HTMLDivElement>(null), all = useRef(new Map<number, One>());
  const show = (pitch: number) => {
    const k = all.current.get(pitch);
    if (!k) return;
    const hand = held.has(pitch), on = hand || k.music;
    on ? (k.n.dataset.by = hand ? "hand" : "music") : delete k.n.dataset.by;
    hand ? (k.n.dataset.held = "") : delete k.n.dataset.held;
    on ? k.body.press() : k.body.release();
  };
  const held = useHeld<number>(
    (pitch, force) => {
      all.current.get(pitch)?.n.style.setProperty("--force", force.toFixed(2));
      show(pitch);
      click(force * 0.6);
      onNoteOn(pitch, force);
    },
    (pitch) => { show(pitch); onNoteOff(pitch); },
  );
  const draw = useRef(show);
  draw.current = show;
  useEffect(() => { if (disabled) held.clear(); }, [disabled, held]);
  useEffect(() => {
    const off = hits?.subscribe((pitch, force) => {
      const k = all.current.get(pitch);
      if (!k) return;
      k.music = force > 0;
      if (force && !held.has(pitch)) k.n.style.setProperty("--force", force.toFixed(2));
      draw.current(pitch);
    });
    return () => { off?.(); for (const [p, k] of all.current) if (k.music) { k.music = false; draw.current(p); } };
  }, [hits, held]);
  const letter = (pitch: number) => letters?.(pitch) ?? (computerKeys ? PIANO_ROW[pitch - low] : undefined);
  useComputerKeys(computerKeys && !disabled, (k) => { const i = PIANO_ROW.indexOf(k); if (i >= 0 && low + i <= high) held.take("key:" + k, low + i, PLAIN); }, (k) => held.drop("key:" + k));

  const under = (x: number, y: number) => {
    const n = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-pitch]");
    return n && root.current!.contains(n) ? n : null;
  };
  const strike = (e: PointerEvent, n: HTMLElement | null) => {
    if (!n) return;
    const r = n.getBoundingClientRect();
    held.take("pointer:" + e.pointerId, Number(n.dataset.pitch), e.pointerType === "pen" && e.pressure ? e.pressure : clamp(0.25 + 0.8 * ((e.clientY - r.top) / r.height), 0.1));
  };
  const lift = (e: PointerEvent) => held.drop("pointer:" + e.pointerId);
  const walk = (from: number, key: string) => {
    const to = { ArrowRight: from + 1, ArrowUp: from + 1, ArrowLeft: from - 1, ArrowDown: from - 1, Home: low, End: high }[key];
    const n = to == null ? null : all.current.get(clamp(to, low, high))?.n;
    if (!n) return false;
    for (const k of all.current.values()) k.n.tabIndex = -1;
    n.tabIndex = 0;
    n.focus();
    return true;
  };
  const one = (pitch: number, black: boolean, at?: CSSProperties) => (
    <PianoKey key={pitch} pitch={pitch} black={black} left={at?.left as string} width={at?.width as string} mark={scaleMark(pitch, scale)} word={black || !isNamed(pitch, scale) ? undefined : noteName(pitch).toUpperCase()} letter={letter(pitch)} first={pitch === low} disabled={disabled} all={all.current} />
  );
  const wide = 0.6 / whites.length;
  return (
    <div
      ref={root} className={className ? `keys ${className}` : "keys"} role="group" aria-label={label} style={style}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button || disabled) return;
        const n = (e.target as Element).closest<HTMLElement>("[data-pitch]");
        if (!n) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        strike(e, n);
      }}
      onPointerMove={(e) => { if (held.at("pointer:" + e.pointerId) != null) { const n = under(e.clientX, e.clientY); if (n && Number(n.dataset.pitch) !== held.at("pointer:" + e.pointerId)) strike(e, n); } }}
      onPointerUp={lift} onPointerCancel={lift} onLostPointerCapture={lift}
      onKeyDown={(e) => {
        const pitch = Number((e.target as HTMLElement).dataset.pitch);
        if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) held.take("focus", pitch, PLAIN); }
        else if (walk(pitch, e.key)) e.preventDefault();
      }}
      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); held.drop("focus"); } }}
      onBlur={() => held.drop("focus")}
      onClick={(e) => { const p = Number((e.target as HTMLElement).dataset.pitch); if (e.detail || !p || held.has(p)) return; held.take("click", p, PLAIN); setTimeout(() => held.drop("click"), 160); }}
    >
      {whites.map((p) => one(p, false))}
      {blacks.map((b) => one(b.pitch, true, { left: `${(b.at / whites.length - wide / 2) * 100}%`, width: `${wide * 100}%` }))}
    </div>
  );
}

const PianoKey = memo(function PianoKey({ pitch, black, left, width, mark, word, letter, first, disabled, all }: { pitch: number; black: boolean; left?: string; width?: string; mark: 0 | 1 | 2; word?: string; letter?: string; first: boolean; disabled: boolean; all: Map<number, One> }) {
  const node = useRef<HTMLButtonElement>(null);
  const body = useBody(black ? 9 : 7, black ? 2 : 1, (z) => node.current?.style.setProperty("--z", z.toFixed(3)));
  useLayoutEffect(() => {
    all.set(pitch, { n: node.current!, body, music: false });
    return () => void all.delete(pitch);
  }, [pitch, body, all]);
  return (
    <button ref={node} type="button" className={black ? "key black" : "key"} data-pitch={pitch} aria-label={noteSpoken(pitch)} tabIndex={first ? 0 : -1} disabled={disabled} style={left ? { left, width } : undefined}>
      <span className="top"><span className="ink" />{mark > 0 && <i className={mark === 2 ? "dot root" : "dot"} />}{letter && <kbd aria-hidden="true">{letter}</kbd>}{word && <b aria-hidden="true">{word}</b>}</span>
    </button>
  );
});
