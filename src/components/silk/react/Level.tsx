// `side` reads one channel; without it, the loudest.
// A level on lofisounds' curve, with its peak held a moment. It is the signal
// as it is: painted from its source, never eased and never through React.
import { useEffect, useRef } from "react";
import { levelShare } from "../../lofisounds/core/geometry";
import type { LevelSource } from "../../lofisounds/core/level";

export function Level({ source, side, hold = 850 }: { source: LevelSource; side?: number; hold?: number }) {
  const ink = useRef<HTMLElement>(null), peak = useRef<HTMLElement>(null);
  useEffect(() => {
    let top = 0, since = 0;
    const fill = ink.current!, p = peak.current!;
    const paint = () => {
      const all = source.getSnapshot().levels, s = levelShare(side == null ? Math.max(-120, ...all) : (all[side] ?? -120)), now = performance.now();
      if (s >= top || now - since > hold) { top = s; since = now; }
      fill.style.clipPath = `inset(${((1 - s) * 100).toFixed(1)}% 0 0)`;
      p.style.bottom = `calc(${(top * 100).toFixed(1)}% - ${top > 0.02 ? 1 : 2}px)`;
      p.style.visibility = top > 0.005 ? "" : "hidden";
      p.className = top > 0.9 ? "over" : "";
    };
    paint();
    return source.subscribe(paint);
  }, [source, side, hold]);
  return <div className="level" aria-hidden="true"><i ref={ink} /><b ref={peak} /></div>;
}
