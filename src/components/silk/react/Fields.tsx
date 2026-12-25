// Where words go in, and small choices. A field is a slot cut in the plate:
// what is typed is ink, the line under it wakes under the hand. An error says
// what to do, and stays until it is done.
import { useRef, type ComponentProps, type ReactNode } from "react";
import { Checkbox } from "@ui-sdk/react/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import { Textarea } from "@ui-sdk/react/textarea";
import { FEEL } from "../core/body.ts";
import { click } from "../core/clock.ts";
import { Glyph } from "./Glyph.tsx";
import { usePlace } from "./motion.ts";

type Around = { label: string; legend?: boolean; hint?: ReactNode; error?: string | null; /** Counts what is left of `maxLength`. */ count?: boolean; maxLength?: number; value: string; onValueChange: (value: string) => void; className?: string };
const Frame = ({ label, legend = true, hint, error, count, maxLength, value, className, children }: Omit<Around, "onValueChange"> & { children: ReactNode }) => (
  <Field className={className ? `entry ${className}` : "entry"} invalid={!!error}>
    <span className={legend ? "over-of" : "unseen"}><FieldLabel className="legend">{label}</FieldLabel>{count && maxLength && <span className="count-of" aria-hidden="true" data-full={value.length >= maxLength ? "" : undefined}>{value.length}/{maxLength}</span>}</span>
    {children}
    {error ? <FieldError className="wrong" match>{error}</FieldError> : hint && <FieldDescription className="hint-under">{hint}</FieldDescription>}
  </Field>
);
export type TextFieldProps = Around & Omit<ComponentProps<typeof Input>, keyof Around | "defaultValue">;
export const TextField = ({ label, legend, hint, error, count, maxLength, value, onValueChange, className, ...props }: TextFieldProps) => (
  <Frame {...{ label, legend, hint, error, count, maxLength, value, className }}><Input {...props} className="slot-of" maxLength={maxLength} value={value} onValueChange={(v) => onValueChange(v)} /></Frame>
);
export const Area = ({ label, legend, hint, error, count, maxLength, value, onValueChange, className, ...props }: Around & Omit<ComponentProps<typeof Textarea>, keyof Around | "defaultValue">) => (
  <Frame {...{ label, legend, hint, error, count, maxLength, value, className }}><Textarea {...props} className="slot-of area-of" maxLength={maxLength} value={value} onValueChange={(v) => onValueChange(v)} /></Frame>
);
/** Escape empties it, and then leaves. */
export function Search({ label, value, onValueChange, className, ...props }: { label: string; value: string; onValueChange: (value: string) => void; className?: string } & Omit<ComponentProps<typeof Input>, "value" | "onValueChange" | "defaultValue">) {
  const node = useRef<HTMLInputElement>(null);
  return (
    <div className={className ? `slot-of search-of ${className}` : "slot-of search-of"} onPointerDown={(e) => { if (e.target !== node.current && !(e.target as Element).closest("button")) { e.preventDefault(); node.current?.focus(); } }}>
      <Glyph name="search" /><Input ref={node} aria-label={label} placeholder={label} {...props} value={value} onValueChange={(v) => onValueChange(v)} onKeyDown={(e) => { if (e.key === "Escape" && value) { e.stopPropagation(); e.preventDefault(); onValueChange(""); } props.onKeyDown?.(e); }} />
      {value && <button type="button" className="wipe" aria-label="Borrar la búsqueda" onClick={() => { onValueChange(""); node.current?.focus(); }}><Glyph name="close" /></button>}
    </div>
  );
}

/** A stamp in a box. The word is part of the target. */
export function Check({ label, note, checked, onCheckedChange, disabled }: { label: string; note?: string; checked: boolean | "mixed"; onCheckedChange: (on: boolean) => void; disabled?: boolean }) {
  const ink = useRef<HTMLSpanElement>(null), on = checked !== false;
  usePlace(+on, (t) => ink.current?.style.setProperty("--lit", Math.min(1, Math.max(0, t)).toFixed(3)), { feel: FEEL.travel });
  return (
    <label className="check-of" data-off={disabled ? "" : undefined}>
      <Checkbox className="tickbox" data-on={on ? "" : undefined} aria-label={label} disabled={disabled} checked={checked === "mixed" ? "indeterminate" : checked} onCheckedChange={(v) => { click(0.6); onCheckedChange(!!v); }}>
        <span className="stamp-of" ref={ink}><Glyph name={checked === "mixed" ? "minus" : "check"} /></span>
      </Checkbox>
      <span className="words">{label}{note && <small>{note}</small>}</span>
    </label>
  );
}
export const Checks = ({ label, children }: { label: string; children: ReactNode }) => <div role="group" aria-label={label} className="checks">{children}</div>;
export function Radios<T extends string>({ label, options, value, onValueChange, disabled }: { label: string; options: readonly { value: T; label: string; note?: string }[]; value: T; onValueChange: (value: T) => void; disabled?: boolean }) {
  return <RadioGroup className="checks" aria-label={label} value={value} disabled={disabled} onValueChange={(v) => { if (v == null) return; click(0.6); onValueChange(v as T); }}>{options.map((o) => <label key={o.value} className="check-of"><Radio value={o.value} aria-label={o.label} className="ring-of"><Lit on={o.value === value} /></Radio><span className="words">{o.label}{o.note && <small>{o.note}</small>}</span></label>)}</RadioGroup>;
}
function Lit({ on }: { on: boolean }) {
  const n = useRef<HTMLElement>(null);
  usePlace(+on, (t) => n.current?.style.setProperty("--lit", Math.max(0, t).toFixed(3)), { feel: FEEL.travel });
  return <i ref={n} />;
}
