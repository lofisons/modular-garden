// Up to four choices seen at once: one block that slides to the one chosen.
import { useRef } from "react";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import { FEEL } from "../core/body.ts";
import { click } from "../core/clock.ts";
import type { GlyphName } from "../core/glyphs.ts";
import { Glyph } from "./Glyph.tsx";
import { usePlace } from "./motion.ts";

export type SegmentOption<T extends string> = T | { value: T; label: string; icon?: GlyphName };
export type SegmentProps<T extends string> = {
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  size?: "compact" | "normal" | "roomy";
  disabled?: boolean;
  className?: string;
};

export function Segment<T extends string>({ label, options, value, onValueChange, size = "normal", disabled, className }: SegmentProps<T>) {
  const all = options.map((o) => (typeof o === "string" ? { value: o, label: o as string, icon: undefined } : o));
  const thumb = useRef<HTMLDivElement>(null), slip = useRef<HTMLDivElement>(null);
  const i = all.findIndex((o) => o.value === value), width = `calc((100% + 4px) / ${all.length})`;
  usePlace(i, (x) => { if (thumb.current) thumb.current.style.transform = `translateX(${x * 100}%)`; }, { feel: FEEL.travel });
  usePlace(i, (x, slipping) => {
    if (!slip.current) return;
    slip.current.style.transform = `translateX(${x * 100}%)`;
    slip.current.style.visibility = slipping ? "" : "hidden";
  });
  return (
    <RadioGroup
      className={["segment", size === "compact" && "dense", size === "roomy" && "tall", className].filter(Boolean).join(" ")}
      aria-label={label} value={value} disabled={disabled}
      onValueChange={(v) => { if (v == null) return; click(0.6); onValueChange(v as T); }}
    >
      <div className="slip" ref={slip} style={{ width }} />
      <div className="thumb" ref={thumb} style={{ width }} />
      {all.map((o) => (
        <Radio key={o.value} value={o.value} aria-label={o.icon ? o.label : undefined}>{o.icon ? <Glyph name={o.icon} /> : o.label}</Radio>
      ))}
    </RadioGroup>
  );
}
