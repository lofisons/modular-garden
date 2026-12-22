import { expect, it } from "vitest";
import { sustained, fit, arpeggio, leadNote } from "../src/harmony";
import { empty, capture } from "../src/roots";
import { invert } from "../src/performance";
const chord = { name: "Cmaj7", root: 0, notes: [48, 52, 55, 59], strum: 0 };
it("holds the root through a voicing change and follows the upper voice independently", () => {
  const g = empty();
  g.ensemble = true;
  g.tracks[4].mode = "Follow";
  expect(sustained(g, chord)).toEqual([[], chord.notes, [36], [], [71]]);
  expect(sustained(g, { ...chord, notes: invert(chord.notes, 1) })).toEqual([
    [],
    [52, 55, 59, 60],
    [36],
    [],
    [72],
  ]);
  expect(sustained(g, chord, 24)[2]).toEqual([24]);
});
it("isolates manual tracks, loops and rests", () => {
  const g = empty();
  g.ensemble = true;
  g.tracks[1].mode = "Loop";
  g.tracks[2].mode = "Manual";
  expect(sustained(g, chord, 36).flat()).toEqual([]);
  expect(sustained(empty(), { ...chord, notes: [] }, 36).flat()).toEqual([]);
  expect(sustained(empty(), chord)[1]).toEqual(chord.notes);
});
it("keeps grown phrases inside the harmony in the nearest register, preserving rests", () => {
  const t = empty().tracks[0];
  expect(fit(37, chord.notes)).toBe(36);
  expect(leadNote(t, chord, 1, 2, null, "↑")).toBeNull();
  for (let i = 32; i < 90; i++)
    expect([0, 4, 7, 11]).toContain(leadNote(t, chord, 0, 2, i, "↑")! % 12);
  const g = empty();
  g.ensemble = true;
  expect(capture(g, chord).tracks[0].mode).toBe("Grow");
});
it("plays all voices in either direction, with no repeated bounce endpoints", () => {
  const run = (dir: "↑" | "↓" | "↕") =>
    Array.from({ length: 7 }, (_, i) => arpeggio(chord.notes, i, dir));
  expect(run("↑")).toEqual([48, 52, 55, 59, 48, 52, 55]);
  expect(run("↓")).toEqual([59, 55, 52, 48, 59, 55, 52]);
  expect(run("↕")).toEqual([48, 52, 55, 59, 55, 52, 48]);
  expect(arpeggio([48], 71, "↕")).toBe(48);
  expect(arpeggio([], 1, "↑")).toBeUndefined();
});
