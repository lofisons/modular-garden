// The song from above: a lane to a track, and its clips. A clip keeps where in
// its material it begins, so taking its start in uncovers no less than what
// was there. What lands on another covers it.
import { useContext, type CSSProperties, type ReactNode } from "react";
import { land, long, place, type Clip, type Limits } from "../core/time.ts";
import type { View } from "../core/view.ts";
import { Board, type Piece } from "./Board.tsx";
import { Counted } from "./meter.ts";
import { Ruler, type Loop, type RulerProps } from "./Ruler.tsx";
import type { LiveValue } from "./value.ts";

export type Track = { id: string; name: string; tone: string; /** Muted, or another plays alone. */ silent?: boolean };
export type TimelineProps<C extends Clip> = {
  label: string;
  view: View;
  tracks: readonly Track[];
  clips: readonly C[];
  row?: number;
  grid: number;
  chosen: readonly string[];
  onChoose: (ids: string[]) => void;
  /** The clips as a gesture leaves them, once: a step of undo. */
  onClips: (clips: C[]) => void;
  /** A clip's name, and what is drawn in it: an SVG a unit to a tick wide, from the start of its material. */
  title: (clip: C) => string;
  draw?: (clip: C) => ReactNode;
  /** What of its material there is: a recording ends. */
  limits?: (clip: C) => Limits;
  fits?: (clip: C, track: Track) => boolean;
  onOpen?: (id: string) => void;
  /** Tapped twice on an empty place. */
  onWrite?: (track: Track, start: number) => void;
  head: (track: Track, index: number) => ReactNode;
  now: LiveValue;
  onSeek: (tick: number) => void;
  loop?: Loop;
  onLoop?: (loop: Loop) => void;
  sections?: RulerProps["sections"];
  name: () => string;
  corner?: ReactNode;
  className?: string;
};

export function Timeline<C extends Clip>({ label, view, tracks, clips, row = 58, grid, chosen, onChoose, onClips, title, draw, limits, fits, onOpen, onWrite, head, now, onSeek, loop, onLoop, sections, name, corner, className }: TimelineProps<C>) {
  const time = useContext(Counted), line = (c: C) => tracks.findIndex((t) => t.id === c.lane), of = (p: Piece) => clips.find((c) => c.id === p.id)!;
  const pieces = clips.map((c) => { const t = tracks[line(c)]; return { id: c.id, start: c.start, length: c.length, row: line(c), tone: t.tone, quiet: t.silent, label: `${title(c)}, ${t.name}, ${place(c.start, time)}, ${long(c.length, time)}` }; });
  const put = (next: C[], ids: string[]) => onClips(land(next, ids, name));
  return (
    <div className={className ? `timeline ${className}` : "timeline"}>
      <div className="corner">{corner}</div>
      <Ruler view={view} now={now} onSeek={onSeek} grid={grid} loop={loop} onLoop={onLoop} sections={sections} />
      <div className="heads">{tracks.map((t, i) => <div key={t.id} className="head" role="group" aria-label={t.name} style={{ height: row, "--own": t.tone } as CSSProperties}>{head(t, i)}</div>)}</div>
      <Board
        label={label} view={view} rows={tracks.length} row={row} grid={grid} chosen={chosen} onChoose={onChoose} pieces={pieces} now={now} length={time.bar} onOpen={onOpen}
        limits={limits && ((p) => limits(of(p)))} fits={(p, r) => !fits || fits(of(p), tracks[r])}
        onMove={(ids, ticks, rows, copy) => {
          const go = (c: C): C => ({ ...c, start: c.start + ticks, lane: tracks[line(c) + rows].id });
          if (!copy) return put(clips.map((c) => (ids.includes(c.id) ? go(c) : c)), ids);
          const made = clips.filter((c) => ids.includes(c.id)).map((c) => ({ ...go(c), id: name() }));
          put([...clips, ...made], made.map((c) => c.id));
          onChoose(made.map((c) => c.id));
        }}
        onSize={(ids, edge, ticks) => put(clips.map((c) => (!ids.includes(c.id) ? c : edge === "end" ? { ...c, length: c.length + ticks } : { ...c, start: c.start + ticks, length: c.length - ticks, offset: c.offset + ticks })), ids)}
        onDelete={(ids) => { onClips(clips.filter((c) => !ids.includes(c.id))); onChoose([]); }}
        onDuplicate={(ids) => { const made = again(clips, ids, view.total, name); if (made) { put(made.clips, made.ids); onChoose(made.ids); } }}
        onWrite={onWrite && ((r, start) => onWrite(tracks[r], start))}
        draw={(p) => { const c = of(p); return <><b>{title(c)}</b><span className="stuff" style={{ "--shift": c.offset } as CSSProperties}>{draw?.(c)}</span>{!!c.fadeIn && <i className="fade in" style={{ "--fade": c.fadeIn } as CSSProperties} />}{!!c.fadeOut && <i className="fade out" style={{ "--fade": c.fadeOut } as CSSProperties} />}</>; }}
        behind={<div className="rows" aria-hidden="true">{tracks.map((t) => <i key={t.id} />)}</div>}
      />
    </div>
  );
}

/** The same clips once more, right after. Null when they do not fit. */
export function again<C extends Clip>(clips: readonly C[], ids: readonly string[], total: number, name: () => string): { clips: C[]; ids: string[] } | null {
  const g = clips.filter((c) => ids.includes(c.id));
  if (!g.length) return null;
  const by = Math.max(...g.map((c) => c.start + c.length)) - Math.min(...g.map((c) => c.start)), made = g.map((c) => ({ ...c, id: name(), start: c.start + by })).filter((c) => c.start + c.length <= total);
  return made.length ? { clips: [...clips, ...made], ids: made.map((c) => c.id) } : null;
}
