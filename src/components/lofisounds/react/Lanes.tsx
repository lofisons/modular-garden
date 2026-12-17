// lofisounds' lanes: a phrase lane and an automation lane (2.1).
//
// The phrase lane is a step sequencer's line of notes, as a bass machine
// has it: sixteen keys like a step lane's, each lit step showing its pitch
// as a line of ink at its height (a share of the range) with its note
// engraved; an accent is the step filled in its --tone, a slide a tie of
// --tone from the step before. A tap switches a step; a drag up or down on a
// lit one sets its note (a semitone a few pixels; one commit when let go;
// Escape goes back); under each step, its A and its slide keys. On a step's
// key: the arrows a semitone (with shift an octave), a and s the marks,
// Delete a rest.
//
// The automation lane is a setting drawn over a loop: a hairline ground with
// its beats, the line in --tone, a square handle a point (proposal 02's
// drawing). A press on the line's ground adds a point there, a press on a
// point takes it; a drag moves it (snapped to a step, one to a step), a
// double press removes it, Escape takes a drag back. The lane is one tab
// stop: Left and Right choose a point, Up and Down move its value (shift
// finer), shift with Left and Right its step, Insert adds one, Delete takes
// it away. The playhead is painted from a source, never re-rendered.
import { useLayoutEffect, useRef, useState } from "react";
import {
  autoAt,
  autoMove,
  autoNearest,
  autoPath,
  autoValue,
  phraseKey,
  phraseShare,
  phraseText,
  phraseTies,
  type AutoPoint,
  type PhraseStep,
} from "../core/lanes";
import type { PlayheadSource } from "../core/grid";

/* ----------------------------------------------------------- phrase lane */

export type PhraseLaneProps = {
  /** The line's name: "bass line". */
  label: string;
  steps: PhraseStep[];
  /** While a hand moves a step (a drag of its note): heard, not yet a step of undo. */
  onStepChange?: (i: number, step: PhraseStep) => void;
  /** A step set: a tap, a key, the end of a drag. One commit. */
  onStepCommit: (i: number, step: PhraseStep) => void;
  /** The step being played, or none. */
  playing?: number | null;
  beat?: number;
  /** The range of notes, in semitones from the root. */
  low?: number;
  high?: number;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  rootProps?: Record<string, string | undefined>;
};

const SEMITONE_PX = 6;
const SLOP = 4;

