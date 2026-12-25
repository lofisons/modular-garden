// The Discman: a view that is the machine itself, in line. Its keys go in and
// its wheel turns. What moves in it is where the song is.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { FEEL } from "../core/body.ts";
import { click } from "../core/clock.ts";
import { clockOf, turned } from "../core/disc.ts";
import type { GlyphName } from "../core/glyphs.ts";
import { say } from "../core/words.ts";
import { usePaint } from "./Curves.tsx";
import { Disc, useTurning, type DiscProps, type Hand } from "./Disc.tsx";
import { Glyph } from "./Glyph.tsx";
import { Segment } from "./Segment.tsx";
import { useBody, useDrag, usePlace, usePress } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";

export type Song = { id: string | number; name: string; seconds: number };
export type MachineProps = {
  disc: Pick<DiscProps, "id" | "title" | "artist" | "picture">;
  /** The song's number in its disc. */
  number: number; seconds: number;
  now: LiveValue;
  /** How far its disc has turned, in seconds. Not where the song is: a disc goes on under a lifted arm, and does not jump when the song does. */
  turns?: LiveValue;
  hand?: Hand; playing: boolean;
  onPlay: (on: boolean) => void; onStop: () => void; onSeek: (seconds: number) => void;
  className?: string;
};
const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;
const box = (x: number, y: number, w: number, h: number, W: number, H: number): CSSProperties => ({ left: pct(x, W), top: pct(y, H), width: pct(w, W), height: pct(h, H) });

/** A round key seen from above: it goes in towards its middle. */
function Round({ icon, label, big, pressed, onClick, disabled }: { icon: GlyphName; label: string; big?: boolean; pressed?: boolean; onClick: () => void; disabled?: boolean }) {
  const node = useRef<HTMLButtonElement>(null), body = useBody(pressed ? 0.45 : 1, 0, (z) => node.current?.style.setProperty("--in", z.toFixed(3)));
  return <button ref={node} type="button" className="round-of" aria-label={label} title={label} aria-pressed={pressed} aria-disabled={disabled || undefined} data-key={icon} data-big={big || undefined} onClick={onClick} {...usePress(body, !disabled)}><span><Glyph name={icon} /></span></button>;
}
/** Where the song is, for the keyboard and a screen reader. */
export function Seeker({ now, seconds, onSeek, label = say("Lugar en la canción", "Place in the song") }: { now: LiveValue; seconds: number; onSeek: (s: number) => void; label?: string }) {
  const input = usePaint<number | null, HTMLInputElement>(now, (n, v) => { const s = String(Math.floor(v ?? 0)); if (n.value !== s) { n.value = s; n.setAttribute("aria-valuetext", `${clockOf(v ?? 0)} ${say("de", "of")} ${clockOf(seconds)}`); } });
  return <input ref={input} type="range" className="unseen" min={0} max={Math.floor(seconds)} defaultValue={0} aria-label={label} onChange={(e) => onSeek(Number(e.currentTarget.value))}
    onKeyDown={(e: KeyboardEvent) => { const by = ({ ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30 } as Record<string, number>)[e.key]; if (!by) return; e.preventDefault(); onSeek(clamp((now.getSnapshot() ?? 0) + (e.shiftKey ? Math.sign(by) : by), 0, seconds)); }} />;
}
const Num = ({ now, className }: { now: LiveValue; className?: string }) => <span className={className} ref={usePaint<number | null, HTMLSpanElement>(now, (n, v) => { const s = clockOf(v ?? 0); if (n.textContent !== s) n.textContent = s; })} />;
const ticks = (cx: number, cy: number, n: number, r: (i: number) => [number, number], from = 0) => Array.from({ length: n }, (_, i) => { const a = (Math.PI * 2 * i) / n + from, [p, q] = r(i); return `M${(cx + Math.cos(a) * p).toFixed(1)} ${(cy + Math.sin(a) * p).toFixed(1)}L${(cx + Math.cos(a) * q).toFixed(1)} ${(cy + Math.sin(a) * q).toFixed(1)}`; }).join("");
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

