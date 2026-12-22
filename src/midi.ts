import type { Patch } from "./music";
export type KeyboardSink = {
  down: (id: string, key: number, v: number) => void;
  up: (id: string, key: number) => void;
  reset: () => void;
  modifier?: (id: string, name: string, on: boolean) => void;
  pedal?: (on: boolean) => void;
  choose?: (index: number) => void;
  knob?: (name: string, value?: number) => number;
  action?: (name: string) => void;
};
export const knobs = [
  "Corte",
  "Eco",
  "Sala",
  "Máster",
  "Tempo",
  "Voicing",
  "Oct. bajo",
  "Pista",
  "Lead",
  "Pad",
  "Bajo",
  "Drums",
  "Aire",
] as const;
export const buttons = [
  "Transporte",
  "Hold",
  "Soltar",
  "Dim",
  "Min",
  "Maj",
  "Sus4",
  "6",
  "M7",
  "7",
  "9",
] as const;
export type KnobName = (typeof knobs)[number];
export type Target = KnobName | (typeof buttons)[number];
export type Binding = {
  device: string;
  cc: number;
  channel: number;
  note: boolean;
  target: Target;
};
export const isKnob = (name: string): name is KnobName =>
  (knobs as readonly string[]).includes(name);
export function currentCC(p: Patch, name: KnobName, sink?: KeyboardSink) {
  switch (name) {
    case "Corte":
      return Math.log10(p.cutoff / 100) / 2;
    case "Eco":
      return p.echo / 100;
    case "Sala":
      return p.room / 100;
    case "Máster":
      return p.volume / 100;
    case "Tempo":
      return (p.bpm - 48) / 132;
    case "Pista":
      return -1;
    case "Voicing":
    case "Oct. bajo":
      return sink?.knob?.(name) ?? 0.5;
    default:
      return (p.levels[knobs.indexOf(name) - 8] ?? 46) / 100;
  }
}
export function changeCC(
  p: Patch,
  name: KnobName,
  value: number,
  sink?: KeyboardSink,
): Partial<Patch> | undefined {
  const v = value / 127;
  switch (name) {
    case "Corte":
      return { cutoff: 10 * Math.round(10 * 100 ** v) };
    case "Eco":
      return { echo: Math.round(v * 100) };
    case "Sala":
      return { room: Math.round(v * 100) };
    case "Máster":
      return { volume: Math.round(v * 100) };
    case "Tempo":
      return { bpm: 48 + Math.round(v * 132) };
    case "Pista":
      sink?.choose?.(Math.round(v * 4));
      return;
    case "Voicing":
    case "Oct. bajo":
      sink?.knob?.(name, v);
      return;
    default: {
      const levels = [...p.levels];
      levels[knobs.indexOf(name) - 8] = Math.round(v * 100);
      return { levels };
    }
  }
}
// Soft takeover. Re-arm if the musician switched patch or edited the value on screen.
export class Pickup {
  private previous?: number;
  private caught = false;
  private applied?: number;
  read(value: number, current: number) {
    if (current < 0) return true;
    const expected = current * 127;
    if (
      this.caught &&
      this.applied !== undefined &&
      Math.abs(expected - this.applied) > 2
    )
      this.caught = false;
    if (!this.caught)
      this.caught =
        Math.abs(value - expected) < 2 ||
        (this.previous !== undefined &&
          (this.previous - expected) * (value - expected) <= 0);
    this.previous = value;
    if (this.caught) this.applied = value;
    return this.caught;
  }
  remember(next: number) {
    this.applied = next * 127;
  }
}
