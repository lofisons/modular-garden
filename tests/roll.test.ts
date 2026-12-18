import { it, expect } from "vitest";
import { defaults } from "../src/music";
import { initial, encode, decode } from "../src/project";
import { empty } from "../src/roots";
import {
  patternNotes,
  printedNotes,
  setPattern,
  setPrint,
  freeze,
} from "../src/roll";
import { examples } from "../src/examples";
import { plan } from "../src/score";
it("keeps a short odd loop, velocities and events beyond the rehearsal window", () => {
  const track = empty().tracks[2];
  track.size = 7;
  track.cells = {
    0: [{ n: 42, v: 0.4, len: 1 }],
    10: [{ n: 39, v: 0.75, len: 2 }],
  };
  const note = patternNotes(track)[0];
  const next = setPattern(track, [
    { ...note, start: 3, pitch: 40, velocity: 0.6 },
  ]);
  expect(next.cells[10]).toBe(track.cells[10]);
  expect(next.cells[6]).toEqual([{ n: 40, len: 1, v: 0.6 }]);
  expect(patternNotes(next)[0].id).toBe(note.id);
});
it("turns one pass of a garden into editable tracks while keeping their groove", () => {
  for (const book of [initial(defaults), ...examples]) {
    const orig = book.patch;
    const print = freeze(orig, 8);
    const p = decode(encode(initial({ ...orig, print }))).patch;
    const plays = [];
    for (let t = 0; t < 128; t++) for (const e of plan(p, t)) plays.push(e);
    expect(plays.length).toBe(print.events.length);
    for (let id = 0; id < 5; id++) {
      const notes = printedNotes(print, id);
      const next = setPrint(print, id, notes);
      expect(next.events.slice().sort((a, b) => a.id - b.id)).toEqual(
        print.events.slice().sort((a, b) => a.id - b.id),
      );
    }
  }
});
it("protects drum timing, tuning and sample duration when changing a velocity", () => {
  const events = [
    { at: 1.45, id: 3, n: 5, tune: 7, decay: 0.8, len: 0.32, v: 0.6 },
  ];
  const t = { bars: 1, events };
  const next = setPrint(t, 3, [{ ...printedNotes(t, 3)[0], velocity: 0.3 }]);
  expect(next.events[0]).toEqual({ ...events[0], v: 0.3 });
});
