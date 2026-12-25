import { tr } from "../language";
import { useState } from "react";
import { Flora, Scope } from "../components/silk/react";
import type { Player } from "../player";
import type { Chord } from "../roots";
import { useMaster } from "./parts";

/** The figure of what sounds. Touched, it is the chord as a rosette. */
export function Monitor({
  player,
  chord,
  wave = false,
}: {
  player: Player;
  chord?: Chord | null;
  /** With the wave of the master under it. */
  wave?: boolean;
}) {
  const { loud, wave: source } = useMaster(player);
  const [kind, turn] = useState<"flor" | "roseta">("flor");
  const [mode, look] = useState<"onda" | "xy">("onda");
  const root = chord?.notes.length ? Math.min(...chord.notes) : 0;
  const shape = chord?.notes.length
    ? chord.notes.map((n) => n - root)
    : [0, 3, 7, 10];
  return (
    <div className="monitor-of" data-wave={wave || undefined}>
      <Flora
        label={tr("Flor modulada por el nivel de salida y las notas del acorde")}
        kind={kind}
        shape={shape}
        level={loud}
        onPress={() => turn(kind === "flor" ? "roseta" : "flor")}
      />
      {wave && (
        <Scope
          label={tr("Máster")}
          source={source}
          mode={mode}
          onModeChange={look}
        />
      )}
    </div>
  );
}
