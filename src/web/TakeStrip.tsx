import { tr } from "../language";
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { Button } from "../components/lofisounds/react/ui/keys";
import { empty, type Garden, type Take } from "../roots";
import type { Player } from "../player";
import { snapTake } from "../take";
import type { Patch } from "../music";

type Props = {
  recordDock?: HTMLDivElement | null;
  player: Player;
  garden: Garden;
  tick: number;
  change: (e: Partial<Patch>) => void;
  reset?: () => void;
};
export function TakeStrip({
  recordDock,
  player,
  garden: g,
  tick,
  change,
  reset,
}: Props) {
  const [grid, snap] = useState(0);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, pick] = useState(-1);
  const t = g.take;
  const cursor = t ? tick % (16 * t.bars) : -1;
  function update(take: Take | undefined) {
    const latest = player.patch.garden ?? empty();
    change({ garden: { ...latest, take, useTake: !!take } });
    pick(-1);
  }
  function finish() {
    const take = player.finishRecording();
    if (take) {
      update(take);
      setLabel(take.events.length + tr(" acordes guardados"));
    } else setLabel(tr("Toma vacía · se conservó la anterior"));
    setBusy(false);
    reset?.();
  }
  function start(layer = false) {
    reset?.();
    player.record(grid, layer ? t : undefined);
    setBusy(true);
    setLabel(tr("Esperando el primer acorde"));
  }
  useEffect(() => {
    if (!busy) return;
    const id = window.setInterval(() => {
      const r = player.recorder,
        now = player.ctx?.currentTime ?? 0;
      if (!r) {
        setBusy(false);
        return;
      }
      if (r.full(now)) finish();
      else if (!r.ready)
        setLabel(
          "● " +
            (1 + Math.floor(r.position(now) / 16)) +
            " / " +
            r.limit / 16 +
            tr(" comp."),
        );
    }, 90);
    return () => clearInterval(id);
  }, [busy, player, change]);
  if (!t && !reset) return null;
  const selectedEvent = t?.events[selected];
  const button = (
    <Button
      aria-pressed={busy}
      onClick={() => (busy ? finish() : start())}
      title={busy ? tr("Guardar toma") : tr("Grabar acordes")}
    >
      {recordDock
        ? busy
          ? tr("■ Guardar")
          : tr("● Grabar")
        : busy
          ? tr("■ Guardar toma")
          : tr("● Grabar acordes")}
    </Button>
  );
  return (
    <section className="takeStrip">
      <div className="takeControls">
        <b>
          {tr("TOMA ·")}{" "}
          {t ? t.bars +
              tr(" comp. · ", t.bars === 1 ? "bar ·" : "bars ·") +
              t.events.length +
              tr(" acordes", t.events.length === 1 ? "chord" : "chords") : "Bloom"}
        </b>
        {reset && (recordDock ? createPortal(button, recordDock) : button)}
        {t && !busy && reset && (
          <Button
            disabled={tick < 0 || !g.useTake}
            title={tr("Activa la toma y pulsa Tocar para sustituir solo las notas que interpretes")}
            onClick={() => start(true)}
          >
            {tr("Sobregrabar")}
          </Button>
        )}
        {t && (
          <Button
            disabled={busy}
            aria-pressed={!!g.useTake}
            onClick={() => change({ garden: { ...g, useTake: !g.useTake } })}
          >
            {g.useTake ? tr("Toma activa") : tr("Usar toma")}
          </Button>
        )}
        <label>
          {tr("Ajuste")}
          <select
            disabled={busy}
            aria-label={tr("Cuantizar acordes")}
            value={grid}
            onChange={(e) => snap(+e.target.value)}
          >
            <option value={0}>{tr("Libre")}</option>
            {[0.5, 1, 2, 4].map((d) => (
              <option key={d} value={d}>
                1/{16 / d}
              </option>
            ))}
          </select>
        </label>
        {t && !!grid && !busy && (
          <Button onClick={() => update(snapTake(t, grid))}>
            {tr("Ajustar toma")}
          </Button>
        )}
        <span role="status">
          {label ||
            (!t
              ? tr("El reloj comienza con tu primera nota.")
              : g.useTake
                ? tr("Pulsa Tocar para escuchar.")
                : tr("Suena la progresión por compases."))}
        </span>
      </div>
      {t && (
        <div className="tapeScroll">
          <div
            className="chordTape"
            style={{ minWidth: Math.max(t.bars * 96, 240) }}
          >
            {Array.from({ length: t.bars }, (_, i) => (
              <i key={i} style={{ left: (i * 100) / t.bars + "%" }}>
                {i + 1}
              </i>
            ))}
            {t.events.map(({ at, len, chord }, i) => (
              <button
                key={i}
                title={chord.name + " · " + (len / 4).toFixed(2) + tr(" pulsos")}
                aria-label={tr("Acorde ") + (i + 1) + " " + chord.name}
                aria-pressed={selected === i}
                className={
                  g.useTake && cursor >= at && cursor < at + len
                    ? "sounding"
                    : ""
                }
                style={{
                  left: (at * 100) / (t.bars * 16) + "%",
                  width: (len * 100) / (t.bars * 16) + "%",
                }}
                disabled={busy}
                onClick={() => {
                  pick(i === selected ? -1 : i);
                  player.start().preview(chord);
                }}
              >
                {chord.name}
              </button>
            ))}
            {cursor >= 0 && g.useTake && (
              <em style={{ left: (cursor * 100) / (t.bars * 16) + "%" }} />
            )}
          </div>
        </div>
      )}
      {t && selectedEvent && !busy && (
        <div className="takeControls">
          <span>
            {selectedEvent.chord.name} {tr("· pulso")}{" "}
            {(selectedEvent.at / 4 + 1).toFixed(2)} ·{" "}
            {(selectedEvent.len / 4).toFixed(2)} {tr("pulsos")}
          </span>
          <Button
            onClick={() => {
              const events = t.events.filter((_, i) => i !== selected);
              update(events.length ? { ...t, events } : undefined);
            }}
          >
            {tr("Silenciar acorde")}
          </Button>
        </div>
      )}
    </section>
  );
}
