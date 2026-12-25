import { tr } from "../language";
import { useMemo, useState } from "react";
import {
  Counted,
  Key,
  Overview,
  Roll,
  View,
  type Note,
} from "../components/silk/react";
import { BEAT } from "../components/silk/core/time";
import { names, empty } from "../roots";
import { note, scales, type Patch } from "../music";
import { instruments } from "../rhythm";
import type { Player } from "../player";
import {
  freeze,
  patternNotes,
  printedNotes,
  rollChange,
  type RollNote,
} from "../roll";
import { lengthOf } from "../project";
import { cellAt } from "../score";
import type { PanelProps } from "../kit";
import { channel, list, range, Turn, useLive } from "./parts";

type Props = {
  p: Patch;
  focus: number;
  tick: number;
  player: Player;
  change: PanelProps["change"];
};
const lengths = range(1, 32);
const snaps = list(0.5, 1, 2, 4);
/** The roll counts in ticks, the garden in beats. */
const drawn = (n: RollNote): Note => ({
  id: n.id,
  pitch: n.pitch,
  start: n.start * BEAT,
  length: n.length * BEAT,
  force: n.velocity,
});
const narrow = () => matchMedia("(max-width: 700px)").matches;

export function RollEditor({ p, focus, tick, player, change }: Props) {
  const track = p.garden?.tracks[focus] ?? empty().tracks[focus];
  const [chosen, pick] = useState<string[]>([]);
  const [info, tell] = useState("");
  const [snap, setSnap] = useState(1);
  const [bars, set] = useState(lengthOf(p));
  const [ghost, shade] = useState(true);
  const [length, stretch] = useState<number>();
  const drums = focus === 3;
  const recorded = p.print;
  const unit = track.division / 4;
  const grid = recorded ? snap / 4 : unit;
  const total = recorded ? recorded.bars * 4 : track.size * unit;
  const now = useLive(
    tick < 0
      ? null
      : BEAT *
          (recorded
            ? (tick / 4) % total
            : cellAt(track, Math.floor(tick / track.division)) * unit),
  );
  const view = useMemo(
    () =>
      new View(total * BEAT, Math.min(total, 1) * BEAT, {
        span: Math.min(total, narrow() ? 4 : 16) * BEAT,
      }),
    [total],
  );
  const notes = useMemo(
    () =>
      recorded ? printedNotes(recorded, focus) : patternNotes(track, drums),
    [recorded, track, focus],
  );
  const shown = useMemo(() => notes.map(drawn), [notes]);
  const ghosts = useMemo(() => {
    if (!ghost || drums) return [];
    if (recorded)
      return recorded.events
        .filter((e) => e.id !== 3 && e.id !== focus)
        .map((e) => ({
          pitch: e.n,
          start: e.at * (BEAT / 4),
          length: e.len * (BEAT / 4),
        }));
    return (p.garden?.tracks ?? []).flatMap((t, i) =>
      i === focus || i === 3
        ? []
        : patternNotes(t)
            .filter((n) => n.start < total)
            .map(drawn),
    );
  }, [recorded, focus, p.garden, ghost, total]);
  const current = notes.filter((n) => chosen.includes(n.id));
  const label = (pitch: number) =>
    drums ? tr(instruments[pitch - 36]) : note(pitch);
  const status = () => {
    if (!current.length)
      return tr("Toca la rejilla para añadir. Arrastra la orilla para alargar y las barras de abajo para variar la fuerza.");
    if (current.length > 1) return current.length + tr(" notas elegidas");
    const [n] = current;
    return (
      label(n.pitch) +
      tr(" · pulso ") +
      (n.start + 1).toFixed(2) +
      " · " +
      n.length.toFixed(2) +
      tr(" pulsos · ") +
      Math.round(n.velocity * 100) +
      "%"
    );
  };
  function apply(edit: () => Partial<Patch>) {
    try {
      change(edit());
      tell("");
      return true;
    } catch (e) {
      tell(e instanceof Error ? e.message : tr("No se pudo editar."));
      return false;
    }
  }
  /** What a hand did not touch keeps its own time, to the last decimal. */
  function write(next: Note[]) {
    const before = new Map(shown.map((n, i) => [n, notes[i]]));
    apply(() =>
      rollChange(
        p,
        focus,
        next.map(
          (n) =>
            before.get(n) ?? {
              id: n.id,
              pitch: n.pitch,
              start: n.start / BEAT,
              length: n.length / BEAT,
              velocity: n.force,
            },
        ),
      ),
    );
  }
  const scale = useMemo(
    () => scales[p.scale].map((x) => (x + p.root) % 12),
    [p.root, p.scale],
  );
  const low = drums
    ? 36
    : Math.min(focus === 2 ? 12 : 24, ...notes.map((n) => n.pitch));
  const high = drums
    ? 43
    : Math.max(focus === 2 ? 72 : 96, ...notes.map((n) => n.pitch));
  return (
    <div className="stack roll-of" data-drums={drums || undefined}>
      <div className="keys-row">
        <b className="legend grow">
          {recorded ? tr("COSECHA") : tr("PATRÓN")} ·{" "}
          {tr(names[focus]).toUpperCase()} / {notes.length}
        </b>
        {recorded && (
          <Turn
            label={tr("Ajuste")}
            options={snaps}
            value={snap}
            format={(x) => "1/" + 16 / x}
            set={setSnap}
          />
        )}
        {!drums && (
          <Key size="compact" pressed={ghost} onClick={() => shade(!ghost)}>
            {tr("Otras pistas")}
          </Key>
        )}
        <Key
          size="compact"
          icon="bin"
          disabled={!current.length}
          onClick={() => {
            const rest = notes.filter((n) => !chosen.includes(n.id));
            if (apply(() => rollChange(p, focus, rest))) pick([]);
          }}
        >
          {tr("Quitar nota")}
        </Key>
      </div>
      {view.total > view.getSnapshot().span && (
        <Overview view={view} label={tr("Todo el patrón")} />
      )}
      <Counted.Provider value={{ bar: BEAT * 4, beat: BEAT }}>
        <Roll
          key={recorded ? "print" : "pattern"}
          label={tr("Notas de ") + tr(names[focus])}
          view={view}
          notes={shown}
          low={low}
          high={high}
          row={drums ? 26 : 20}
          height={drums ? 210 : 300}
          grid={grid * BEAT}
          chosen={chosen}
          onChoose={pick}
          onNotes={write}
          name={() => "nota" + Date.now() + Math.random()}
          length={length ?? grid * BEAT}
          onLength={stretch}
          onHear={(n, force) => {
            if (force) player.start().audition(focus, drums ? n - 36 : n);
          }}
          now={now}
          others={ghosts}
          scale={drums ? undefined : scale}
          say={drums ? label : undefined}
          tone={channel(focus)}
        />
      </Counted.Provider>
      <p role="status" className="says">
        {info || status()}
      </p>
      {!recorded && (
        <div className="keys-row">
          <Turn
            label={tr("Compases para fijar")}
            options={lengths}
            value={bars}
            set={set}
          />
          <Key
            size="compact"
            onClick={() => apply(() => ({ print: freeze(p, bars) }))}
          >
            {tr("Fijar las cinco pistas")}
          </Key>
          {notes.length > 0 && track.mode !== "Loop" && (
            <Key
              size="compact"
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
            </Key>
          )}
        </div>
      )}
      <p className="says">
        {recorded
          ? tr("La cosecha conserva el ritmo original. El ajuste se aplica a los movimientos nuevos.")
          : drums
            ? "C2–G2 · " + instruments.map((n) => tr(n)).join(" · ")
            : tr("Aquí aparecen tus notas. Fija las cinco pistas para editar también las voces que genera el jardín. El patrón original queda guardado.")}
      </p>
    </div>
  );
}
