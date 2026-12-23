import { useMemo, useState } from "react";
import { Button, tone } from "./kinu/parts";
import { Roll } from "./kinu/Roll";
import { names, empty } from "../roots";
import { note, scales, type Patch } from "../music";
import { instruments } from "../rhythm";
import type { Player } from "../player";
import { freeze, patternNotes, printedNotes, rollChange } from "../roll";
import { lengthOf } from "../project";
import { cellAt } from "../score";
import type { PanelProps } from "../kit";
type Props = {
  p: Patch;
  focus: number;
  tick: number;
  player: Player;
  change: PanelProps["change"];
};
const tones = ["peach", "ice", "lilac", "mint", "amber"];
export function RollEditor({ p, focus, tick, player, change }: Props) {
  const track = p.garden?.tracks[focus] ?? empty().tracks[focus];
  const [info, tell] = useState("");
  const [bars, set] = useState(lengthOf(p));
  const [ghost, shade] = useState(true);
  const drums = focus === 3,
    bass = focus === 2;
  const recorded = p.print;
  const unit = track.division / 4;
  const grid = recorded ? 0.25 : unit;
  const total = recorded ? recorded.bars * 4 : track.size * unit;
  const head =
    tick < 0
      ? null
      : recorded
        ? (tick / 4) % total
        : cellAt(track, Math.floor(tick / track.division)) * unit;
  const notes = useMemo(
    () =>
      recorded ? printedNotes(recorded, focus) : patternNotes(track, drums),
    [recorded, track, focus],
  );
  const ghosts = useMemo(() => {
    if (!ghost || drums) return [];
    if (recorded)
      return recorded.events
        .filter((e) => e.id !== 3 && e.id !== focus)
        .map((e) => ({ pitch: e.n, start: e.at / 4, length: e.len / 4 }));
    return (p.garden?.tracks ?? []).flatMap((t, i) =>
      i === focus || i === 3
        ? []
        : patternNotes(t).filter((n) => n.start < total),
    );
  }, [recorded, focus, p.garden, ghost, total]);
  const label = (pitch: number) =>
    drums ? instruments[pitch - 36] : note(pitch);
  function apply(edit: () => Partial<Patch>) {
    try {
      const result = edit();
      change(result);
      tell("");
      return true;
    } catch (e) {
      tell(e instanceof Error ? e.message : "No se pudo editar.");
      return false;
    }
  }
  const low = drums ? 36 : 12,
    high = drums ? 43 : 108;
  const marks = useMemo(
    () =>
      drums
        ? undefined
        : Array.from({ length: 128 }, (_, n) => n).filter((n) =>
            scales[p.scale].includes((n - p.root + 120) % 12),
          ),
    [drums, p.root, p.scale],
  );
  // Open on the notes, or on the part's usual register.
  const [first] = useState(() => {
    const pitches = notes.map((n) => n.pitch).sort((a, b) => a - b);
    return (
      pitches[Math.floor(pitches.length / 2)] ?? (drums ? 39 : bass ? 40 : 60)
    );
  });
  return (
    <div className="roll" style={tone(tones[focus])}>
      <div className="line">
        <b>
          {recorded ? "Cosecha" : "Patrón"} · {notes.length}{" "}
          {notes.length === 1 ? "nota" : "notas"}
        </b>
        {!drums && (
          <Button aria-pressed={ghost} onClick={() => shade(!ghost)}>
            Otras pistas
          </Button>
        )}
        {!recorded && (
          <>
            {notes.length > 0 && track.mode !== "Loop" && (
              <Button
                onClick={() => {
                  const g = p.garden!;
                  change({
                    garden: {
                      ...g,
                      tracks: g.tracks.map((t, j) =>
                        j === focus ? { ...t, mode: "Loop" } : t,
                      ),
                    },
                  });
                }}
              >
                Solo mis notas
              </Button>
            )}
            <label>
              Compases
              <select
                className="ka-select"
                value={bars}
                aria-label="Compases para fijar"
                onChange={(e) => set(+e.target.value)}
              >
                {Array.from({ length: 32 }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
            <Button onClick={() => apply(() => ({ print: freeze(p, bars) }))}>
              Fijar las cinco pistas
            </Button>
          </>
        )}
        {info && <span role="alert">{info}</span>}
      </div>
      <Roll
        key={focus + (recorded ? "print" : "pattern")}
        {...{ notes, ghosts, marks, low, high, grid, head, first }}
        beats={total}
        name={label}
        label={"Notas de " + names[focus]}
        onAudition={(n) => player.start().audition(focus, drums ? n - 36 : n)}
        onEdit={(next) => apply(() => rollChange(p, focus, next))}
      />
      <p>
        {drums
          ? "C2–G2 · " + instruments.join(" · ")
          : recorded
            ? "La cosecha conserva el ritmo original. El ajuste solo mueve las notas que edites."
            : "Aquí aparecen tus notas. Fija las cinco pistas para editar también las voces que genera el jardín. El patrón original queda guardado."}
      </p>
    </div>
  );
}
