// A recorder: what comes in, how loud, and the wave as it grows; and the takes
// it leaves. It hears before it keeps, so a level is right before the first
// note. The microphone, the clicks and the files are the host's.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Register, FEEL } from "../core/body.ts";
import { click, sleep, wake } from "../core/clock.ts";
import { PACE, peaksOf, type Recording } from "../core/recording.ts";
import { Glyph } from "./Glyph.tsx";
import { Key } from "./Key.tsx";
import { StereoMeter } from "./Meters.tsx";
import { useDrag } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";

const tenth = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${(Math.floor((s % 60) * 10) / 10).toFixed(1).padStart(4, "0")}`;
/** How much is in sight while something grows: enough for all of it, and it doubles on the way. */
export function useStretch(least: number, draw: () => void) {
  const made = useRef<{ r: Register; for: (length: number) => number } | null>(null), latest = useRef(draw);
  latest.current = draw;
  if (!made.current) {
    const r = new Register(1, FEEL.travel);
    let to = 1;
    made.current = { r, for(length) { let k = 1; while (length > least * k * 0.94) k *= 2; if (k !== to) { const back = k < to; to = k; if (back) { sleep(r); r.snap(k); } else { r.follow(k); wake(r, () => latest.current()); } } return least * r.at; } };
  }
  useEffect(() => () => sleep(made.current!.r), []);
  return made.current;
}

export type RecorderProps = {
  label: string;
  /** It is given what comes in. */
  from: Recording;
  /** `count`: the clicks before it begins. */
  state: "idle" | "count" | "recording";
  /** The beats that are left before it begins. */
  count?: LiveValue;
  /** From idle it asks to begin; from the others, to end. */
  onRecord: () => void;
  /** Nothing comes in: it says why, and the key waits. */
  silent?: string | null;
  /** Its settings: the input, the count, the delay. */
  children?: ReactNode;
  className?: string;
};
const EACH = 4;
export function Recorder({ label, from, state, count, onRecord, silent, children, className }: RecorderProps) {
  const well = useRef<HTMLDivElement>(null), ink = useRef<SVGPathElement>(null), over = useRef<SVGPathElement>(null), time = useRef<HTMLElement>(null), left = useRef<HTMLElement>(null);
  const paint = useRef(() => {});
  const stretch = useStretch(8, () => paint.current());
  useEffect(() => {
    const box = well.current!, line = ink.current!, hot = over.current!, figure = time.current!;
    let w = box.clientWidth, h = box.clientHeight, told = "";
    paint.current = () => {
      const on = from.on, all = on ? from.kept : from.heard, bars = Math.floor(w / EACH), half = h / 2 - 8, span = on ? stretch.for(all.length / PACE) : (stretch.for(0), w / 60), per = (span * PACE) / bars;
      // heard only, it goes by at one pace; kept, it all stays in sight
      const end = on ? 0 : all.length - bars * per;
      let d = "", red = "";
      for (let k = 0; k < bars; k++) {
        const a = Math.round(end + k * per), b = Math.max(a + 1, Math.round(end + (k + 1) * per));
        if (b <= 0 || a >= all.length) continue;
        let top = 0;
        for (let i = Math.max(0, a); i < Math.min(b, all.length); i++) top = Math.max(top, all[i]);
        const t = Math.max(1, Math.min(1, top ** 0.7) * half), one = `M${k * EACH + 2} ${(h / 2 - t).toFixed(1)}V${(h / 2 + t).toFixed(1)}`;
        d += one;
        if (top >= 0.999) red += `M${k * EACH + 2} 2V6`;
      }
      line.setAttribute("d", d || "M0 0");
      hot.setAttribute("d", red || "M0 0");
      const said = tenth(on ? from.seconds : 0);
      if (said !== told) figure.textContent = told = said;
    };
    const size = new ResizeObserver(() => { w = box.clientWidth; h = box.clientHeight; paint.current(); });
    size.observe(box);
    paint.current();
    const off = from.subscribe(() => paint.current());
    return () => { off(); size.disconnect(); paint.current = () => {}; };
  }, [from, stretch]);
  useEffect(() => {
    if (!count) return;
    const put = () => { const n = count.getSnapshot(), l = left.current; if (l) l.textContent = n == null ? "" : String(n); };
    put();
    return count.subscribe(put);
  }, [count, state]);
  return (
    <div className={className ? `recorder ${className}` : "recorder"} role="group" aria-label={label} data-state={state}>
      <div ref={well} className="taking" aria-hidden="true">
        <svg><path className="ink-of" ref={ink} /><path className="hot-of" ref={over} /></svg>
        {state === "count" && <b ref={left} className="count-of" />}
        {silent && <p>{silent}</p>}
      </div>
      <div className="taking-foot">
        <Key voice="danger" size="roomy" icon={state === "recording" ? "stop" : "rec"} pressed={state !== "idle"} disabled={!!silent} onClick={onRecord}>{state === "idle" ? "Grabar" : state === "count" ? "Cancelar" : "Terminar"}</Key>
        <strong ref={time} className="time-of" role="timer" />
        <StereoMeter label="Nivel de entrada" source={from} />
      </div>
      {children && <div className="taking-set">{children}</div>}
    </div>
  );
}

// ---- what it leaves

export type Take = { id: string; name: string; data: Float32Array; rate: number };
export type TakesProps = {
  label: string;
  takes: readonly Take[];
  /** The good one. */
  chosen: string | null;
  onChoose: (id: string) => void;
  playing: string | null;
  /** From a second of it; null stops it. */
  onPlay: (id: string, from: number | null) => void;
  /** The second that is heard. */
  now: LiveValue;
  onRename?: (id: string, name: string) => void;
  onDelete?: (id: string) => void;
  className?: string;
};
export function Takes({ label, takes, chosen, onChoose, playing, onPlay, now, onRename, onDelete, className }: TakesProps) {
  return (
    <ul className={className ? `takes ${className}` : "takes"} aria-label={label}>
      {takes.map((t) => <One key={t.id} take={t} chosen={chosen === t.id} playing={playing === t.id} now={now} onChoose={onChoose} onPlay={onPlay} onRename={onRename} onDelete={onDelete} />)}
    </ul>
  );
}
function One({ take: t, chosen, playing, now, onChoose, onPlay, onRename, onDelete }: { take: Take; chosen: boolean; playing: boolean } & Pick<TakesProps, "now" | "onChoose" | "onPlay" | "onRename" | "onDelete">) {
  const [draft, setDraft] = useState<string | null>(null), long = t.data.length / t.rate, bar = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), gone = useRef(false);
  const [bars] = useState(() => { const p = peaksOf(t.data, 90), top = Math.max(0.05, ...p); return p.map((v, i) => { const h = Math.max(1.5, (v / top) * 46); return `M${i * 4 + 2} ${(50 - h).toFixed(1)}V${(50 + h).toFixed(1)}`; }).join(""); });
  useEffect(() => {
    const n = bar.current!;
    if (!playing) { n.style.setProperty("--done", "0"); return; }
    const put = () => n.style.setProperty("--done", clamp((now.getSnapshot() ?? 0) / long).toFixed(4));
    put();
    return now.subscribe(put);
  }, [playing, now, long]);
  useEffect(() => { if (draft != null) field.current?.select(); }, [draft != null]);
  const down = useDrag<HTMLDivElement>((e) => {
    const box = bar.current!.getBoundingClientRect(), at = (x: number) => clamp((x - box.left) / box.width);
    let to = at(e.clientX);
    bar.current!.style.setProperty("--hand", String(to));
    bar.current!.dataset.held = "";
    return { move(e) { to = at(e.clientX); bar.current!.style.setProperty("--hand", String(to)); }, end(back) { delete bar.current?.dataset.held; if (!back) { click(0.6); onPlay(t.id, to * long); } } };
  });
  const seek = (e: KeyboardEvent) => {
    const here = playing ? (now.getSnapshot() ?? 0) : 0, to = { ArrowRight: here + 1, ArrowLeft: here - 1, Home: 0 }[e.key];
    if (to == null) return;
    e.preventDefault();
    onPlay(t.id, clamp(to, 0, long - 0.05));
  };
  const close = (keep: boolean) => { if (gone.current) return; gone.current = true; const w = draft?.trim(); if (keep && w && w !== t.name) onRename?.(t.id, w); setDraft(null); };
  return (
    <li className="take" data-chosen={chosen ? "" : undefined}>
      <Key icon={playing ? "stop" : "play"} aria-label={playing ? `Parar ${t.name}` : `Oír ${t.name}`} pressed={playing} onClick={() => onPlay(t.id, playing ? null : 0)} />
      {draft == null
        ? <button type="button" className="take-name" aria-pressed={chosen} title={onRename ? "Dos toques para cambiarle el nombre" : undefined} onClick={() => { if (!chosen) click(0.6); onChoose(t.id); }} onDoubleClick={() => { if (onRename) { gone.current = false; setDraft(t.name); } }} onKeyDown={(e) => { if (e.key === "F2" && onRename) { e.preventDefault(); gone.current = false; setDraft(t.name); } }}><i className="good-of" aria-hidden="true">{chosen && <Glyph name="check" />}</i><span>{t.name}</span></button>
        : <input ref={field} className="take-name" aria-label={`Nombre de ${t.name}`} value={draft} maxLength={40} onChange={(e) => setDraft(e.currentTarget.value)} onBlur={() => close(true)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") close(true); if (e.key === "Escape") close(false); }} />}
      <div ref={bar} className="take-wave" role="slider" tabIndex={0} aria-label={`Oír ${t.name} desde`} aria-valuemin={0} aria-valuemax={Math.round(long * 10) / 10} aria-valuenow={0} aria-valuetext={tenth(0)} onPointerDown={down} onKeyDown={seek} data-playing={playing ? "" : undefined} style={{ "--done": 0 } as CSSProperties}>
        <svg viewBox="0 0 360 100" preserveAspectRatio="none" aria-hidden="true"><path d={bars} /></svg><svg className="done-of" viewBox="0 0 360 100" preserveAspectRatio="none" aria-hidden="true"><path d={bars} /></svg>
      </div>
      <span className="take-long">{tenth(long)}</span>
      {onDelete && <Key icon="bin" voice="quiet" aria-label={`Borrar ${t.name}`} onClick={() => onDelete(t.id)} />}
    </li>
  );
}
