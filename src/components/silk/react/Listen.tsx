// Round what is playing: its words, what comes next, the bar that is always
// there, and the shape of its sound.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { FEEL, Register } from "../core/body.ts";
import { click, motion, sleep, wake } from "../core/clock.ts";
import { clockOf, lineAt, wordsAt, type Sung } from "../core/disc.ts";
import { say } from "../core/words.ts";
import { room } from "../core/meter.ts";
import { usePaint, type Source } from "./Curves.tsx";
import { Disc, type DiscProps } from "./Disc.tsx";
import { Glyph } from "./Glyph.tsx";
import { Key } from "./Key.tsx";
import { Seeker, type Song } from "./Machines.tsx";
import { useBody, useDrag, usePlace } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";

/** Words with their second are sung; without it they are only read; none, it says so. */
export type LyricsProps = { lines: readonly Sung[] | string | "instrumental" | null; seconds: number; now: LiveValue; onSeek: (s: number) => void; className?: string };
export function Lyrics({ lines, seconds, now, onSeek, className }: LyricsProps) {
  const box = useRef<HTMLDivElement>(null), [away, setAway] = useState(false), sung = Array.isArray(lines) ? (lines as Sung[]) : null, scroll = useRef<{ r: Register; paint: () => void } | null>(null), looking = useRef(0), gone = useRef(false);
  const words = sung?.map((l) => l.text.split(" "));
  const state = useRef({ line: -2, said: -1 });
  const follow = (line: number, at_once = false) => {
    const n = box.current!, l = n.children[Math.max(0, line)] as HTMLElement | undefined;
    if (!l || gone.current) return;
    const to = l.offsetTop + l.offsetHeight / 2 - n.clientHeight / 2;
    scroll.current ??= (() => { const r = new Register(n.scrollTop, FEEL.travel); return { r, paint: () => void (n.scrollTop = r.at) }; })();
    const { r, paint } = scroll.current;
    if (at_once || motion.still) { r.snap(to); paint(); } else { if (r.resting) r.snap(n.scrollTop); r.follow(to); wake(r, paint); }
  };
  useLayoutEffect(() => {
    if (!sung) return;
    state.current = { line: -2, said: -1 };
    const put = () => {
      const t = now.getSnapshot() ?? 0, line = lineAt(sung, t), s = state.current, all = box.current!.children;
      if (line !== s.line) { [...all].forEach((n, i) => { n.toggleAttribute("data-sung", i === line); n.toggleAttribute("data-past", i < line); }); follow(line, s.line === -2); s.line = line; s.said = -1; }
      if (line < 0) return;
      const end = Math.min(sung[line + 1]?.at ?? seconds, sung[line].at + 6), said = wordsAt(words![line], (t - sung[line].at) / Math.max(0.5, (end - sung[line].at) * 0.86));
      if (said !== s.said) { s.said = said; [...all[line].children].forEach((w, i) => w.toggleAttribute("data-said", i < said)); }
    };
    gone.current = false; setAway(false); put();
    return now.subscribe(put);
  }, [lines, now, seconds]);
  const home = () => { gone.current = false; clearTimeout(looking.current); setAway(false); follow(state.current.line); };
  // a hand that looks for another line has the page; it comes back by itself
  const look = () => { if (!sung) return; if (scroll.current) sleep(scroll.current.r); gone.current = true; setAway(true); clearTimeout(looking.current); looking.current = window.setTimeout(home, 4000); };
  useEffect(() => () => { clearTimeout(looking.current); if (scroll.current) sleep(scroll.current.r); }, []);
  if (!sung) return <div className={`verse-of still-of ${className ?? ""}`}>{lines === "instrumental" ? <p className="verse-none"><Glyph name="wave" />Instrumental</p> : lines ? <p className="verse-read">{lines as string}</p> : <p className="verse-none">Esta canción no tiene letra.</p>}</div>;
  return (
    <div className={`verse-of ${className ?? ""}`}>
      <div ref={box} className="verse-lines" role="group" aria-label="Letra" onWheel={look} onPointerDown={(e) => { if (e.pointerType !== "mouse") look(); }} onKeyDown={(e) => { const by = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[e.key]; if (by) { e.preventDefault(); const all = [...box.current!.children] as HTMLElement[]; all[clamp(all.indexOf(document.activeElement as HTMLElement) + by, 0, all.length - 1)].focus(); } }}>
        {sung.map((l, i) => <button key={i} type="button" onClick={() => { click(0.4); onSeek(l.at); home(); }}>{words![i].map((w, k) => <span key={k}>{w} </span>)}</button>)}
      </div>
      {away && <Key className="verse-home" size="compact" onClick={home}>Volver</Key>}
    </div>
  );
}

