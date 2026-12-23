import { useLayoutEffect, useRef } from "react";
import { createDesk, release, roll, type Note } from "@lofisons/kinu/audio";
import { clip } from "@lofisons/kinu/audio/midi";
import type { RollNote } from "../../roll";

const beat = 960,
  limit = 2048;
type Ghost = { pitch: number; start: number; length: number };
export type Shown = {
  event: { n: number; start: number; duration: number; velocity: number };
  note: RollNote;
};

/** Kinu's phrases never overlap a pitch and end with the clip. Show each note
 * that way, but remember the original. Only the notes that a hand moves are
 * written back, so free timing and long tails survive everything else. */
export function show(
  notes: RollNote[],
  ticks: number,
  low: number,
  high: number,
  order: readonly string[] = [],
) {
  const list: Shown[] = notes
    .filter((n) => n.pitch >= low && n.pitch <= high && n.start * beat < ticks)
    .map((note) => {
      const start = Math.min(
        ticks - 1,
        Math.max(0, Math.round(note.start * beat)),
      );
      return {
        note,
        event: {
          n: note.pitch,
          start,
          duration: Math.min(
            ticks - start,
            Math.max(1, Math.round(note.length * beat)),
          ),
          velocity: Math.min(127, Math.max(1, Math.round(note.velocity * 127))),
        },
      };
    })
    .sort((a, b) => a.event.start - b.event.start || a.event.n - b.event.n);
  const last = new Map<number, Shown>();
  const out: Shown[] = [];
  for (const item of list) {
    const { n, start } = item.event;
    const before = last.get(n);
    // Two notes on one pitch and one instant cannot both be drawn.
    if (before?.event.start === start) continue;
    if (before && before.event.start + before.event.duration > start)
      before.event.duration = start - before.event.start;
    last.set(n, item);
    out.push(item);
    if (out.length === limit) break;
  }
  // The roll selects by index, so a moved note must keep its place in the list.
  const seat = new Map(order.map((id, i) => [id, i]));
  const at = (item: Shown) => seat.get(item.note.id) ?? order.length;
  return out.sort((a, b) => at(a) - at(b));
}
const same = (a: Note, b: Note) =>
  a.n === b.n &&
  a.start === b.start &&
  a.duration === b.duration &&
  a.velocity === b.velocity;

/** Give the edited phrase its identities back. */
export function merge(
  notes: RollNote[],
  shown: Shown[],
  next: readonly Note[],
) {
  const left = new Set(shown);
  const out: (RollNote | undefined)[] = next.map((e) => {
    for (const item of left)
      if (same(item.event, e)) {
        left.delete(item);
        return item.note;
      }
  });
  // An edit keeps the order, a new note comes last and a deleted one is gone.
  const loose = [...left];
  const spare = next.length < shown.length ? [] : loose;
  const edited = out.map((note, i) => {
    if (note) return note;
    const e = next[i];
    const item = spare.shift();
    if (!item)
      return {
        id: "new" + crypto.getRandomValues(new Uint32Array(1))[0],
        pitch: e.n,
        start: e.start / beat,
        length: e.duration / beat,
        velocity: e.velocity / 127,
      };
    const { event, note: old } = item;
    return {
      ...old,
      pitch: e.n,
      start: e.start === event.start ? old.start : e.start / beat,
      length: e.duration === event.duration ? old.length : e.duration / beat,
      velocity: e.velocity === event.velocity ? old.velocity : e.velocity / 127,
    };
  });
  const drawn = new Set(shown.map((s) => s.note));
  return { all: [...notes.filter((n) => !drawn.has(n)), ...edited], edited };
}

export function Roll({
  notes,
  ghosts,
  marks,
  low,
  high,
  beats,
  grid,
  head,
  label,
  name,
  first,
  onAudition,
  onEdit,
}: {
  notes: RollNote[];
  ghosts: Ghost[];
  marks?: number[];
  low: number;
  high: number;
  beats: number;
  grid: number;
  head: number | null;
  label: string;
  name: (n: number) => string;
  first: number;
  onAudition: (n: number) => void;
  /** Returns false when the edit was refused. */
  onEdit: (notes: RollNote[]) => boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ notes, name, onAudition, onEdit });
  live.current = { notes, name, onAudition, onEdit };
  const editor = useRef<{
    node: ReturnType<typeof roll>;
    sync: () => void;
  }>(null);
  const ticks = Math.round(beats * beat);
  useLayoutEffect(() => {
    const spec = {
      ...clip(label, [], Math.max(1, Math.ceil(beats / 4)), low, high),
      ticks,
      limit,
    };
    let order: string[] = [];
    const load = () => show(live.current.notes, ticks, low, high, order);
    let shown = load();
    order = shown.map((s) => s.note.id);
    const desk = createDesk({
      notes: { ...spec, initial: shown.map((s) => s.event) },
    });
    const sync = () => {
      shown = load();
      desk.change(
        { notes: shown.map((s) => s.event) },
        { source: "host", record: false },
      );
    };
    const node = roll(desk, "notes", {
      audition: (n) => live.current.onAudition(n),
      name: (n) => live.current.name(n),
      initialNote: first,
      rows: Math.min(high - low + 1, 14),
      grid: Math.round(grid * beat),
      marks,
    });
    const off = desk.subscribe((patch, meta) => {
      if (meta.source === "host" || meta.phase === "move" || !patch.notes)
        return;
      const { all, edited } = merge(live.current.notes, shown, patch.notes);
      order = edited.map((n) => n.id);
      // The desk is still telling its listeners. Put a refused edit back after.
      if (!live.current.onEdit(all)) queueMicrotask(sync);
    });
    host.current!.replaceChildren(node);
    editor.current = { node, sync };
    return () => {
      off();
      release(node);
      editor.current = null;
    };
  }, [label, low, high, ticks, grid, marks?.join()]);
  useLayoutEffect(() => editor.current?.sync(), [notes]);
  useLayoutEffect(() => {
    const e = editor.current!;
    e.node.setReferences(
      show(
        ghosts.map((g) => ({ ...g, id: "", velocity: 1 })),
        ticks,
        low,
        high,
      ).map(({ event: { n, start, duration } }) => ({ n, start, duration })),
    );
  }, [ghosts, label, low, high, ticks, grid, marks?.join()]);
  useLayoutEffect(() => {
    editor.current?.node.play(head === null ? null : head / beats);
  }, [head, beats]);
  return <div ref={host} className="rollFrame" />;
}
