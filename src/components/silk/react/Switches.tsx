// What is on or off. `Lever`, `Rocker` and `Push` are a panel's; `Toggle`,
// with its word, is a form's. All four are the UI SDK's switch.
import { useRef, type CSSProperties, type ReactNode } from "react";
import { Switch } from "@ui-sdk/react/switch";
import { FEEL } from "../core/body.ts";
import { at as point } from "../core/caps.ts";
import { click } from "../core/clock.ts";
import type { GlyphName } from "../core/glyphs.ts";
import { GlyphInk } from "./Glyph.tsx";
import { useBody, usePlace, usePress, type BodyRef } from "./motion.ts";
import { clamp } from "./value.ts";

export type SwitchProps = {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
};

const STILL: BodyRef = { press() {}, release() {}, stand() {}, strike() {} };

function Base({ label, spoken = true, kind, checked, onCheckedChange, disabled, className, style, body = STILL, children }: SwitchProps & { spoken?: boolean; kind: string; body?: BodyRef; children: ReactNode }) {
  const press = usePress(body, !disabled, 0);
  return (
    <Switch
      {...press}
      className={className ? `${kind} ${className}` : kind} style={style}
      aria-label={spoken ? label : undefined} checked={checked} disabled={disabled}
      onCheckedChange={(on: boolean) => { click(1.2); onCheckedChange(on); }}
    >
      {children}
    </Switch>
  );
}

const NUT = `M${Array.from({ length: 6 }, (_, k) => point(36, 60 * k + 30, 21).map((x) => x.toFixed(1)).join(" ")).join("L")}Z`;

/** A bat lever in its nut. It throws, and rings a little when it lands. */
export function Lever(props: SwitchProps) {
  const neck = useRef<SVGPathElement>(null), bat = useRef<SVGCircleElement>(null), grip = useRef<SVGPathElement>(null);
  usePlace(+props.checked, (t) => {
    const y = 36 - (t * 2 - 1) * 25;
    neck.current?.setAttribute("d", `M31 36A5 5 0 0 ${y < 36 ? 0 : 1} 41 36L45 ${y}H27Z`);
    bat.current?.setAttribute("cy", String(y));
    grip.current?.setAttribute("d", `M32 ${y - 2}h8M32 ${y + 2}h8`);
  }, { feel: { omega: 34, zeta: 0.5 } });
  return (
    <Base {...props} kind="lever">
      <svg width={72} height={88} viewBox="0 -8 72 88" aria-hidden="true">
        <circle className="plate" cx={36} cy={36} r={25} />
        <path className="nut" d={NUT} />
        <circle className="hole" cx={36} cy={36} r={11} />
        <path className="neck" ref={neck} />
        <circle className="bat" cx={36} r={9} ref={bat} />
        <path className="grip" ref={grip} />
      </svg>
    </Base>
  );
}

/** Two halves on one pivot: what goes down lifts the other. */
export function Rocker(props: SwitchProps) {
  const up = useRef<HTMLSpanElement>(null), low = useRef<HTMLSpanElement>(null);
  usePlace(+props.checked, (t) => {
    up.current?.style.setProperty("--z", (7 * (1 - t)).toFixed(3));
    up.current?.style.setProperty("--lit", clamp(t).toFixed(3));
    low.current?.style.setProperty("--z", (7 * t).toFixed(3));
  }, { feel: FEEL.travel });
  const sign = (d: string) => <svg width={18} height={18} viewBox="0 0 20 20" aria-hidden="true"><g className="glyph-ink"><path d={d} /></g></svg>;
  return (
    <Base {...props} kind="rocker">
      <span className="frame">
        <span className="half up" ref={up}>{sign("M10 4.5v11")}</span>
        <span className="half low" ref={low}>{sign("M10 5a5 5 0 1 1 0 10 5 5 0 1 1 0-10z")}</span>
      </span>
    </Base>
  );
}

/**
 * A round key that stays in, with its lamp as a ring. It is seen from above:
 * going in, it draws back to its own centre and shows the wall of its hole.
 */
export function Push({ icon = "power", ...props }: SwitchProps & { icon?: GlyphName }) {
  const top = useRef<SVGGElement>(null), wall = useRef<SVGCircleElement>(null), lamp = useRef<SVGCircleElement>(null);
  const body = useBody(props.checked ? 2 : 6, 0, (z) => {
    const r = Math.min(24.8, 17.4 + 1.1 * z), k = r / 24, off = (36 - 36 * k).toFixed(3);
    top.current?.setAttribute("transform", `translate(${off} ${off}) scale(${k.toFixed(4)})`);
    wall.current?.setAttribute("r", ((r + 25) / 2).toFixed(2));
  });
  usePlace(+props.checked, (t) => lamp.current?.setAttribute("stroke-dasharray", `${(clamp(t) * 100).toFixed(1)} 101`), { feel: { omega: 20, zeta: 0.9 } });
  return (
    <Base {...props} kind="push" body={body}>
      <svg width={72} height={72} viewBox="0 0 72 72" aria-hidden="true">
        <circle className="groove" cx={36} cy={36} r={31} />
        <circle className="lamp" cx={36} cy={36} r={31} pathLength={100} ref={lamp} />
        <circle className="foot" cx={36} cy={36} r={25} />
        <circle className="wall" cx={36} cy={36} ref={wall} />
        <g ref={top}>
          <circle className="cap" cx={36} cy={36} r={24} />
          <g transform="translate(26 26)"><GlyphInk name={icon} /></g>
        </g>
      </svg>
    </Base>
  );
}

/** A setting, with its word: the word is part of the target. */
export function Toggle(props: SwitchProps) {
  const foot = useRef<HTMLSpanElement>(null), cap = useRef<HTMLSpanElement>(null), lit = useRef<HTMLSpanElement>(null);
  const now = useRef({ x: +props.checked * 24, z: 3 });
  const draw = () => {
    const { x, z } = now.current;
    if (foot.current) foot.current.style.transform = `translateX(${x}px)`;
    if (cap.current) cap.current.style.transform = `translate(${x}px, ${-z}px)`;
    if (lit.current) lit.current.style.transform = `scaleX(${clamp(x / 24)})`;
  };
  const body = useBody(3, 0, (z) => { now.current.z = z; draw(); });
  usePlace(+props.checked, (t) => { now.current.x = t * 24; draw(); }, { feel: FEEL.travel });
  return (
    <Base {...props} kind="switch" spoken={false} body={body}>
      <span className="way" aria-hidden="true">
        <span className="lit" ref={lit} />
        <span className="foot" ref={foot} />
        <span className="cap" ref={cap} />
      </span>
      {props.label}
    </Base>
  );
}
