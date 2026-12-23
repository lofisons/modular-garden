import { expect, it } from "vitest";
import { merge, show } from "../src/desktop/kinu/Roll";
import type { RollNote } from "../src/roll";

const note = (id: string, pitch: number, start: number, length = 1) =>
  ({ id, pitch, start, length, velocity: 0.7123 }) as RollNote;
const ticks = 4 * 960;

it("keeps free timing and long tails when another note is edited", () => {
  const notes = [
    note("a", 60, 0.0234, 9),
    note("b", 60, 1.5),
    note("c", 64, 2),
  ];
  const shown = show(notes, ticks, 12, 108);
  // The first note is drawn up to the second, which has the same pitch.
  expect(shown[0].event.duration).toBe(1440 - shown[0].event.start);
  const next = shown.map((s) => ({ ...s.event }));
  next[2].n = 67;
  const { all } = merge(notes, shown, next);
  expect(all[0]).toBe(notes[0]);
  expect(all[1]).toBe(notes[1]);
  expect(all[2]).toEqual({ ...notes[2], pitch: 67 });
});

it("removes and adds only the notes that the roll changed", () => {
  const notes = [note("a", 60, 0), note("b", 62, 1), note("out", 60, 40)];
  const shown = show(notes, ticks, 12, 108);
  expect(shown.map((s) => s.note.id)).toEqual(["a", "b"]);
  const less = merge(notes, shown, [shown[1].event]);
  expect(less.all.map((n) => n.id).sort()).toEqual(["b", "out"]);
  const more = merge(notes, shown, [
    ...shown.map((s) => s.event),
    { n: 70, start: 1920, duration: 480, velocity: 127 },
  ]);
  expect(more.all).toHaveLength(4);
  expect(more.edited[2]).toMatchObject({
    pitch: 70,
    start: 2,
    length: 0.5,
    velocity: 1,
  });
});

it("keeps the place of a note that moves past another", () => {
  const notes = [note("a", 60, 3), note("b", 62, 1)];
  const shown = show(notes, ticks, 12, 108, ["a", "b"]);
  expect(shown.map((s) => s.note.id)).toEqual(["a", "b"]);
});
