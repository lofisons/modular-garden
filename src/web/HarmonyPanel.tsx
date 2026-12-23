import { tr } from "../language";
import { useEffect, useState } from "react";
import type { Player } from "../player";
import { note } from "../engine";
import {
  chordAt,
  gainFor,
  names,
  type Garden,
  type Track,
  type Chord,
} from "../roots";
import { modesFor } from "../harmony";

type Props = {
  garden: Garden;
  player: Player;
  tick: number;
  chord?: Chord;
  save: (garden: Garden) => void;
};
export function HarmonyPanel({ garden: g, player, tick, chord, save }: Props) {
  const [voices, display] = useState<string[]>([]);
  const enabled = !!g.ensemble;
  const active = enabled && (!!chord || tick >= 0);
  const source = chord ?? (tick >= 0 ? chordAt(g, tick) : undefined);
  useEffect(() => {
    if (!active) {
      display([]);
      return;
    }
    let last = "";
    function sample() {
      const next =
        player.engine?.monitorParts().map((part) => part.map(note).join(" ")) ??
        [];
      const key = next.join("/");
      if (key !== last) {
        last = key;
        display(next);
      }
    }
    sample();
    const timer = window.setInterval(sample, 45);
    return () => window.clearInterval(timer);
  }, [active, player]);
  function edit(id: number, partial: Partial<Track>) {
    save({
      ...g,
      tracks: g.tracks.map((t, i) => (i === id ? { ...t, ...partial } : t)),
    });
  }
  return (
    <section className="shared">
      <div className="caption">
        <b>{tr("05 / ARMONÍA COMPARTIDA")}</b>
        <button
          aria-pressed={enabled}
          onClick={() => save({ ...g, ensemble: !enabled })}
        >
          {enabled ? tr("● Ensamble") : tr("Conectar ensamble")}
        </button>
      </div>
      {enabled && (
        <>
          <div className="busName">
            {chord ? "BLOOM" : tick >= 0 ? tr("JARDÍN") : "BLOOM"} ·{" "}
            {source?.name ?? (tick >= 0 ? tr("SEMILLA") : tr("TOCA UNA TECLA"))}
          </div>
          <div className="routesLive">
            {[1, 2, 0, 4].map((id) => {
              const t = g.tracks[id],
                muted = !gainFor(g, id);
              const linked = t.mode !== "Manual" && t.mode !== "Loop";
              return (
                <div
                  key={id}
                  data-linked={linked}
                  data-playing={!!voices[id] && !muted}
                >
                  <div className="routeLabel">
                    <b>{tr(names[id])}</b>
                    <select
                      aria-label={tr("Modo ") + tr(names[id])}
                      value={t.mode}
                      onChange={(e) =>
                        edit(id, { mode: e.target.value as Track["mode"] })
                      }
                    >
                      {modesFor(id).map((mode) => (
                        <option key={mode}>{mode}</option>
                      ))}
                    </select>
                  </div>
                  <output>
                    {muted
                      ? tr("Silenciado")
                      : !linked
                        ? t.mode === "Loop"
                          ? tr("Patrón propio")
                          : tr("Desconectado")
                        : voices[id] || "—"}
                  </output>
                </div>
              );
            })}
          </div>
          {g.tracks[0].mode === "Arp" ? (
            <div className="arpBar">
              <b>ARP</b>
              {(["↑", "↓", "↕"] as const).map((d, i) => (
                <button
                  key={d}
                  aria-label={[tr("Ascendente"), tr("Descendente"), tr("Ida y vuelta")][i]}
                  aria-pressed={(g.arp ?? "↑") === d}
                  onClick={() => save({ ...g, arp: d })}
                >
                  {d}
                </button>
              ))}
              {[4, 2, 1].map((d) => (
                <button
                  key={d}
                  aria-pressed={g.tracks[0].division === d}
                  onClick={() => edit(0, { division: d })}
                >
                  1/{16 / d}
                </button>
              ))}
            </div>
          ) : (
            <p>
              {tr("Follow sigue el acorde · Grow varía sus notas · Elige Arp en Lead para arpegiar")}
            </p>
          )}
        </>
      )}
    </section>
  );
}