const ROW = 52;
export type QueueProps = { label: string; songs: readonly (Song & { aside?: ReactNode })[]; /** The one that sounds. */ current?: Song["id"] | null; playing?: boolean; chosen?: Song["id"] | null; onChoose?: (id: Song["id"] | null) => void; onPlay?: (id: Song["id"]) => void; onMove?: (from: number, to: number) => void; onRemove?: (id: Song["id"]) => void; empty?: ReactNode; locked?: boolean };
/** Songs in their order. A row is carried by its number, as an effect in its chain is. */
export function Queue({ label, songs, current, playing, chosen, onChoose, onPlay, onMove, onRemove, empty, locked }: QueueProps) {
  const [carry, setCarry] = useState<{ id: Song["id"]; from: number; at: number; to: number } | null>(null), count = songs.length;
  const move = (from: number, to: number) => { if (to === from || to < 0 || to >= count) return; click(0.8); onMove?.(from, to); };
  if (!count) return <div className="chain empty">{empty}</div>;
  return (
    <ol className="queue-of" aria-label={label} style={{ height: count * ROW }} onPointerLeave={() => onChoose?.(null)}>
      {songs.map((s, i) => <QueueRow key={s.id} song={s} number={i + 1} count={count} current={s.id === current} playing={playing} chosen={s.id === chosen} at={carry ? (carry.id === s.id ? carry.at : room(i, carry.from, carry.to)) : i} held={carry?.id === s.id} fixed={!onMove || locked}
        onOver={() => onChoose?.(s.id)} onPlay={onPlay && (() => onPlay(s.id))} onRemove={onRemove && !locked ? () => onRemove(s.id) : undefined} onStep={(by) => move(i, i + by)}
        grab={(y) => { let to = i; setCarry({ id: s.id, from: i, at: i, to }); return { move(e) { const dy = (e.clientY - y) / ROW, next = clamp(i + Math.round(dy), 0, count - 1); if (next !== to) click(0.5); to = next; setCarry({ id: s.id, from: i, at: clamp(i + dy, -0.3, count - 0.7), to }); }, end(back) { setCarry(null); if (!back) move(i, to); } }; }} />)}
    </ol>
  );
}
function QueueRow({ song, number, count, current, playing, chosen, at, held, fixed, onOver, onPlay, onRemove, onStep, grab }: { song: Song & { aside?: ReactNode }; number: number; count: number; current: boolean; playing?: boolean; chosen: boolean; at: number; held: boolean; fixed?: boolean; onOver: () => void; onPlay?: () => void; onRemove?: () => void; onStep: (by: number) => void; grab: (y: number) => { move: (e: globalThis.PointerEvent) => void; end: (back: boolean) => void } }) {
  const node = useRef<HTMLLIElement>(null), body = useBody(0, 0, (z) => node.current?.style.setProperty("--z", z.toFixed(3)));
  usePlace(at, (p) => { if (node.current) node.current.style.transform = `translateY(${(p * ROW).toFixed(2)}px)`; }, { feel: FEEL.travel, held });
  useLayoutEffect(() => body.stand(held ? 7 : 0), [held, body]);
  const down = useDrag<HTMLButtonElement>((e) => (count > 1 ? grab(e.clientY) : null)), sign = current ? <Glyph name={playing ? "sound" : "pause"} /> : String(number).padStart(2, "0");
  const key = (e: KeyboardEvent) => { if (!fixed && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); onStep(e.key === "ArrowUp" ? -1 : 1); } };
  const name = <><b>{song.name}</b>{song.aside && <span>{song.aside}</span>}</>;
  return (
    <li ref={node} className="queued" data-current={current || undefined} data-chosen={chosen || undefined} data-carried={held || undefined} aria-current={current || undefined} onKeyDown={key} onPointerEnter={onOver} onFocus={onOver}>
      <div className="queued-face">
        {fixed ? <span className="queued-n">{sign}</span> : <button type="button" className="queued-n" aria-label={say(`Mover ${song.name}, puesto ${number} de ${count}`, `Move ${song.name}, place ${number} of ${count}`)} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" onPointerDown={(e) => { e.currentTarget.focus({ preventScroll: true }); down(e); }}>{sign}</button>}
        {onPlay ? <button type="button" className="queued-name" onClick={onPlay}>{name}</button> : <div className="queued-name">{name}</div>}
        <span className="queued-long">{clockOf(song.seconds)}</span>
        {onRemove && <button type="button" className="queued-drop" aria-label={say(`Quitar ${song.name}`, `Remove ${song.name}`)} onClick={onRemove}><Glyph name="close" /></button>}
      </div>
    </li>
  );
}

