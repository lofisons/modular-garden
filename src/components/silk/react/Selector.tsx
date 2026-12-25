// A rotary selector: Kinu's three heads. It leans to the hand, then clicks over.
import { useLayoutEffect, useMemo, useRef, type CSSProperties, type PointerEvent } from "react";
import { FEEL } from "../core/body.ts";
import { head as drawing, lean, place, type Head } from "../core/caps.ts";
import { click } from "../core/clock.ts";
import { Knob as K } from "../../lofisounds/primitives/knob/react";
import type { KnobPublicState, KnobTouch } from "../../lofisounds/primitives/knob/core";
import { Stroke } from "./Knob.tsx";
import { useBody, usePlace } from "./motion.ts";
import { useGesture, type Gesture } from "./value.ts";

export type SelectorProps<T extends string> = Gesture<T> & {
  label: string;
  /** From three to seven, in order. Each is written beside its mark, so keep them short. */
  options: readonly T[];
  value: T;
  /** What Backspace goes back to. */
  defaultValue?: T;
  /** `amp` a skirted one, `beak` one to read from afar, `studio` for many places. */
  head?: Head;
  size?: number;
  /** Degrees from the first place to the last. */
  sweep?: number;
  legend?: boolean;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
};

/** A hand moves one place in this many px. */
const PLACE = 26;

export function Selector<T extends string>({ label, options, value, defaultValue, head = "amp", size = 132, sweep = 240, legend = true, disabled = false, className, style, ...gesture }: SelectorProps<T>) {
  const act = useGesture(gesture), last = options.length - 1;
  const d = useMemo(() => drawing(size, head, options.length, sweep), [size, head, options.length, sweep]);
  const touch = useMemo<KnobTouch>(() => ({ fine: 0.43, sideways: 0.3, range: PLACE * last, over: 0.5 / last, reset: false, wheel: "focus" }), [last]);
  const index = options.indexOf(value);
  const change = (i: number) => {
    click(1);
    act.change(options[i]);
  };
  const tapped = useRef<{ k: number; x: number; y: number }>(null);
  return (
    <K.Root
      className={className ? `knob selector ${className}` : "knob selector"}
      data-head={head}
      data-off={disabled || undefined}
      style={{ "--size": `${size}px`, ...style } as CSSProperties}
      value={index} min={0} max={last} step={1} largeStep={1}
      defaultValue={defaultValue == null ? 0 : options.indexOf(defaultValue)}
      disabled={disabled} dragMode="vertical" touch={touch}
      onValueChange={change} onValueCommitted={(i: number) => act.commit(options[i])}
    >
      {(s: KnobPublicState) => (
        <>
          {legend && <span className="legend">{label}</span>}
          <K.Control
            className="dial"
            // a short sweep leaves its foot empty: what comes next may use it
            style={sweep <= 240 ? { marginBottom: -size * 0.16 } : undefined}
            onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
              const mark = (e.target as Element).closest("[data-k]");
              tapped.current = mark && !e.button ? { k: Number(mark.getAttribute("data-k")), x: e.clientX, y: e.clientY } : null;
            }}
            onPointerUp={(e: PointerEvent<HTMLDivElement>) => {
              const t = tapped.current;
              tapped.current = null;
              if (!t || disabled || t.k === index || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 4) return;
              change(t.k);
              act.commit(options[t.k]);
            }}
          >
            <Drawing d={d} options={options} sweep={sweep} index={s.value} travel={s.travel} held={s.dragging} />
            <K.Thumb className="seat" aria-label={label} getAriaValueText={(_: string, i: number) => options[Math.round(i)]} />
          </K.Control>
        </>
      )}
    </K.Root>
  );
}

function Drawing({ d, options, sweep, index, travel, held }: { d: ReturnType<typeof drawing>; options: readonly string[]; sweep: number; index: number; travel: number | null; held: boolean }) {
  const { S, c, r, rest } = d, count = options.length;
  const top = useRef<SVGGElement>(null), foot = useRef<SVGGElement>(null), cap = useRef<SVGGElement>(null);
  const needle = useRef<SVGGElement>(null), second = useRef<SVGGElement>(null);
  const turn = (g: SVGGElement | null, x: number, dy = 0) => g?.setAttribute("transform", `translate(0 ${dy}) rotate(${place(x, count, sweep).toFixed(2)} ${c} ${c})`);
  const body = useBody(rest, 1, (z) => top.current?.setAttribute("transform", `translate(0 ${(rest - z).toFixed(3)})`));
  useLayoutEffect(() => (held ? body.press() : body.release()), [held, body]);
  // held, it stands where the hand has it, less and less; let go, in its place
  const at = held && travel != null ? lean(travel * (count - 1), count).drawn : index;
  const cap3 = usePlace(at, (x) => { turn(cap.current, x); turn(needle.current, x); turn(foot.current, x, rest); }, { feel: FEEL.travel });
  const ink = usePlace(at, (x) => turn(second.current, x));
  useLayoutEffect(() => { cap3.paint(); ink.paint(); }, [d, sweep]);
  const outline = (cls: string) => (d.shape ? <path className={cls} d={d.shape} /> : <circle className={cls} cx={c} cy={c} r={r} />);
  return (
    <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} aria-hidden="true">
      {options.map((name, k) => {
        const { at: [x, y], line } = d.places[k];
        return (
          <g key={name} className="place" data-k={k} data-on={k === index ? "" : undefined}>
            <circle className="touch" cx={x} cy={y} r={15} />
            <Stroke at={line} />
            <text x={x} y={y + 4} textAnchor="middle">{name}</text>
          </g>
        );
      })}
      <g ref={foot}>{outline("foot")}</g>
      <g ref={top}>
        <g ref={cap}>
          {outline("cap")}
          {d.teeth.length > 0 && <g className="teeth">{d.teeth.map((l, i) => <Stroke key={i} at={l} />)}</g>}
          {d.hub > 0 && <circle className="hub" cx={c} cy={c} r={d.hub} />}
        </g>
        <g ref={second}><Stroke className="second" at={d.needle} /></g>
        <g ref={needle}><Stroke className="needle" at={d.needle} /></g>
      </g>
    </svg>
  );
}
