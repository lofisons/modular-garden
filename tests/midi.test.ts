import { expect, it } from "vitest";
import { changeCC, currentCC, knobs, Pickup } from "../src/midi";
import { defaults } from "../src/music";
import { decode, encode, initial } from "../src/project";

it("doesn't jump until the CC crosses the panel, including after changing a patch", () => {
  const pickup = new Pickup();
  expect(pickup.read(1, 0.5)).toBe(false);
  expect(pickup.read(22, 0.5)).toBe(false);
  expect(pickup.read(65, 0.5)).toBe(true);
  pickup.remember(0.51);
  expect(pickup.read(82, 0.51)).toBe(true);
  pickup.remember(0.65);
  expect(pickup.read(89, 0.25)).toBe(false);
  expect(pickup.read(10, 0.25)).toBe(true);
});
it("preserves the range and the musical value of every mapped parameter", () => {
  for (const name of knobs)
    for (const value of [0, 2, 19, 63, 84, 127]) {
      const edit = changeCC(defaults, name, value);
      if (!edit) continue;
      const p = decode(encode(initial({ ...defaults, ...edit }))).patch;
      expect(Math.abs(currentCC(p, name) * 127 - value)).toBeLessThan(2);
    }
});