/** The song as a line. It is where the finger is; Escape takes it back. */
export function SongLine({ now, seconds, onSeek, marks }: { now: LiveValue; seconds: number; onSeek: (s: number) => void; /** Where its parts begin, or the songs of a session. */ marks?: readonly number[] }) {
  const line = usePaint<number | null, HTMLDivElement>(now, (n, v) => n.style.setProperty("--at", clamp((v ?? 0) / (seconds || 1)).toFixed(5)));
  const says = usePaint<number | null, HTMLSpanElement>(now, (n, v) => { const s = clockOf(v ?? 0); if (n.textContent !== s) n.textContent = s; });
  const down = useDrag<HTMLDivElement>((e) => {
    const n = e.currentTarget, b = n.getBoundingClientRect(), was = now.getSnapshot() ?? 0, put = (x: number) => onSeek(clamp((x - b.x) / b.width) * seconds);
    n.dataset.held = ""; click(0.4); put(e.clientX);
    return { move: (m) => put(m.clientX), end(back) { delete n.dataset.held; if (back) onSeek(was); } };
  });
  return <div className="song-line"><span ref={says} className="count-of" /><div ref={line} className="song-rail" onPointerDown={down}><Seeker now={now} seconds={seconds} onSeek={onSeek} label={say("Tiempo", "Time")} />{marks?.map((m) => m > 0 && m < seconds && <em key={m} style={{ left: `${(m / seconds) * 100}%` }} />)}<i /><b /></div><span className="count-of">{clockOf(seconds)}</span></div>;
}

