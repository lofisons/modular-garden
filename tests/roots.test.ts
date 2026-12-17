import { it, expect } from "vitest";
import {
  build,
  capture,
  empty,
  guide,
  write,
  gainFor,
  chordAt,
} from "../src/roots";
import { scales } from "../src/engine";
const maj = build(0, "Maj", "7", [], 100, 0, 0.02, true);
const min = build(9, "Min", "7", maj.notes, 100, 0, 0.02);
it("keeps three voices still from Cmaj7 to Am7", () => {
  expect(maj.notes).toEqual([48, 52, 55, 59]);
  expect(min.notes).toEqual([48, 52, 55, 57]);
  expect(min.root).toBe(9);
});
it("realizes all seven diatonic sevenths with their scale tones", () => {
  for (const scale of [scales.Mayor, scales.Menor, scales.Dórica]) {
    scale.forEach((n, i) => {
      const { kind, maj7 } = guide(scale, i);
      const chord = build(n, kind, "7", [], 80, 0, 0, maj7);
      expect(chord.notes.map((n) => n % 12)).toEqual(
        [0, 2, 4, 6].map((d) => scale[(i + d) % 7]),
      );
    });
  }
});
it("keeps recorded harmony and follows it one bar at a time", () => {
  let g = capture(capture(empty(), maj), min);
  expect(g.tracks[0].mode).toBe("Follow");
  expect(chordAt(g, 15)).toBe(maj);
  expect(chordAt(g, 16)).toBe(min);
  expect(chordAt(g, 32)).toBe(maj);
  for (let i = 0; i < 20; i++) g = capture(g, min);
  expect(g.chords).toHaveLength(16);
});
it("overdubs simultaneous notes and replaces repeated pitches", () => {
  const t = empty().tracks[4];
  let take = write(t, 2, { n: 48, v: 1, len: 2 });
  take = write(take, 2, { n: 52, v: 0.8, len: 1 });
  take = write(take, 2, { n: 48, v: 0.7, len: 4 });
  expect(take.cells[2]).toHaveLength(2);
  expect(take.cells[2][1].len).toBe(4);
  expect(take.mode).toBe("Loop");
  expect(t.cells).toEqual({});
});
it("mute overrides solo and several tracks can solo together", () => {
  const g = empty();
  g.tracks[4].solo = g.tracks[1].solo = true;
  expect(gainFor(g, 0)).toBe(0);
  expect(gainFor(g, 4)).toBe(1);
  g.tracks[4].mute = true;
  expect(gainFor(g, 4)).toBe(0);
  expect(gainFor(g, 1)).toBe(1);
});
