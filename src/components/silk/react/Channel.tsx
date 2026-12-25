// A strip of the desk. It is the plate with the name and the order things go
// in; what goes in it (inserts, a knob, its keys, the fader) are its children.
import type { CSSProperties, ReactNode } from "react";

export type ChannelProps = {
  name: string;
  /** Before the name: "01". */
  number?: string;
  /** Where it goes: "Mezcla". */
  route?: string;
  /** The colour it is known by. It marks its plate and nothing else: what the hand sets is always in the accent. */
  tone?: string;
  kind?: "track" | "bus" | "master";
  chosen?: boolean;
  onChoose?: () => void;
  /** Silent because it is muted, or because another plays alone. */
  silent?: boolean;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
};

export function Channel({ name, number, route, tone, kind = "track", chosen = false, onChoose, silent = false, children, className, style }: ChannelProps) {
  return (
    <div className={className ? `channel ${className}` : "channel"} role="group" aria-label={name} data-kind={kind} data-chosen={chosen ? "" : undefined} data-silent={silent ? "" : undefined} style={{ ...(tone && { "--own": tone }), ...style } as CSSProperties}>
      <button type="button" className="plate" aria-pressed={onChoose ? chosen : undefined} aria-label={`Abrir ${name}`} onClick={onChoose}>
        <strong>{name}</strong><span>{number}</span><span>{route}</span>
      </button>
      {children}
    </div>
  );
}

/** An effect as the strip shows it: its lamp and its name. Without a name, the place for one. */
export function Insert({ name, on = true, label, onClick }: { name?: string; on?: boolean; label: string; onClick: () => void }) {
  return <button type="button" className="insert" data-on={name && on ? "" : undefined} aria-label={label} onClick={onClick}>{name ? <><i />{name}</> : "+"}</button>;
}
