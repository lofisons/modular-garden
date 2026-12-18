import type { RollNote } from "./components/lofisounds/core/grid";
import type { Patch, Printed } from "./music";
import { empty, type Hit, type Track } from "./roots";
import { maxPrint } from "./project";
import { plan } from "./score";

let serial = 0;
const keys = new WeakMap<object, string>();
function token(event: object) {
  const value = keys.get(event) ?? "event" + ++serial;
  keys.set(event, value);
  return value;
}
// Old drum loops stored the keyboard pitch and used three voices. New cells store a pad index.
import { drumKey } from "./rhythm";
export function patternNotes(track: Track, drums = false) {
  const notes: RollNote[] = [];
  const step = track.division / 4;
  for (let i = 0; i < track.size; i++)
    for (const hit of track.cells[i] ?? []) {
      notes.push({
        id: token(hit),
        pitch: drums ? 36 + drumKey(hit.n) : hit.n,
        start: i * step,
        length: hit.len * step,
        velocity: hit.v,
      });
    }
  return notes;
}
export function setPattern(
  track: Track,
  notes: RollNote[],
  drums = false,
): Track {
  const cells: Track["cells"] = {};
  // Shortening the playback window is reversible. Keep steps beyond its end.
  for (const [at, events] of Object.entries(track.cells))
    if (+at >= track.size) cells[+at] = events;
  const step = track.division / 4;
  for (const n of notes) {
    const index = Math.max(
      0,
      Math.min(track.size - 1, Math.round(n.start / step)),
    );
    const list = (cells[index] ??= []);
    if (list.length >= 32) throw Error("Ese paso ya tiene 32 notas.");
    const hit: Hit = {
      n: drums ? n.pitch - 36 : n.pitch,
      len: Math.max(0.001, Math.min(64, n.length / step)),
      v: n.velocity,
    };
    keys.set(hit, n.id);
    list.push(hit);
  }
  return {
    ...track,
    cells,
    mode: track.mode === "Manual" && notes.length ? "Loop" : track.mode,
  };
}
type Print = NonNullable<Patch["print"]>;
export function printedNotes(print: Print, id: number) {
  return print.events
    .filter((e) => e.id === id)
    .map((e) => ({
      id: token(e),
      pitch: id === 3 ? 36 + e.n : e.n,
      start: e.at / 4,
      length: e.len / 4,
      velocity: e.v,
    }));
}
function validate(events: Printed[], bars: number) {
  if (!events.length) throw Error("Conserva una nota o vuelve al patrón.");
  if (events.length > maxPrint)
    throw Error("Demasiadas notas. Elige menos compases.");
  let last = -1,
    count = 0;
  events.sort((a, b) => a.at - b.at);
  for (const event of events) {
    const step = Math.floor(event.at);
    if (step !== last) {
      last = step;
      count = 0;
    }
    if (++count > 128 || event.at >= bars * 16)
      throw Error("Demasiadas notas en un paso.");
  }
  return { bars, events };
}
export function setPrint(print: Print, id: number, notes: RollNote[]) {
  const prior = new Map(
    print.events.filter((e) => e.id === id).map((e) => [token(e), e]),
  );
  const events = print.events.filter((e) => e.id !== id);
  for (const n of notes) {
    const hit: Printed = {
      ...prior.get(n.id),
      id,
      n: id === 3 ? n.pitch - 36 : n.pitch,
      at: n.start * 4,
      len: Math.min(print.bars * 16, Math.max(0.000001, n.length * 4)),
      v: n.velocity,
    };
    keys.set(hit, n.id);
    events.push(hit);
  }
  return validate(events, print.bars);
}
export function freeze(p: Patch, bars: number): Print {
  const events: Printed[] = [];
  const total = bars * 16;
  for (let tick = 0; tick < total; tick++)
    for (const e of plan(p, tick)) {
      const at = tick + e.at;
      if (at >= total || !e.v) continue;
      const { n, id, v, tune, decay } = e;
      events.push({
        n,
        id,
        v,
        tune,
        decay,
        at: Math.max(0, at),
        len: Math.min(total, e.len),
      });
    }
  return validate(events, bars);
}
export function rollChange(
  p: Patch,
  id: number,
  notes: RollNote[],
): Partial<Patch> {
  if (p.print) return { print: setPrint(p.print, id, notes) };
  const g = p.garden ?? empty();
  return {
    garden: {
      ...g,
      tracks: g.tracks.map((t, k) =>
        k === id ? setPattern(t, notes, id === 3) : t,
      ),
    },
  };
}
