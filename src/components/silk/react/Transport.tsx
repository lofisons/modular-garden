// The keys that carry the time, and where it is.
import { useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import { clock, place } from "../core/time.ts";
import { Key } from "./Key.tsx";
import { Counted } from "./meter.ts";
import { numbers, Reel } from "./Reel.tsx";
import type { LiveValue } from "./value.ts";

/** Bar, beat and ticks, large, and the minutes under them. It writes itself. */
export function Position({ now, seconds, className }: { now: LiveValue; /** What a tick lasts. */ seconds: number; className?: string }) {
  const time = useContext(Counted), big = useRef<HTMLElement>(null), small = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const put = () => { const t = now.getSnapshot() ?? 0; big.current!.textContent = place(t, time); small.current!.textContent = clock(t * seconds); };
    put();
    return now.subscribe(put);
  }, [now, seconds, time]);
  return <div className={className ? `position ${className}` : "position"} role="group" aria-label="Posición"><strong ref={big} /><span ref={small} /></div>;
}

const TEMPOS = numbers(40, 240);
export type TransportProps = {
  playing: boolean;
  onPlay: (playing: boolean) => void;
  onStart: () => void;
  loop?: boolean;
  onLoop?: (on: boolean) => void;
  /** The clicks that count. */
  count?: boolean;
  onCount?: (on: boolean) => void;
  now: LiveValue;
  seconds: number;
  tempo: number;
  onTempoStart?: () => void;
  onTempo: (bpm: number) => void;
  /** What else is chosen by turning: the meter, the key. */
  children?: ReactNode;
  className?: string;
};
export function Transport({ playing, onPlay, onStart, loop, onLoop, count, onCount, now, seconds, tempo, onTempoStart, onTempo, children, className }: TransportProps) {
  return (
    <div className={className ? `transport ${className}` : "transport"} role="group" aria-label="Transporte">
      <div className="pair">
        <Key size="roomy" icon="start" aria-label="Al principio" onClick={onStart} />
        <Key size="roomy" voice="primary" icon={playing ? "stop" : "play"} onClick={() => onPlay(!playing)}>{playing ? "Parar" : "Tocar"}</Key>
        {onLoop && <Key size="roomy" icon="loop" aria-label="Bucle" pressed={loop} onClick={() => onLoop(!loop)} />}
        {onCount && <Key size="roomy" icon="metro" aria-label="Metrónomo" pressed={count} onClick={() => onCount(!count)} />}
      </div>
      <Position now={now} seconds={seconds} />
      <div className="reels"><Reel label="Tempo" write options={TEMPOS} value={tempo} onGestureStart={onTempoStart} onValueChange={onTempo} />{children}</div>
    </div>
  );
}
