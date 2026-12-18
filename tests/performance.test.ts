import { expect, it } from "vitest";
import { interpret, invert, type Color } from "../src/performance";
import { scales } from "../src/engine";
const major = (...colors: Color[]) =>
  interpret(60, 0, scales.Mayor, "Maj", colors, 0);
it("adds the ninth independently of both sevenths", () => {
  expect(major("9")).toMatchObject({ name: "Cadd9", notes: [60, 64, 67, 74] });
  expect(major("9", "M7")).toMatchObject({
    name: "Cmaj9",
    notes: [60, 64, 67, 71, 74],
  });
  expect(major("7", "9").notes).toEqual([60, 64, 67, 70, 74]);
  expect(major("6", "M7", "7", "9").notes).toEqual([
    60, 64, 67, 69, 70, 71, 74,
  ]);
});
it("moves one voice across the octave per step", () => {
  expect(invert(major().notes, -2)).toEqual([52, 55, 60]);
  expect(invert(major().notes, 2)).toEqual([67, 72, 76]);
});
it("allows a chromatic override inside a key", () => {
  expect(interpret(61, 0, scales.Mayor, "Guía", ["7"], 0).name).toBe("Cmaj7");
  expect(interpret(61, 0, scales.Mayor, "Min", ["7"], 0).name).toBe("C♯m7");
  expect(interpret(61, 0, scales.Mayor, "Nota", ["9"], 0).notes).toEqual([61]);
});