export type PlayerBarProps = { disc: Pick<DiscProps, "id" | "title" | "artist" | "picture">; song: Song; now: LiveValue; turns?: LiveValue; playing: boolean; onPlay: (on: boolean) => void; onPrevious: () => void; onNext: () => void; onSeek: (s: number) => void; shuffle: boolean; onShuffle: (on: boolean) => void; repeat: boolean; onRepeat: (on: boolean) => void; liked: boolean; onLike: (on: boolean) => void; volume: number; onVolume: (v: number) => void; onOpen?: () => void };
export function PlayerBar({ disc, song, now, turns = now, playing, onPlay, onPrevious, onNext, onSeek, shuffle, onShuffle, repeat, onRepeat, liked, onLike, volume, onVolume, onOpen }: PlayerBarProps) {
  return (
    <div className="playbar" role="group" aria-label="Lo que suena">
      <button type="button" className="bar-song" onClick={onOpen} aria-label={`${song.name}, de ${disc.title}. Ver el disco`}><Disc {...disc} now={turns} size={48} /><span><b>{song.name}</b><span>{disc.title}</span></span></button>
      <div className="bar-keys"><Key icon="start" aria-label="Canción anterior" onClick={onPrevious} /><Key voice="primary" icon={playing ? "pause" : "play"} aria-label={playing ? "Pausar la canción" : "Tocar la canción"} onClick={() => onPlay(!playing)} /><Key icon="skip" aria-label="Canción siguiente" onClick={onNext} /></div>
      <SongLine now={now} seconds={song.seconds} onSeek={onSeek} />
      <div className="bar-more"><Key voice="quiet" icon="shuffle" aria-label="Mezclar" pressed={shuffle} onClick={() => onShuffle(!shuffle)} /><Key voice="quiet" icon="loop" aria-label="Repetir" pressed={repeat} onClick={() => onRepeat(!repeat)} /><Key voice="quiet" icon="heart" aria-label="Me gusta" pressed={liked} onClick={() => onLike(!liked)} /></div>
      <VolumeLine value={volume} onChange={onVolume} />
    </div>
  );
}
function VolumeLine({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const kept = useRef(0.8), rail = useRef<HTMLDivElement>(null);
  if (value > 0) kept.current = value;
  usePlace(value, (v) => rail.current?.style.setProperty("--at", clamp(v).toFixed(4)), { feel: FEEL.travel, held: true });
  const down = useDrag<HTMLDivElement>((e) => { const n = e.currentTarget, b = n.getBoundingClientRect(), was = value, put = (x: number) => onChange(clamp((x - b.x) / b.width)); n.dataset.held = ""; n.focus({ preventScroll: true }); put(e.clientX); return { move: (m) => put(m.clientX), end(back) { delete n.dataset.held; if (back) onChange(was); } }; });
  return <div className="bar-volume"><Key voice="quiet" icon={value ? "sound" : "mute"} aria-label={value ? "Silenciar" : "Quitar el silencio"} onClick={() => onChange(value ? 0 : kept.current)} /><div ref={rail} className="song-rail" role="slider" tabIndex={0} aria-label="Volumen general" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} onPointerDown={down} onKeyDown={(e) => { const by = ({ ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05, Home: -1, End: 1 } as Record<string, number>)[e.key]; if (by) { e.preventDefault(); onChange(clamp(value + by)); } }}><i /><b /></div></div>;
}

/** Two channels of the same moment. */
export type Heard = { left: Float32Array; right: Float32Array } | null;
/** The sound as a line, or one ear against the other. A press changes it. */
export function Scope({ label, source, mode, onModeChange, className }: { label: string; source: Source<Heard>; mode: "onda" | "xy"; onModeChange?: (m: "onda" | "xy") => void; className?: string }) {
  const g = usePaint<Heard, SVGGElement>(source, (n, v) => {
    const w = 400, h = 160; let d = mode === "xy" ? "" : `M0 ${h / 2}H${w}`;
    if (v?.left.length) { const N = v.left.length; d = ""; for (let i = 0; i < N; i++) { const l = v.left[i], r = v.right[i]; const [x, y] = mode === "xy" ? [w / 2 + (r - l) * h * 0.8, h / 2 - (l + r) * h * 0.4] : [(i / (N - 1)) * w, h / 2 - clamp((l + r) / 2, -1, 1) * h * 0.46]; d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; } }
    for (const p of n.children) p.setAttribute("d", d);
  });
  return (
    <button type="button" className={className ? `scope-of ${className}` : "scope-of"} aria-label={`${label}, ${mode === "xy" ? say("un oído contra el otro", "one ear against the other") : say("onda", "wave")}`} onClick={() => { click(0.5); onModeChange?.(mode === "xy" ? "onda" : "xy"); }}>
      <svg viewBox="0 0 400 160" preserveAspectRatio={mode === "xy" ? "xMidYMid meet" : "none"} aria-hidden="true"><g ref={g}><path className="again-of" transform="translate(3 3)" vectorEffect="non-scaling-stroke" /><path vectorEffect="non-scaling-stroke" /></g></svg>
      <span className="scope-word">{mode === "xy" ? "XY" : say("Onda", "Wave")}</span>
    </button>
  );
}
