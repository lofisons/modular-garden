import { useEffect, useMemo } from "react";
import type { Player } from "./player";
import type { Rack } from "./engine";

/** A live level outside React, in dB. −120 is silence. */
export type LevelSource = {
  getSnapshot: () => { levels: readonly number[] };
  subscribe: (listener: () => void) => () => void;
};

function channel(stereo: boolean) {
  const current = { levels: stereo ? [-120, -120] : [-120] };
  const updates = new Set<() => void>();
  const source: LevelSource = {
    getSnapshot: () => current,
    subscribe(fn) {
      updates.add(fn);
      return () => updates.delete(fn);
    },
  };
  return {
    source,
    write(db: number[] | undefined, index: number) {
      for (let ch = 0; ch < current.levels.length; ch++)
        current.levels[ch] = db?.[index + ch] ?? -120;
      for (const notify of updates) notify();
    },
  };
}

// The audio context can start from a single key without a transport change.
// Read the active rack out of React, only while a meter is mounted.
export function useLevels(player: Player, position: "tracks" | "output") {
  const stereo = position === "output";
  const channels = useMemo(
    () => Array.from({ length: stereo ? 1 : 5 }, () => channel(stereo)),
    [stereo],
  );
  useEffect(() => {
    let rack: Rack | undefined;
    let taps: ReturnType<Rack["peakMeters"]> | undefined;
    let clock = 0;
    function close() {
      taps?.close();
      taps = undefined;
      rack = undefined;
    }
    function refresh() {
      window.clearTimeout(clock);
      const next =
        player.ctx?.state === "running" && !document.hidden
          ? player.engine
          : undefined;
      if (rack !== next) {
        close();
        rack = next;
        taps = rack?.peakMeters(stereo);
      }
      const data = taps?.read();
      channels.forEach((channel, i) => channel.write(data, i));
      if (!document.hidden) clock = window.setTimeout(refresh, rack ? 33 : 120);
    }
    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => {
      window.clearTimeout(clock);
      document.removeEventListener("visibilitychange", refresh);
      close();
    };
  }, [channels, player, stereo]);
  return channels.map((channel) => channel.source);
}
