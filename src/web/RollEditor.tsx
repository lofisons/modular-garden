import { tr } from "../language";
import { useMemo, useState, type CSSProperties } from "react";
import { PianoRoll } from "../components/lofisounds/react/PianoRoll";
import { Button } from "../components/lofisounds/react/ui/keys";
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
const tones = ["sky", "pink", "green", "orange", "peach"];
export function RollEditor({ p, focus, tick, player, change }: Props) {
  const track = p.garden?.tracks[focus] ?? empty().tracks[focus];
  const [selected, pick] = useState<string | null>(null);
  const [info, tell] = useState("");
  const [snap, setSnap] = useState(1);
  const [bars, set] = useState(lengthOf(p));
  const [ghost, shade] = useState(true);
  const drums = focus === 3;
  const recorded = p.print;
  const unit = track.division / 4;
  const grid = recorded ? snap / 4 : unit;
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
  const current = notes.find((n) => n.id === selected);
  const label = (pitch: number) =>
    drums ? tr(instruments[pitch - 36]) : note(pitch);
  const status = () => {
    if (!current)
      return tr("Toca la rejilla para añadir. Arrastra la orilla derecha para alargar y el punto de abajo para variar la fuerza.");
    return (
      label(current.pitch) +
      tr(" · pulso ") +
      (current.start + 1).toFixed(2) +
      " · " +
      current.length.toFixed(2) +
      tr(" pulsos · ") +
      Math.round(current.velocity * 100) +
      "%"
    );
  };
  function apply(edit: () => Partial<Patch>) {
    try {
      const result = edit();
      change(result);
      tell("");
      return true;
    } catch (e) {
      tell(e instanceof Error ? e.message : tr("No se pudo editar."));
      return false;
    }
  }
  const scale = useMemo(
    () => ({ root: p.root, intervals: scales[p.scale] }),
    [p.root, p.scale],
  );
  const low = drums
    ? 36
    : Math.min(focus === 2 ? 12 : 24, ...notes.map((n) => n.pitch));
  const high = drums
    ? 43
    : Math.max(focus === 2 ? 72 : 96, ...notes.map((n) => n.pitch));
  return (
    <div
      className="roll"
      style={{ "--tone": "var(--" + tones[focus] + ")" } as CSSProperties}
    >
      <div className="line">
        <b>
          {recorded ? tr("COSECHA") : tr("PATRÓN")} · {tr(names[focus]).toUpperCase()} /{" "}
          {notes.length}
        </b>
        {!drums && (
          <Button aria-pressed={ghost} onClick={() => shade(!ghost)}>
            {tr("Otras pistas")}
          </Button>
        )}
        {!recorded ? (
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
                {tr("Solo mis notas")}
              </Button>
            )}
            <label>
              {tr("Compases")}
              <select
                value={bars}
                aria-label={tr("Compases para fijar")}
                onChange={(e) => set(+e.target.value)}
              >
                {Array.from({ length: 32 }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
            <Button onClick={() => apply(() => ({ print: freeze(p, bars) }))}>
              {tr("Fijar las cinco pistas")}
            </Button>
          </>
        ) : (
          <label>
            {tr("Ajuste")}
            <select value={snap} onChange={(e) => setSnap(+e.target.value)}>
              {[0.5, 1, 2, 4].map((x) => (
                <option key={x} value={x}>
                  1/{16 / x}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button
          disabled={!current}
          onClick={() => {
            if (
              apply(() =>
                rollChange(
                  p,
                  focus,
                  notes.filter((n) => n !== current),
                ),
              )
            )
              pick(null);
          }}
        >
          {tr("Quitar nota")}
        </Button>
      </div>
      <div className="rollFrame" data-drums={drums}>
        <PianoRoll
          key={recorded ? "print" : "pattern"}
          scale={scale}
          selected={selected}
          onSelect={pick}
          low={low}
          high={high}
          bars={total / 4}
          grid={grid}
          playhead={head}
          ruler
          velocities
          label={tr("Notas de ") + tr(names[focus])}
          notes={notes}
          ghosts={ghosts}
          onAudition={(n) => player.start().audition(focus, drums ? n - 36 : n)}
          onNotesCommit={(next) => apply(() => rollChange(p, focus, next))}
        />
      </div>
      <div role="status">{info || status()}</div>
      <p>
        {drums
          ? "C2–G2 · " + instruments.map((n) => tr(n)).join(" · ")
          : recorded
            ? tr("La cosecha conserva el ritmo original. El ajuste se aplica a los movimientos nuevos.")
            : tr("Aquí aparecen tus notas. Fija las cinco pistas para editar también las voces que genera el jardín. El patrón original queda guardado.")}
      </p>
    </div>
  );
}
