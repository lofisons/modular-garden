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
import { Segment } from "../components/silk/react";
import { tone, Turn } from "./parts";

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
  const arp = g.arp ?? "↑";
  if (!enabled)
    return (
      <p className="says">
        {tr("Conecta el ensamble y las demás pistas acompañan lo que tocas.")}
      </p>
    );
  return (
    <div className="shared">
      <div className="busName says">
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
              style={tone(id)}
            >
              <Turn
                label={tr("Modo ") + tr(names[id])}
                options={modesFor(id)}
                value={t.mode}
                width={88}
                set={(mode) => edit(id, { mode })}
              />
              <b>{tr(names[id])}</b>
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
        <div className="keys-row">
          <b className="legend">ARP</b>
          <Segment
            label={tr("Dirección del arpegio")}
            options={[
              { value: "↑", label: "↑" },
              { value: "↓", label: "↓" },
              { value: "↕", label: "↕" },
            ]}
            value={arp}
            onValueChange={(arp) => save({ ...g, arp })}
          />
          <Segment
            label={tr("Velocidad del arpegio")}
            options={["4", "2", "1"].map((d) => ({
              value: d,
              label: "1/" + 16 / +d,
            }))}
            value={String(g.tracks[0].division)}
            onValueChange={(d) => edit(0, { division: +d })}
          />
        </div>
      ) : (
        <p className="says">
          {tr("Follow sigue el acorde · Grow varía sus notas · Elige Arp en Lead para arpegiar")}
        </p>
      )}
    </div>
  );
}
