// A figure: always there, and a field as soon as it is touched. Enter or
// leaving it takes what was typed, Escape puts it back, and what cannot be
// read or is out of range is never taken.
import { useRef, useState, type KeyboardEvent } from "react";
import { typed } from "./value.ts";

export type FigureProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  format?: (value: number) => string;
  /** A text read in the unit shown; null when it is not a value. */
  parse?: (text: string) => number | null;
  onValue: (value: number) => void;
  disabled?: boolean;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
};

export function Figure({ label, value, min, max, format = String, parse, onValue, disabled, onKeyDown }: FigureProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const dropped = useRef(false);
  const read = (text: string) => {
    const v = parse?.(text.trim()) ?? typed(text);
    return v != null && v >= min && v <= max ? v : null;
  };
  return (
    <input
      className="figure"
      type="text"
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      aria-label={label}
      aria-invalid={(draft != null && read(draft) == null) || undefined}
      disabled={disabled}
      value={draft ?? format(value)}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.currentTarget.value)}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        e.stopPropagation();
        if (e.key === "Enter") draft != null && read(draft) == null ? e.currentTarget.select() : e.currentTarget.blur();
        if (e.key === "Escape") {
          dropped.current = true;
          e.currentTarget.blur();
        }
      }}
      onBlur={() => {
        const v = draft == null || dropped.current ? null : read(draft);
        dropped.current = false;
        setDraft(null);
        if (v != null && v !== value) onValue(v);
      }}
    />
  );
}