const LID = 200, WELL = 172, SIDE = 408, MID = SIDE / 2;
const BODY = circle(MID, MID, LID), MARKS = circle(MID, MID, LID - 7) + circle(MID, MID, WELL + 6) + ticks(MID, MID, 48, (i) => (i % 12 ? [LID - 15, LID - 10] : [LID - 20, LID - 9]));
const well = (r: number) => box(MID - r, MID - r, r * 2, r * 2, SIDE, SIDE);

export type DiscmanProps = MachineProps & {
  song: string;
  onPrevious: () => void; onNext: () => void;
  volume: number; onVolume: (v: number) => void;
  shuffle: boolean; onShuffle: (on: boolean) => void; repeat: boolean; onRepeat: (on: boolean) => void; liked: boolean; onLike: (on: boolean) => void;
  /** What its screen can show under the song: its keys are these. */
  screens: readonly { value: string; label: string; show: ReactNode }[]; screen: string; onScreenChange: (value: string) => void;
  /** What is printed on its body. */
  model?: string; brand?: string;
};
/** A whole view that is one machine: its lid, its screen, its keys, and a wheel and a lock on its edge. */
export function Discman({ disc, song, number, seconds, now, turns = now, hand, playing, onPlay, onStop, onSeek, onPrevious, onNext, volume, onVolume, shuffle, onShuffle, repeat, onRepeat, liked, onLike, screens, screen, onScreenChange, model = "RK·02", brand, className }: DiscmanProps) {
  const [hold, setHold] = useState(false), [said, say] = useState<string | null>(null), timer = useRef(0), was = useRef(volume);
  const tell = (w: string) => { say(w); clearTimeout(timer.current); timer.current = window.setTimeout(() => say(null), 1100); };
  useEffect(() => { if (was.current !== volume) { was.current = volume; tell(`VOL ${Math.round(volume * 100)}`); } }, [volume]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // with Hold on, its keys do nothing, as the one in a pocket
  const free = (f: () => void) => () => (hold ? tell("HOLD") : f());
  const long = 2 * Math.PI * (LID - 3.5);
  const arc = usePaint<number | null, SVGCircleElement>(now, (n, v) => n.setAttribute("stroke-dasharray", `${(clamp((v ?? 0) / seconds) * long).toFixed(1)} ${long.toFixed(1)}`));
  const head = usePaint<number | null, HTMLSpanElement>(now, (n, v) => { n.style.transform = `rotate(${(clamp((v ?? 0) / seconds) * 360).toFixed(2)}deg)`; });
  const turning = useTurning(hold ? undefined : hand, () => 3.2, { onPress: free(() => onPlay(!playing)), back: () => { const s = now.getSnapshot() ?? 0; return () => onSeek(s); } });
  const lid = useDrag<HTMLDivElement>((e) => {
    if (hold) { tell("HOLD"); return null; }
    const b = e.currentTarget.getBoundingClientRect(), cx = b.x + b.width / 2, cy = b.y + b.height / 2, old = now.getSnapshot() ?? 0, n = e.currentTarget;
    if (Math.hypot(e.clientX - cx, e.clientY - cy) > b.width / 2) return null;
    let { clientX: x, clientY: y } = e, at = (turned(cx, cy, cx, cy - 1, x, y) + 1) % 1;
    n.dataset.held = ""; click(0.4); onSeek(at * seconds);
    return { move(m) { at = clamp(at + turned(cx, cy, x, y, m.clientX, m.clientY)); x = m.clientX; y = m.clientY; onSeek(at * seconds); }, end(off) { delete n.dataset.held; if (off) onSeek(old); } };
  });
  return (
    <div className={["discman", className].filter(Boolean).join(" ")} role="group" aria-label="Discman" data-hold={hold || undefined}>
      <span className="hinge-of" aria-hidden="true" />
      <div className="machine-of">
        <svg viewBox={`0 0 ${SIDE} ${SIDE}`} aria-hidden="true"><path d={BODY} /><path className="hair-of" d={MARKS} /><circle ref={arc} className="arc-of" cx={MID} cy={MID} r={LID - 3.5} transform={`rotate(-90 ${MID} ${MID})`} /></svg>
        <div className="lid-of" style={well(LID)} onPointerDown={lid}><Seeker now={now} seconds={seconds} onSeek={onSeek} /><span ref={head} className="lid-head"><i /></span></div>
        <div className="well-of" style={well(WELL)} onPointerDown={turning}><Disc {...disc} now={turns} hand={hand} />
          <svg className="spindle" viewBox="0 0 34 34" aria-hidden="true"><path d={circle(17, 17, 9) + [0, 1, 2].map((i) => circle(17 + Math.cos((i / 3) * 2 * Math.PI - Math.PI / 2) * 12.5, 17 + Math.sin((i / 3) * 2 * Math.PI - Math.PI / 2) * 12.5, 1.8)).join("")} /></svg></div>
      </div>
      <div className="front-of">
        <div className="printed-of"><span>{model}</span>{brand && <span className="hollow-of" lang="ja" aria-hidden="true">{brand}</span>}</div>
        <div className="lcd-of">
          <div className="lcd-top"><span>{String(number).padStart(2, "0")}</span><span className="lcd-says">{said}</span><Num now={now} /></div>
          <div className="lcd-song"><h2>{song}</h2><p>{disc.artist}, <span>{disc.title}</span></p></div>
          <div className="lcd-show">{screens.find((s) => s.value === screen)?.show}</div>
        </div>
        <Segment label="Pantalla" value={screen} onValueChange={(v) => free(() => onScreenChange(v))()} options={screens.map(({ value, label }) => ({ value, label }))} />
        <div className="keys-of">
          <Round icon="start" label="Anterior" onClick={free(onPrevious)} /><Round big icon={playing ? "pause" : "play"} label={playing ? "Pausar" : "Tocar"} onClick={free(() => onPlay(!playing))} /><Round icon="skip" label="Siguiente" onClick={free(onNext)} /><Round icon="stop" label="Parar" onClick={free(onStop)} />
          <Round icon="shuffle" label="Mezclar" pressed={shuffle} onClick={free(() => onShuffle(!shuffle))} /><Round icon="loop" label="Repetir" pressed={repeat} onClick={free(() => onRepeat(!repeat))} /><Round icon="heart" label="Me gusta" pressed={liked} onClick={free(() => onLike(!liked))} />
        </div>
      </div>
      <Thumbwheel value={volume} onChange={onVolume} />
      <button type="button" role="switch" aria-checked={hold} aria-label="Hold: bloquear las teclas" title="Hold" className="hold-of" onClick={() => { click(0.7); setHold(!hold); tell(hold ? "LIBRE" : "HOLD"); }}><span aria-hidden="true">HOLD</span><i /></button>
    </div>
  );
}

/** The volume's wheel, seen from above: only its rim comes out of the edge, and its ridges go by as it turns. */
function Thumbwheel({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const node = useRef<HTMLDivElement>(null), now = useRef(value); now.current = value;
  usePlace(value, (v) => node.current?.style.setProperty("--roll", `${(v * -130).toFixed(1)}px`), { feel: FEEL.travel });
  useEffect(() => { const n = node.current!, f = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); set.current(clamp(now.current - Math.sign(e.deltaY) * 0.04)); }; n.addEventListener("wheel", f, { passive: false }); return () => n.removeEventListener("wheel", f); }, []);
  const set = useRef(onChange); set.current = onChange;
  const down = useDrag<HTMLDivElement>((e) => { const was = now.current, n = e.currentTarget; let y = e.clientY, v = was; n.dataset.held = ""; n.focus({ preventScroll: true }); return { move(m) { v = clamp(v - ((m.clientY - y) / 130) * (m.shiftKey ? 0.2 : 1)); y = m.clientY; onChange(v); }, end(off) { delete n.dataset.held; if (off) onChange(was); } }; });
  const key = (e: KeyboardEvent) => { const by = ({ ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05, Home: -1, End: 1 } as Record<string, number>)[e.key]; if (by) { e.preventDefault(); onChange(clamp(value + by)); } };
  return <div ref={node} className="rim-of" role="slider" tabIndex={0} aria-label="Volumen" title="Volumen" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} onPointerDown={down} onKeyDown={key}><i /></div>;
}