export function PhraseLane({
  label,
  steps,
  onStepChange,
  onStepCommit,
  playing = null,
  beat = 4,
  low = -12,
  high = 24,
  disabled = false,
  className,
  style,
  rootProps,
}: PhraseLaneProps) {
  const drag = useRef<{ i: number; id: number; y: number; from: PhraseStep; now: PhraseStep; moved: boolean } | null>(null);
  const n = steps.length;
  const ties = phraseTies(steps);
  const change = onStepChange ?? (() => {});
  const norm = (s: PhraseStep): PhraseStep => ({ on: s.on, note: s.note, accent: !!s.accent, slide: !!s.slide });

  const end = (commit: boolean) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (!commit) {
      if (d.moved) change(d.i, d.from);
      return;
    }
    if (d.moved) onStepCommit(d.i, d.now);
    else onStepCommit(d.i, { ...d.from, on: !d.from.on });
  };

  return (
    <div
      data-slot="phrase-lane"
      data-disabled={disabled || undefined}
      className={className}
      role="group"
      aria-label={`${label}, steps`}
      style={{ ...style, "--lofi-steps": n } as React.CSSProperties}
      onContextMenu={(e) => e.preventDefault()}
      {...rootProps}
    >
      <span data-slot="phrase-lane-label" aria-hidden="true">
        {label}
      </span>
      <div data-slot="phrase-lane-steps">
        <svg data-slot="phrase-ties" viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" aria-hidden="true">
          {ties.map(({ from, to }) => {
            const x0 = from + 0.5;
            const x1 = to > from ? to + 0.5 : n;
            const y0 = 100 - phraseShare(steps[from].note, low, high) * 100;
            const y1 = 100 - phraseShare(steps[to].note, low, high) * 100;
            // round the end: the tie leaves the last step and arrives at the first
            return to > from ? (
              <path key={`${from}-${to}`} d={`M${x0} ${y0} L${x1} ${y1}`} vectorEffect="non-scaling-stroke" />
            ) : (
              <g key={`${from}-${to}`}>
                <path d={`M${x0} ${y0} L${x1} ${(y0 + y1) / 2}`} vectorEffect="non-scaling-stroke" />
                <path d={`M0 ${(y0 + y1) / 2} L${to + 0.5} ${y1}`} vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        </svg>
        {steps.map((s, i) => {
          const share = phraseShare(s.note, low, high);
          const said = s.on ? `note ${phraseText(s.note)}${s.accent ? ", accent" : ""}${s.slide ? ", slide" : ""}` : "rest";
          return (
            <button
              key={i}
              type="button"
              data-slot="phrase-step"
              data-on={s.on || undefined}
              data-accent={(s.on && s.accent) || undefined}
              data-slide={(s.on && s.slide) || undefined}
              data-beat={i % beat === 0 || undefined}
              data-playing={playing === i || undefined}
              aria-label={`${label}, step ${i + 1}, ${said}`}
              aria-pressed={s.on}
              disabled={disabled}
              style={{ "--pitch": share } as React.CSSProperties}
              onPointerDown={(e) => {
                if (e.pointerType === "mouse" && e.button !== 0) return;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  /* a pointer that is already gone */
                }
                drag.current = { i, id: e.pointerId, y: e.clientY, from: norm(s), now: norm(s), moved: false };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d || d.id !== e.pointerId || !d.from.on) return;
                const dy = d.y - e.clientY;
                if (!d.moved && Math.abs(dy) < SLOP) return;
                d.moved = true;
                const note = Math.min(high, Math.max(low, d.from.note + Math.round(dy / SEMITONE_PX)));
                if (note === d.now.note) return;
                d.now = { ...d.from, note };
                change(i, d.now);
              }}
              onPointerUp={(e) => drag.current?.id === e.pointerId && end(true)}
              onPointerCancel={() => end(false)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && drag.current) {
                  e.preventDefault();
                  end(false);
                  return;
                }
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (!e.repeat) onStepCommit(i, { ...norm(s), on: !s.on });
                  return;
                }
                const next = phraseKey(s, e.key, e.shiftKey, low, high);
                if (next) {
                  e.preventDefault();
                  onStepCommit(i, next);
                }
              }}
            >
              <span data-slot="phrase-step-pitch" aria-hidden="true" />
              <span data-slot="phrase-step-note" aria-hidden="true">
                {s.on ? phraseText(s.note) : ""}
              </span>
            </button>
          );
        })}
      </div>
      <span data-slot="phrase-lane-label" data-row="marks" aria-hidden="true">
        acc · sld
      </span>
      <div data-slot="phrase-lane-marks">
        {steps.map((s, i) => (
          <span key={i} data-slot="phrase-marks" data-beat={i % beat === 0 || undefined}>
            <button
              type="button"
              data-slot="phrase-mark"
              data-mark="accent"
              aria-label={`${label}, step ${i + 1}: accent`}
              aria-pressed={!!s.accent}
              disabled={disabled}
              onClick={() => onStepCommit(i, { ...norm(s), accent: !s.accent })}
            >
              A
            </button>
            <button
              type="button"
              data-slot="phrase-mark"
              data-mark="slide"
              aria-label={`${label}, step ${i + 1}: slide into it`}
              aria-pressed={!!s.slide}
              disabled={disabled}
              onClick={() => onStepCommit(i, { ...norm(s), slide: !s.slide })}
            >
              <svg viewBox="0 0 12 8" aria-hidden="true">
                <path d="M1 7 C 4 1, 8 1, 11 7" />
              </svg>
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------- automation lane */

export type AutomationLaneProps = {
  /** The setting's name: "synth · cutoff". */
  label: string;
  /** [step, share] in order, one to a step. */
  points: AutoPoint[];
  /** The loop's length in steps (sixteenths): 64 for four bars. */
  length: number;
  /** While a hand moves a point: heard, not yet a step of undo. */
  onPointsChange?: (points: AutoPoint[]) => void;
  /** Points let go: one commit. */
  onPointsCommit: (points: AutoPoint[]) => void;
  /** A share as the setting reads it ("1.2 kHz"). */
  valueText?: (share: number) => string;
  /** Where the song is, in steps: a number drawn, or a source painted. */
  playhead?: number | PlayheadSource | null;
  /** Steps in a beat, beats in a bar: the ground's lines. */
  beat?: number;
  bar?: number;
  /** Recording into this lane: its name lit in --stop. */
  recording?: boolean;
  height?: number;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  rootProps?: Record<string, string | undefined>;
};

const pct = (share: number) => `${Math.round(share * 100)} %`;

export function AutomationLane({
  label,
  points,
  length,
  onPointsChange,
  onPointsCommit,
  valueText = pct,
  playhead = null,
  beat = 4,
  bar = 4,
  recording = false,
  height = 72,
  disabled = false,
  className,
  style,
  rootProps,
}: AutomationLaneProps) {
  const field = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [chosen, setChosen] = useState(-1);
  const drag = useRef<{ id: number; from: AutoPoint[]; index: number; now: AutoPoint[] } | null>(null);
  const lastTap = useRef<{ index: number; at: number }>({ index: -1, at: 0 });
  const change = onPointsChange ?? (() => {});
  const head = useLanePlayhead(playhead, width / Math.max(1, length));

  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const local = (e: React.PointerEvent) => {
    const r = field.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const at = chosen >= 0 && chosen < points.length ? chosen : -1;
  const lines = [];
  for (let s = 0; s <= length; s += beat) lines.push({ x: (s / length) * 100, bar: s % (beat * bar) === 0 });
  const now = at >= 0 ? points[at] : null;

  return (
    <div
      data-slot="automation-lane"
      data-recording={recording || undefined}
      data-disabled={disabled || undefined}
      className={className}
      style={{ ...style, "--lane-h": `${height}px` } as React.CSSProperties}
      {...rootProps}
    >
      <div data-slot="automation-lane-head">
        <span data-slot="automation-lane-label">{label}</span>
        <span data-slot="automation-lane-value" aria-hidden="true">
          {now ? `${Math.floor(now[0] / (beat * bar)) + 1}.${Math.floor((now[0] % (beat * bar)) / beat) + 1}.${(now[0] % beat) + 1} · ${valueText(now[1])}` : points.length ? `${points.length} points` : "press to draw"}
        </span>
      </div>
      <div
        ref={field}
        data-slot="automation-lane-field"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={`${label}, automation${at >= 0 ? `, point ${at + 1} of ${points.length}` : ""}`}
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={now ? now[1] : undefined}
        aria-valuetext={now ? `step ${now[0] + 1}, ${valueText(now[1])}` : `${points.length} points`}
        aria-disabled={disabled || undefined}
        onPointerDown={(e) => {
          if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
          const { x, y } = local(e);
          const w = field.current!.clientWidth;
          const h = field.current!.clientHeight;
          let index = autoNearest(points, length, w, h, x, y);
          let next = points;
          const tap = lastTap.current;
          if (index >= 0 && tap.index === index && e.timeStamp - tap.at < 320) {
            // a double press takes a point away
            next = points.filter((_, i) => i !== index);
            lastTap.current = { index: -1, at: 0 };
            setChosen(-1);
            onPointsCommit(next);
            return;
          }
          if (index < 0) {
            const moved = autoMove(points, -1, autoAt(x, y, length, w, h));
            next = moved.points;
            index = moved.index;
            change(next);
          }
          lastTap.current = { index, at: e.timeStamp };
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* a pointer that is already gone */
          }
          drag.current = { id: e.pointerId, from: points, index, now: next };
          setChosen(index);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const { x, y } = local(e);
          const moved = autoMove(d.now, d.index, autoAt(x, y, length, field.current!.clientWidth, field.current!.clientHeight));
          d.now = moved.points;
          d.index = moved.index;
          setChosen(moved.index);
          change(moved.points);
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          drag.current = null;
          if (d.now !== d.from) onPointsCommit(d.now);
        }}
        onPointerCancel={() => {
          const d = drag.current;
          drag.current = null;
          if (d) change(d.from);
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Escape" && drag.current) {
            e.preventDefault();
            change(drag.current.from);
            drag.current = null;
            return;
          }
          const pick = at >= 0 ? at : 0;
          if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.shiftKey) {
            e.preventDefault();
            if (points.length) setChosen(at < 0 ? 0 : Math.max(0, Math.min(points.length - 1, at + (e.key === "ArrowRight" ? 1 : -1))));
          } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && points.length) {
            e.preventDefault();
            const [x, y] = points[pick];
            const moved = autoMove(points, pick, [Math.max(0, Math.min(length - 1, x + (e.key === "ArrowRight" ? 1 : -1))), y]);
            setChosen(moved.index);
            onPointsCommit(moved.points);
          } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && points.length) {
            e.preventDefault();
            const [x, y] = points[pick];
            const by = (e.shiftKey ? 0.01 : 0.05) * (e.key === "ArrowUp" ? 1 : -1);
            const moved = autoMove(points, pick, [x, Math.round(Math.max(0, Math.min(1, y + by)) * 1e4) / 1e4]);
            setChosen(moved.index);
            onPointsCommit(moved.points);
          } else if (e.key === "Insert" || e.key === "+") {
            e.preventDefault();
            const x = at >= 0 ? Math.min(length - 1, points[at][0] + beat) : 0;
            const v = autoValue(points, length, x);
            const moved = autoMove(points, -1, [x, Number.isNaN(v) ? 0.5 : v]);
            setChosen(moved.index);
            onPointsCommit(moved.points);
          } else if ((e.key === "Delete" || e.key === "Backspace") && at >= 0) {
            e.preventDefault();
            setChosen(Math.min(at, points.length - 2));
            onPointsCommit(points.filter((_, i) => i !== at));
          }
        }}
      >
        <svg data-slot="automation-lane-ground" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {lines.map((l) => (
            <line key={l.x} x1={l.x} x2={l.x} y1={0} y2={100} data-bar={l.bar || undefined} vectorEffect="non-scaling-stroke" />
          ))}
          <line x1={0} x2={100} y1={50} y2={50} data-mid="" vectorEffect="non-scaling-stroke" />
        </svg>
        {width > 0 && (
          <svg data-slot="automation-lane-line" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            <path d={autoPath(points, length, width, height)} />
          </svg>
        )}
        {points.map(([x, y], i) => (
          <span
            key={`${x}`}
            data-slot="automation-point"
            data-chosen={i === at || undefined}
            aria-hidden="true"
            style={{ left: `${(x / length) * 100}%`, top: `${(1 - y) * 100}%` }}
          />
        ))}
        {head.shown && <span data-slot="playhead" ref={head.ref} aria-hidden="true" style={head.style} />}
      </div>
    </div>
  );
}

