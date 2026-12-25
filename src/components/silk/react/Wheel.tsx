// A wheel in its slot, seen from the front: the ridges go round. One that
// `returns` is a pitch bend: let go, it is at rest at once, and the drawing
// swings back to it. One that does not stays where it was left.
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { FEEL } from "../core/body.ts";
import { mark, ridges, RIDGES, seen } from "../core/wheel.ts";
import { Knob as K } from "../../lofisounds/primitives/knob/react";
import type { KnobPublicState, KnobTouch } from "../../lofisounds/primitives/knob/core";
import { Figure } from "./Figure.tsx";
import { usePlace } from "./motion.ts";
import { useGesture, type Gesture } from "./value.ts";

export type WheelProps = Gesture<number> & {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  /** Where it rests, and where a returning one goes back to. */
  rest?: number;
  /** Let go by a hand, it goes back to `rest`. The keyboard leaves it: Backspace takes it back. */
  returns?: boolean;
  /** Its height in px. */
  length?: number;
  format?: (value: number) => string;
  parse?: (text: string) => number | null;
  legend?: boolean;
  figure?: boolean;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
};

const TOUCH: KnobTouch = { fine: 0.2, range: 120, wheel: "focus" };
const SWING = { omega: 32, zeta: 0.5 };

export function Wheel({ label, value, min = 0, max = 100, step = 1, rest = min, returns = false, length = 150, format = String, parse, legend = true, figure = true, disabled = false, className, style, ...gesture }: WheelProps) {
  const act = useGesture(gesture);
  return (
    <K.Root
      className={className ? `wheel ${className}` : "wheel"} data-off={disabled || undefined} style={style}
      value={value} min={min} max={max} step={step} largeStep={(max - min) / 10} defaultValue={rest} disabled={disabled}
      dragMode="vertical" touch={TOUCH}
      onValueChange={act.change}
      onValueCommitted={(v: number, d: { reason: string }) => (returns && d.reason === "drag" ? act.set(rest) : act.commit(v))}
    >
      {(s: KnobPublicState) => (
        <>
          {legend && <span className="legend">{label}</span>}
          <K.Control className="dial slot">
            <Drawing at={s.percent} held={s.dragging} tall={length} swing={returns} />
            <K.Thumb className="seat" aria-label={label} getAriaValueText={(_: string, v: number) => format(v)} />
          </K.Control>
          {figure && <Figure label={`${label}, valor`} value={s.value} min={min} max={max} format={format} parse={parse} disabled={disabled} onValue={act.set} />}
        </>
      )}
    </K.Root>
  );
}

const W = 48;
function Drawing({ at, held, tall, swing }: { at: number; held: boolean; tall: number; swing: boolean }) {
  const lines = useRef<SVGGElement>(null), hand = useRef<SVGLineElement>(null), second = useRef<SVGLineElement>(null);
  const c = tall / 2, r = c - 7;
  const put = (n: Element | null, y: number) => { n?.setAttribute("y1", y.toFixed(2)); n?.setAttribute("y2", y.toFixed(2)); };
  const turn = (p: number) => {
    const ys = ridges(p, r);
    [...lines.current!.children].forEach((n, i) => { ys[i] == null ? n.setAttribute("visibility", "hidden") : (n.removeAttribute("visibility"), put(n, c + ys[i])); });
    put(hand.current, c + seen(mark(p), r));
  };
  const wheel = usePlace(at, turn, { feel: swing ? SWING : FEEL.travel, held });
  const ink = usePlace(at, (p) => put(second.current, c + seen(mark(p), r)));
  useLayoutEffect(() => { wheel.paint(); ink.paint(); }, [tall]);
  return (
    <svg width={W} height={tall} viewBox={`0 0 ${W} ${tall}`} aria-hidden="true">
      <rect className="hole" x={1} y={1} width={W - 2} height={tall - 2} />
      <rect className="tread" x={7} y={6} width={W - 14} height={tall - 12} />
      <g className="ridges" ref={lines}>{Array.from({ length: RIDGES }, (_, i) => <line key={i} x1={8} x2={W - 8} />)}</g>
      <line className="second" ref={second} x1={7} x2={W - 7} />
      <line className="needle" ref={hand} x1={7} x2={W - 7} />
    </svg>
  );
}
