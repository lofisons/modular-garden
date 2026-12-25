// Kinu's knob, printed. The needle is the value; the colour is the second ink
// and comes after it, or stays where something else has taken what sounds.
import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { FEEL } from "../core/body.ts";
import { deg, dial, type Finish } from "../core/caps.ts";
import { sleep } from "../core/clock.ts";
import { Knob as K } from "../../lofisounds/primitives/knob/react";
import type { KnobPublicState, KnobTouch } from "../../lofisounds/primitives/knob/core";
import { Figure } from "./Figure.tsx";
import { useBody, usePlace } from "./motion.ts";
import { clamp, useGesture, type Gesture, type LiveValue } from "./value.ts";
import { say } from "../core/words.ts";

export type Scale = "linear" | "log" | { to: (value: number) => number; from: (position: number) => number };

export type KnobProps = Gesture<number> & {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  largeStep?: number;
  /** What two taps go back to. */
  defaultValue?: number;
  /** Where the travel starts from, and where the knob stops a moment: 0 for a pan. */
  anchor?: number;
  scale?: Scale;
  /** Pixels: 36 dense, 48 in a strip, 64 in a panel, 104 and over for the one that leads. */
  size?: number;
  finish?: Finish;
  /** What sounds, when something else is moving it. Null: nothing is. */
  live?: LiveValue;
  format?: (value: number) => string;
  parse?: (text: string) => number | null;
  /** The word over it; `false` leaves it to a screen reader. */
  legend?: boolean;
  /** The figure under it. */
  figure?: boolean;
  disabled?: boolean;
  className?: string;
  /** `--tone` is the accent; `--drift` in its place says that this knob sets what something else moves. */
  style?: CSSProperties;
};

const share = (v: number, min: number, max: number, scale: Scale) => {
  const to = scale === "log" ? Math.log : scale === "linear" ? (x: number) => x : scale.to;
  return clamp((to(v) - to(min)) / (to(max) - to(min)));
};

export function Knob({ label, value, min = 0, max = 100, step, largeStep, defaultValue, anchor, scale = "linear", size = 64, finish = "teeth", live, format = String, parse, legend = true, figure = true, disabled = false, className, style, ...gesture }: KnobProps) {
  const act = useGesture(gesture);
  const d = useMemo(() => dial(size, finish), [size, finish]);
  const touch = useMemo<KnobTouch>(() => ({ fine: 0.2, sideways: 0.25, wheel: "focus", ...(anchor != null && { detent: { value: anchor, width: 0.025 } }) }), [anchor]);
  return (
    <K.Root
      className={className ? `knob ${className}` : "knob"}
      data-finish={finish}
      data-off={disabled || undefined}
      style={{ "--size": `${size}px`, "--needle": d.width, ...style } as CSSProperties}
      value={value} min={min} max={max}
      step={step ?? (scale === "linear" ? 1 : 0)}
      largeStep={largeStep ?? (max - min) / 10}
      defaultValue={defaultValue} anchor={anchor} scale={scale} disabled={disabled}
      dragMode="vertical" touch={touch}
      onValueChange={act.change} onValueCommitted={act.commit}
    >
      {(s: KnobPublicState) => (
        <>
          {legend && <span className="legend">{label}</span>}
          <K.Control className="dial">
            <Drawing d={d} finish={finish} at={s.percent} from={s.anchorPercent} held={s.dragging} live={live} toShare={(v) => share(v, min, max, scale)} />
            <K.Thumb className="seat" aria-label={label} getAriaValueText={(_: string, v: number) => format(v)} />
          </K.Control>
          {figure && <Figure label={`${label}, ${say("valor", "value")}`} value={s.value} min={min} max={max} format={format} parse={parse} disabled={disabled} onValue={act.set} />}
        </>
      )}
    </K.Root>
  );
}

type Dial = ReturnType<typeof dial>;
function Drawing({ d, finish, at, from, held, live, toShare }: { d: Dial; finish: Finish; at: number; from: number; held: boolean; live?: LiveValue; toShare: (v: number) => number }) {
  const { S, c, r, rest } = d;
  const top = useRef<SVGGElement>(null), foot = useRef<SVGPathElement>(null), teeth = useRef<SVGGElement>(null);
  const needle = useRef<SVGGElement>(null), second = useRef<SVGGElement>(null), travel = useRef<SVGPathElement>(null);
  const turn = (g: SVGGElement | null, p: number) => g?.setAttribute("transform", `rotate(${deg(p).toFixed(2)} ${c} ${c})`);
  const ink = (p: number) => {
    travel.current?.setAttribute("d", d.travel(from, clamp(p)));
    turn(second.current, p);
  };
  const body = useBody(rest, 1, (z) => {
    top.current?.setAttribute("transform", `translate(0 ${(rest - z).toFixed(3)})`);
    foot.current?.setAttribute("d", d.foot(z));
  });
  useLayoutEffect(() => (held ? body.press() : body.release()), [held, body]);
  usePlace(at, (p) => { turn(needle.current, p); turn(teeth.current, p); }, { feel: FEEL.travel, held });
  const moved = useRef(false);
  const seen = useRef({ at, ink, toShare });
  seen.current = { at, ink, toShare };
  const { r: place, paint } = usePlace(at, (p) => { if (!moved.current) ink(p); });
  // another size, finish or anchor is drawn again where everything is
  useLayoutEffect(() => { paint(); turn(needle.current, at); turn(teeth.current, at); }, [d, from]);
  useEffect(() => {
    if (!live) return;
    const root = travel.current!.closest<HTMLElement>(".knob")!;
    const hear = () => {
      const v = live.getSnapshot();
      if (v != null) {
        moved.current = true;
        root.dataset.moved = "";
        sleep(place);
        place.snap(seen.current.toShare(v));
        seen.current.ink(place.at);
      } else if (moved.current) {
        moved.current = false;
        delete root.dataset.moved;
        place.snap(seen.current.at);
        seen.current.ink(place.at);
      }
    };
    hear();
    const off = live.subscribe(hear);
    return () => {
      off();
      moved.current = false;
      delete root.dataset.moved;
      place.snap(seen.current.at);
      seen.current.ink(place.at);
    };
  }, [live, place]);
  const mark = (cls: string) => (finish === "ivory" ? <circle className={`${cls} dot`} {...d.dot} /> : <Stroke className={cls} at={d.needle} />);
  return (
    <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} aria-hidden="true">
      {d.ticks.map((t, i) => <Stroke key={i} className={t.long ? "tick long" : "tick"} at={t.line} />)}
      <path className="groove" d={d.groove} />
      <path className="travel" ref={travel} />
      <path className="foot" ref={foot} />
      <g ref={top}>
        <circle className="cap" cx={c} cy={c} r={r} />
        <g className="teeth" ref={teeth}>{d.teeth.map((l, i) => <Stroke key={i} at={l} />)}</g>
        <g className="shade">
          {d.hatch.map((l, i) => <Stroke key={i} at={l} />)}
          {d.lathe.map((p, i) => <path key={i} d={p} />)}
        </g>
        <g ref={second}>{mark("second")}</g>
        <g ref={needle}>{mark("needle")}</g>
      </g>
    </svg>
  );
}

export const Stroke = ({ at: [x1, y1, x2, y2], className }: { at: readonly [number, number, number, number]; className?: string }) => <line className={className} x1={x1} y1={y1} x2={x2} y2={y2} />;
