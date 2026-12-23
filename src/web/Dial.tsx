import { tr } from "../language";
import { Knob } from "../components/lofisounds/react/Knob";
import type { Gesture } from "../kit";
type DialProps = Gesture & {
  label: string;
  value: number;
  set: (n: number) => void;
  lo?: number;
  hi?: number;
  step?: number;
  unit?: string;
  size?: number;
  format?: (v: number) => string;
  home?: number;
};
export function Dial({
  label,
  value,
  set,
  lo = 0,
  hi = 100,
  step = 1,
  unit = "%",
  size = 47,
  begin,
  end,
  format,
  home,
}: DialProps) {
  return (
    <div className="mgDial" data-mg={label}>
      <Knob
        label={tr(label)}
        value={value}
        min={lo}
        max={hi}
        step={step}
        defaultValue={home}
        anchor={lo < 0 ? 0 : lo}
        showValue
        size={size}
        format={format ?? ((v) => Math.round(v * 100) / 100 + unit)}
        onGestureStart={begin}
        onValueCommitted={end}
        onValueChange={set}
      />
    </div>
  );
}
