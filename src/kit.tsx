import { tr } from "./language";
import { original, sounds, descriptions, type Timbre } from "./instruments";
import { names } from "./roots";
import type { Player } from "./player";
import type { Patch } from "./music";
export type Gesture = { begin: () => void; end: () => void };
export type PanelProps = Gesture & {
  locked?: boolean;
  p: Patch;
  player: Player;
  tick: number;
  change: (edit: Partial<Patch>) => void;
  say: (s: string) => void;
  toggle: () => void;
};
export function VoicePick({
  p,
  change,
  id,
}: {
  p: Patch;
  change: PanelProps["change"];
  id: number;
}) {
  const voices = p.timbres ?? original;
  return (
    <label className="voicePick">
      {tr(names[id])}
      <select
        className="ka-select"
        aria-label={tr("Timbre ") + tr(names[id])}
        value={voices[id]}
        title={tr(descriptions[sounds.indexOf(voices[id])])}
        onChange={(e) => {
          const timbres = voices.slice();
          timbres[id] = e.target.value as Timbre;
          change({ timbres });
          e.currentTarget.blur();
        }}
      >
        {sounds.map((s, i) => (
          <option title={tr(descriptions[i])} key={s} value={s}>
            {tr(s)}
          </option>
        ))}
      </select>
    </label>
  );
}
