import { it, expect } from "vitest";
import { defaults, hz, note, phrase, presets, route, wav } from "../src/engine";

it("trades occupied sockets, disconnects and reconnects without mutating a preset", () => {
  const patch = route(defaults.routes, 0, 1);
  expect(patch).toEqual([1, 2, 3, 0]);
  expect(defaults.routes).toEqual([0, 2, 3, 1]);
  const unplugged = route(patch, 1, 2);
  expect(unplugged).toEqual([1, -1, 3, 0]);
  expect(route(unplugged, 1, 2)).toEqual(patch);
});
it("tunes to A440", () => {
  expect(note(69)).toBe("A4");
  expect(hz(69)).toBe(440);
});
it("respects rests and drum masks", () => {
  expect(phrase(defaults, 3).lead).toBe(null);
  expect(phrase(defaults, 0).drums).toEqual([true, false, false]);
});
it("varies a seeded phrase reproducibly and repeats exactly in loop mode", () => {
  for (const { patch } of presets) {
    const loop = { ...patch, evolve: false };
    for (let i = 0; i < 128; i++) {
      expect(phrase(loop, i)).toEqual(phrase(loop, i % 8));
      expect(phrase(patch, i)).toEqual(phrase({ ...patch }, i));
    }
    expect(phrase(patch, 16).chord).not.toEqual(phrase(patch, 0).chord);
  }
});
it("attenuates the entire stereo mix together when a peak exceeds full scale", async () => {
  const blob = wav({
    length: 2,
    sampleRate: 44100,
    getChannelData: (i: number) => (i ? [0, 1] : [-2, 0.5]),
  } as unknown as AudioBuffer);
  const view = new DataView(await blob.arrayBuffer());
  expect(view.getUint16(22, true)).toBe(2);
  expect(view.getUint32(40, true)).toBe(8);
  expect([44, 46, 48, 50].map((x) => view.getInt16(x, true))).toEqual([
    -32767, 0, 8192, 16384,
  ]);
});
