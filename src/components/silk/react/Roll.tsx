// The piano roll: the keys, the notes on a board, and how hard each one is
// under it. A note is written on an empty place, taken by its body, stretched
// by an end. Silk is Kinu's and LOWKEY-FM's roll, drawn in print.
import { useContext, useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { click } from "../core/clock.ts";
import { long, pitchName, place, sharp } from "../core/time.ts";
import type { View } from "../core/view.ts";
import { Board, useSight, type Tool } from "./Board.tsx";
import { Counted } from "./meter.ts";
import { useDrag, useHeld } from "./motion.ts";
import { Ruler } from "./Ruler.tsx";
import { clamp, type LiveValue } from "./value.ts";
import { say as say_ } from "../core/words.ts";

export type Note = { id: string; pitch: number; start: number; length: number; force: number };
export type RollProps = {
  label: string;
  view: View;
  notes: readonly Note[];
  low?: number;
  high?: number;
  row?: number;
  /** How much of it is in sight, in px; the rest scrolls. */
  height?: number;
  grid: number;
  tool?: Tool;
  chosen: readonly string[];
  onChoose: (ids: string[]) => void;
  /** The notes as a gesture leaves them, once: a step of undo. */
  onNotes: (notes: Note[]) => void;
  /** A key pressed or a note taken, to hear it. Force 0 lets it go. */
  onHear?: (pitch: number, force: number) => void;
  /** Where this pattern is playing, in its own ticks; null while it is not. */
  now: LiveValue;
  onSeek?: (tick: number) => void;
  /** What the other parts play, as outlines behind. */
  others?: readonly Pick<Note, "pitch" | "start" | "length">[];
  /** The notes of the key, by name (0 is C): the rest of the rows fall back. */
  scale?: readonly number[];
  /** A name for a new note. */
  name: () => string;
  /** How long a new note is, and the last one pulled. */
  length: number;
  onLength?: (ticks: number) => void;
  /** What a row is called when it is not a pitch: the pieces of a kit. */
  say?: (pitch: number) => string;
  tone?: string;
  className?: string;
};

export function Roll({ label, view, notes, low = 36, high = 84, row = 20, height = 380, grid, tool = "write", chosen, onChoose, onNotes, onHear, now, onSeek, others, scale, name, length, onLength, say, tone, className }: RollProps) {
  const time = useContext(Counted), root = useRef<HTMLDivElement>(null), port = useRef<HTMLDivElement>(null), rows = high - low + 1, latest = useRef(notes);
  latest.current = notes;
  const called = say ?? pitchName;
  const at = (r: number) => high - r, change = (ids: readonly string[], f: (n: Note) => Note) => notes.map((n) => (ids.includes(n.id) ? f(n) : n));

  // it opens where its notes are
  useLayoutEffect(() => {
    const ps = latest.current.map((n) => n.pitch), mid = ps.length ? (Math.max(...ps) + Math.min(...ps)) / 2 : (low + high) / 2;
    port.current!.scrollTop = (high - mid + 0.5) * row - height / 2;
  }, [label, low, high, row, height]);

  // what sounds is lit, straight on the page
  useEffect(() => {
    let lit = "";
    const box = root.current!;
    const look = () => {
      const t = now.getSnapshot(), on = t == null ? [] : latest.current.filter((n) => n.start <= t && t < n.start + n.length), id = on.map((n) => n.id).join();
      if (id === lit) return;
      lit = id;
      const names = new Set(on.map((n) => n.id)), pitches = new Set(on.map((n) => String(n.pitch)));
      for (const n of box.querySelectorAll<HTMLElement>(".piece")) n.toggleAttribute("data-sounds", names.has(n.dataset.id!));
      for (const n of box.querySelectorAll<HTMLElement>(".side button")) n.toggleAttribute("data-sounds", pitches.has(n.dataset.pitch!));
    };
    look();
    return now.subscribe(look);
  }, [now, notes]);

  // a note that is taken sounds a moment
  const timer = useRef(0), heard = useRef<number | null>(null);
  const hear = (pitch: number, force: number) => {
    if (heard.current != null) onHear?.(heard.current, 0);
    clearTimeout(timer.current);
    onHear?.((heard.current = pitch), force);
    timer.current = window.setTimeout(() => { onHear?.(pitch, 0); heard.current = null; }, 260);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div ref={root} data-kit={say ? "" : undefined} className={className ? `roll ${className}` : "roll"} style={{ ...(tone && { "--own": tone }) } as CSSProperties}>
      <span className="corner" />
      <Ruler view={view} now={now} onSeek={onSeek ?? (() => {})} grid={grid} />
      <div ref={port} className="port" style={{ height }}>
        <Side low={low} high={high} row={row} say={say} onHear={onHear} />
        <Board
          label={label} view={view} rows={rows} row={row} grid={grid} tool={tool} chosen={chosen} onChoose={onChoose} length={length} now={now}
          pieces={notes.map((n) => ({ id: n.id, start: n.start, length: n.length, row: high - n.pitch, force: n.force, label: `${called(n.pitch)}, ${place(n.start, time)}, ${long(n.length, time)}, ${say_("fuerza", "force")} ${Math.round(n.force * 100)}` }))}
          onMove={(ids, ticks, r, copy) => {
            const go = (n: Note) => ({ ...n, start: n.start + ticks, pitch: n.pitch - r });
            if (!copy) return onNotes(change(ids, go));
            const made = notes.filter((n) => ids.includes(n.id)).map((n) => ({ ...go(n), id: name() }));
            onNotes([...notes, ...made]);
            onChoose(made.map((n) => n.id));
          }}
          onSize={(ids, edge, ticks) => {
            const next = change(ids, (n) => (edge === "end" ? { ...n, length: n.length + ticks } : { ...n, start: n.start + ticks, length: n.length - ticks }));
            onNotes(next);
            if (ids.length === 1) onLength?.(next.find((n) => n.id === ids[0])!.length);
          }}
          onDelete={(ids) => { onNotes(notes.filter((n) => !ids.includes(n.id))); onChoose([]); }}
          onDuplicate={(ids) => {
            const g = notes.filter((n) => ids.includes(n.id)), a = Math.min(...g.map((n) => n.start)), by = Math.ceil((Math.max(...g.map((n) => n.start + n.length)) - a) / grid) * grid;
            const made = g.map((n) => ({ ...n, id: name(), start: n.start + by })).filter((n) => n.start + n.length <= view.total);
            if (made.length) { onNotes([...notes, ...made]); onChoose(made.map((n) => n.id)); }
          }}
          onOpen={(id) => { onNotes(notes.filter((n) => n.id !== id)); onChoose([]); }}
          onWrite={(r, start, l) => {
            const n = { id: name(), pitch: at(r), start, length: l, force: 0.8 };
            onNotes([...notes, n]);
            onChoose([n.id]);
            if (l !== length) onLength?.(l);
          }}
          onRow={(r) => hear(at(r), 0.7)}
          draw={(p) => <span>{called(at(p.row))}</span>}
          behind={<>
            <div className="rows" aria-hidden="true">{Array.from({ length: rows }, (_, r) => <i key={r} data-sharp={(say ? at(r) % 2 : scale ? !scale.includes(((at(r) % 12) + 12) % 12) : sharp(at(r))) ? "" : undefined} data-c={!say && at(r) % 12 === 0 ? "" : undefined} />)}</div>
            {others?.map((n, i) => n.pitch >= low && n.pitch <= high && <i key={i} className="other" style={{ "--at": n.start, "--long": n.length, "--on": high - n.pitch } as CSSProperties} />)}
          </>}
        />
      </div>
      <span className="legend corner">{say_("Fuerza", "Force")}</span>
      <Forces view={view} notes={notes} chosen={chosen} onChoose={onChoose} onNotes={onNotes} called={called} />
    </div>
  );
}

/** The keys at its side. A finger that slides plays them all. */
function Side({ low, high, row, say, onHear }: { low: number; high: number; row: number; say?: (pitch: number) => string; onHear?: (pitch: number, force: number) => void }) {
  const node = useRef<HTMLDivElement>(null);
  const mark = (p: number, on: boolean) => node.current?.querySelector(`[data-pitch="${p}"]`)?.toggleAttribute("data-held", on);
  const held = useHeld<number>((p, f) => { mark(p, true); onHear?.(p, f); }, (p) => { mark(p, false); onHear?.(p, 0); });
  const down = useDrag<HTMLDivElement>((e) => {
    const box = node.current!.getBoundingClientRect();
    const go = (e: { clientX: number; clientY: number }) => { const p = clamp(high - Math.floor((e.clientY - box.top) / row), low, high); if (held.at("hand") !== p) click(0.4); held.take("hand", p, 0.45 + 0.5 * clamp((e.clientX - box.left) / box.width)); };
    go(e);
    return { move: go, end: () => held.drop("hand") };
  });
  return (
    <div ref={node} className="side" role="group" aria-label={say_("Teclas", "Keys")} onPointerDown={down}>
      {Array.from({ length: high - low + 1 }, (_, i) => high - i).map((p) => (
        <button key={p} type="button" tabIndex={-1} data-pitch={p} data-sharp={!say && sharp(p) ? "" : undefined} style={{ height: row }}>{(say ?? pitchName)(p)}</button>
      ))}
    </div>
  );
}

/** How hard each note is: a stem with a square head. A sweep sets all that it passes; several chosen rise and fall together. */
function Forces({ view, notes, chosen, onChoose, onNotes, called }: { called: (pitch: number) => string; view: View; notes: readonly Note[]; chosen: readonly string[]; onChoose: (ids: string[]) => void; onNotes: (n: Note[]) => void }) {
  const time = useContext(Counted), node = useSight(view), edits = useRef<Map<string, number>>(new Map());
  const show = (id: string, f: number) => node.current!.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.style.setProperty("--force", String(f));
  const down = useDrag<HTMLDivElement>((e) => {
    const box = node.current!.getBoundingClientRect(), s = view.getSnapshot(), x = (n: Note) => box.left + ((n.start - s.from) / s.span) * box.width, was = [...notes], put = edits.current;
    put.clear();
    const level = (y: number) => Math.round(clamp((box.bottom - 4 - y) / (box.height - 12), 0.05) * 100) / 100, set = (n: Note, f: number) => { put.set(n.id, f); show(n.id, f); };
    const close = (px: number) => was.filter((n) => Math.abs(x(n) - px) < 12).sort((a, b) => Math.abs(x(a) - px) - Math.abs(x(b) - px) || +chosen.includes(b.id) - +chosen.includes(a.id));
    const first = close(e.clientX)[0], group = first && chosen.length > 1 && chosen.includes(first.id) ? was.filter((n) => chosen.includes(n.id)) : null;
    if (!first) return null;
    let last = { x: e.clientX, y: e.clientY };
    const go = (e: { clientX: number; clientY: number }) => {
      if (group) { const by = level(e.clientY) - first.force; for (const n of group) set(n, clamp(Math.round((n.force + by) * 100) / 100, 0.05)); return; }
      const lo = Math.min(last.x, e.clientX), hi = Math.max(last.x, e.clientX);
      for (const n of was) { const nx = x(n); if (nx >= lo - 5 && nx <= hi + 5) set(n, level(hi - lo > 1 ? last.y + ((e.clientY - last.y) * clamp((nx - last.x) / (e.clientX - last.x || 1))) : e.clientY)); }
      last = { x: e.clientX, y: e.clientY };
    };
    if (group) go(e);
    else { const f = level(e.clientY); set(first, f); }
    node.current!.querySelector<HTMLElement>(`[data-id="${CSS.escape(first.id)}"]`)?.focus({ preventScroll: true });
    return {
      move: go,
      end(back) {
        if (back) for (const n of was) show(n.id, n.force);
        else if ([...put].some(([id, f]) => was.find((n) => n.id === id)!.force !== f)) onNotes(was.map((n) => (put.has(n.id) ? { ...n, force: put.get(n.id)! } : n)));
        put.clear();
      },
    };
  });
  const key = (e: KeyboardEvent<HTMLElement>, n: Note) => {
    const by = { ArrowUp: 0.05, ArrowDown: -0.05 }[e.key], side = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (by) onNotes(notes.map((m) => (m.id === n.id ? { ...m, force: clamp(Math.round((m.force + by) * 100) / 100, 0.05) } : m)));
    else if (side) { const order = [...notes].sort((a, b) => a.start - b.start || b.pitch - a.pitch), to = order[order.findIndex((m) => m.id === n.id) + side]; if (to) { onChoose([to.id]); node.current!.querySelector<HTMLElement>(`[data-id="${CSS.escape(to.id)}"]`)?.focus(); } }
    else return;
    e.preventDefault();
  };
  const first = notes.find((n) => chosen.includes(n.id)) ?? notes[0];
  return (
    <div ref={node} className="forces" style={{ "--bar": time.bar, "--beat": time.beat } as CSSProperties} role="group" aria-label={say_("Fuerza de las notas", "Force of the notes")} onPointerDown={down}>
      <div className="lines" aria-hidden="true" />
      {notes.map((n) => <span key={n.id} data-id={n.id} className="stem" role="slider" tabIndex={n === first ? 0 : -1} aria-orientation="vertical" aria-label={`${say_("Fuerza de", "Force of")} ${called(n.pitch)} ${say_("en", "at")} ${place(n.start, time)}`} aria-valuemin={5} aria-valuemax={100} aria-valuenow={Math.round(n.force * 100)} data-chosen={chosen.includes(n.id) ? "" : undefined} style={{ "--at": n.start, "--force": n.force } as CSSProperties} onKeyDown={(e) => key(e, n)} />)}
    </div>
  );
}