/** The playhead in steps: a number drawn by React, a source painted with one transform (the `Level` pattern). */
function useLanePlayhead(playhead: number | PlayheadSource | null | undefined, unit: number) {
  const ref = useRef<HTMLSpanElement>(null);
  const source = playhead != null && typeof playhead === "object" ? playhead : null;
  const unitRef = useRef(unit);
  unitRef.current = unit;
  const paint = useRef(() => {});
  useLayoutEffect(() => {
    if (!source) return;
    let last: string | null = null;
    paint.current = () => {
      const el = ref.current;
      if (!el) return;
      const at = source.getSnapshot();
      const t = at == null || !Number.isFinite(at) ? "" : `translateX(${Math.round(at * unitRef.current * 2) / 2}px)`;
      if (t === last) return;
      last = t;
      el.style.transform = t;
      el.style.visibility = t ? "" : "hidden";
    };
    paint.current();
    const off = source.subscribe(() => paint.current());
    return () => {
      off();
      paint.current = () => {};
    };
  }, [source]);
  useLayoutEffect(() => paint.current(), [unit]);
  if (source) return { ref, shown: true, style: undefined };
  const n = typeof playhead === "number" && Number.isFinite(playhead) ? playhead : null;
  return { ref, shown: n !== null, style: { transform: `translateX(${(n ?? 0) * unit}px)` } as React.CSSProperties };
}
