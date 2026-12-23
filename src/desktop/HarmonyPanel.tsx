import { useEffect, useState } from "react";
import { Button, Segment, tone } from "./kinu/parts";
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
    <section className="ka-rack shared">
      <header className="ka-strip">
        <h2>Armonía compartida</h2>
        <Button
          size="sm"
          aria-pressed={enabled}
          onClick={() => save({ ...g, ensemble: !enabled })}
        >
          {enabled ? "● Ensamble" : "Conectar ensamble"}
        </Button>
      </header>
      {enabled && (
        <>
          <div className="busName">
            {chord ? "Bloom" : tick >= 0 ? "Jardín" : "Bloom"} ·{" "}
            {source?.name ?? (tick >= 0 ? "Semilla" : "toca una tecla")}
          </div>
          <div className="routesLive">
            {[1, 2, 0, 4].map((id) => {
              const t = g.tracks[id],
                muted = !gainFor(g, id);
              const linked = t.mode !== "Manual" && t.mode !== "Loop";
              return (
                <div
                  key={id}
                  style={tone(["peach", "ice", "lilac", "mint", "amber"][id])}
                  data-linked={linked}
                  data-playing={!!voices[id] && !muted}
                >
                  <div className="routeLabel">
                    <b>{names[id]}</b>
                    <select
                      className="ka-select"
                      aria-label={"Modo " + names[id]}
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
                      ? "Silenciado"
                      : !linked
                        ? t.mode === "Loop"
                          ? "Patrón propio"
                          : "Desconectado"
                        : voices[id] || "—"}
                  </output>
                </div>
              );
            })}
          </div>
          {g.tracks[0].mode === "Arp" ? (
            <div className="lf-row ka-segments arpBar">
              <b>ARP</b>
              {(["↑", "↓", "↕"] as const).map((d, i) => (
                <Segment
                  key={d}
                  aria-label={["Ascendente", "Descendente", "Ida y vuelta"][i]}
                  aria-pressed={(g.arp ?? "↑") === d}
                  onClick={() => save({ ...g, arp: d })}
                >
                  {d}
                </Segment>
              ))}
              {[4, 2, 1].map((d) => (
                <Segment
                  key={d}
                  aria-pressed={g.tracks[0].division === d}
                  onClick={() => edit(0, { division: d })}
                >
                  1/{16 / d}
                </Segment>
              ))}
            </div>
          ) : (
            <p>
              Follow sigue el acorde · Grow varía sus notas · Elige Arp en Lead
              para arpegiar
            </p>
          )}
        </>
      )}
    </section>
  );
}
