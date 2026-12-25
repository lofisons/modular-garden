// A tuner. The name of the string is printed in two inks, and the second is as
// far from its place as the string is from its pitch: in tune, there is one.
// Under it a strobe drifts, slower and slower, until it stands still.
import { useEffect, useMemo, useRef, useState } from "react";
import { FEEL, Register } from "../core/body.ts";
import { click, sleep, wake, motion } from "../core/clock.ts";
import { pitchName, octaveOf } from "../core/harmony.ts";
import { against } from "../core/tuner.ts";
import type { LiveValue } from "./value.ts";

export type TunerProps = {
  label: string;
  /** What is heard, in Hz; null while nothing is. */
  heard: LiveValue;
  /** The open strings, the lowest first. */
  strings: readonly number[];
  a4?: number;
  /** The only string it listens for; null and it takes the nearest. */
  locked?: number | null;
  onLock?: (string: number | null) => void;
  className?: string;
};
export function Tuner({ label, heard, strings, a4 = 440, locked = null, onLock, className }: TunerProps) {
  const [seen, setSeen] = useState<{ string: number; exact: boolean; way: -1 | 0 | 1 } | null>(null), root = useRef<HTMLDivElement>(null), figure = useRef<HTMLSpanElement>(null), hz = useRef<HTMLSpanElement>(null), rows = useRef<(HTMLElement | null)[]>([]);
  const needle = useMemo(() => new Register(0, FEEL.travel), []);
  const drift = useMemo(() => ({ at: 0, cents: 0, on: false, get resting() { return !this.on || !this.cents; }, settle() { this.at = this.cents / 50; }, step(dt: number) { this.at += (this.cents / 50) * dt * 1.5; } }), []);
  const latest = useRef({ strings, a4, locked });
  latest.current = { strings, a4, locked };
  useEffect(() => {
    let was: typeof seen = null, shown: number | null = null, last = 0;
    const put = () => { const c = needle.at; root.current?.style.setProperty("--off", (Math.abs(c) < 0.05 ? 0 : Math.max(-50, Math.min(50, c)) / 50).toFixed(4)); };
    const spin = () => rows.current.forEach((n, i) => { if (n) n.style.transform = `translateX(${(((((drift.at * 2 ** i) / 2) % 1) - 1) * 48).toFixed(2)}px)`; });
    const hear = () => {
      const v = heard.getSnapshot(), now = performance.now();
      if (v == null) { if (shown != null && now - last > 900) { shown = null; was = null; setSeen(null); drift.on = false; } return; }
      last = now;
      // a string wavers: what is shown leans to it, and jumps when the note is another
      shown = shown == null || Math.abs(Math.log2(v / shown)) > 0.03 ? v : shown * (v / shown) ** 0.3;
      const { string, cents, exact } = against(shown, latest.current.strings, latest.current), inside = exact || (was?.exact && was.string === string && Math.abs(cents) < 5), near = inside ? 0 : cents, way = inside ? 0 : cents < 0 ? -1 : 1;
      if (was?.string !== string) needle.snap(near); else needle.follow(near);
      wake(needle, put); put();
      drift.cents = near; drift.on = true;
      wake(drift, spin); if (motion.still) spin();
      if (figure.current) figure.current.textContent = inside ? "0" : `${cents < 0 ? "−" : "+"}${Math.min(999, Math.abs(Math.round(cents)))}`;
      if (hz.current) hz.current.textContent = `${shown.toFixed(1).replace(".", ",")} Hz`;
      if (was?.string !== string || was.exact !== inside || was.way !== way) { if (inside && !was?.exact) click(1); setSeen((was = { string, exact: !!inside, way })); }
    };
    hear();
    const off = heard.subscribe(hear), quiet = setInterval(hear, 300);
    return () => { off(); clearInterval(quiet); sleep(needle); sleep(drift); };
  }, [heard, needle, drift]);
  const midi = seen ? strings[seen.string] : null, says = !seen ? "Toca una cuerda" : seen.exact ? "Afinada" : seen.way < 0 ? "Súbela" : "Bájala";
  return (
    <div ref={root} className={className ? `tuner-of ${className}` : "tuner-of"} role="group" aria-label={label} data-heard={seen ? "" : undefined} data-exact={seen?.exact ? "" : undefined}>
      <div className="tuner-note" aria-hidden="true">{(() => { const name = midi == null ? "–" : pitchName(midi); return <><b className="second">{name}</b><b>{name}</b>{midi != null && <i>{octaveOf(midi)}</i>}</>; })()}</div>
      <div className="tuner-says"><strong role="status">{says}</strong><span className="tuner-cents"><span ref={figure} />{seen && " ¢"}</span><span ref={hz} className="tuner-hz" /></div>
      <div className="strobe-of" aria-hidden="true">{[0, 1, 2].map((i) => <span key={i}><i ref={(n) => { rows.current[i] = n; }} style={{ "--every": `${48 / 2 ** i}px` } as never} /></span>)}</div>
      <div className="cents-of" aria-hidden="true">{[-50, -25, 0, 25, 50].map((c) => <span key={c} style={{ left: `${50 + c}%` }}>{c ? `${c < 0 ? "−" : "+"}${Math.abs(c)}` : "0"}</span>)}<i /></div>
      <div className="strings-of" role="group" aria-label="Cuerda">
        <button type="button" className="string-key" aria-pressed={locked == null} onClick={() => onLock?.(null)}>Auto</button>
        {strings.map((s, i) => <button key={i} type="button" className="string-key" aria-label={`Cuerda ${strings.length - i}, ${pitchName(s)}`} aria-pressed={locked === i} data-live={seen?.string === i ? (seen.exact ? "exact" : "") : undefined} onClick={() => onLock?.(locked === i ? null : i)}>{pitchName(s)}</button>)}
      </div>
    </div>
  );
}
