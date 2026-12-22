import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { Button } from "./kinu/parts";
import { empty, type Garden, type Take } from "./roots";
import type { Player } from "./player";
import { snapTake } from "./take";
import type { Patch } from "./music";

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
      setLabel(take.events.length + " acordes guardados");
    } else setLabel("Toma vacía · se conservó la anterior");
    setBusy(false);
    reset?.();
  }
  function start(layer = false) {
    reset?.();
    player.record(grid, layer ? t : undefined);
    setBusy(true);
    setLabel("Esperando el primer acorde");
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
            " comp.",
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
      title={busy ? "Guardar toma" : "Grabar acordes"}
    >
      {recordDock
        ? busy
          ? "■ Guardar"
          : "● Grabar"
        : busy
          ? "■ Guardar toma"
          : "● Grabar acordes"}
    </Button>
  );
  return (
    <section className="ka-rack takeStrip">
      <div className="takeControls">
        <b>
          Toma
          {t ? " · " + t.bars + " comp. · " + t.events.length + " acordes" : ""}
        </b>
        {reset && (recordDock ? createPortal(button, recordDock) : button)}
        {t && !busy && reset && (
          <Button
            disabled={tick < 0 || !g.useTake}
            title="Activa la toma y pulsa Tocar para sustituir solo las notas que interpretes"
            onClick={() => start(true)}
          >
            Sobregrabar
          </Button>
        )}
        {t && (
          <Button
            disabled={busy}
            aria-pressed={!!g.useTake}
            onClick={() => change({ garden: { ...g, useTake: !g.useTake } })}
          >
            {g.useTake ? "Toma activa" : "Usar toma"}
          </Button>
        )}
        <label>
          Ajuste
          <select
            className="ka-select"
            disabled={busy}
            aria-label="Cuantizar acordes"
            value={grid}
            onChange={(e) => snap(+e.target.value)}
          >
            <option value={0}>Libre</option>
            {[0.5, 1, 2, 4].map((d) => (
              <option key={d} value={d}>
                1/{16 / d}
              </option>
            ))}
          </select>
        </label>
        {t && !!grid && !busy && (
          <Button onClick={() => update(snapTake(t, grid))}>
            Ajustar toma
          </Button>
        )}
        <span role="status">
          {label ||
            (!t
              ? "El reloj comienza con tu primera nota."
              : g.useTake
                ? "Pulsa Tocar para escuchar."
                : "Suena la progresión por compases.")}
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
                data-root={chord.name[0]}
                title={chord.name + " · " + (len / 4).toFixed(2) + " pulsos"}
                aria-label={"Acorde " + (i + 1) + " " + chord.name}
                aria-pressed={selected === i}
                className={
                  "ka-block" +
                  (g.useTake && cursor >= at && cursor < at + len
                    ? " is-current"
                    : "")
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
            {selectedEvent.chord.name} · pulso{" "}
            {(selectedEvent.at / 4 + 1).toFixed(2)} ·{" "}
            {(selectedEvent.len / 4).toFixed(2)} pulsos
          </span>
          <Button
            onClick={() => {
              const events = t.events.filter((_, i) => i !== selected);
              update(events.length ? { ...t, events } : undefined);
            }}
          >
            Silenciar acorde
          </Button>
        </div>
      )}
    </section>
  );
}
