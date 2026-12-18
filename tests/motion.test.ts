import { it, expect } from "vitest";
import { Trace, center, locate } from "../src/motion";
import { modulation } from "../src/score";
import { encode, decode, initial } from "../src/project";
import { defaults } from "../src/music";

it("captures a gesture around a cycle boundary and retains the last touch", () => {
  const trace = new Trace(1, 15);
  trace.update(15, { x: 1, y: 0 });
  trace.update(16, center);
  trace.update(17, { x: 0.15, y: 0.75 });
  const m = trace.finish();
  expect(locate(m, 15)).toEqual({ x: 1, y: 0 });
  expect(locate(m, 16)).toEqual(center);
  expect(locate(m, 18)).toEqual({ x: 0.15, y: 0.75 });
  expect(locate(m, 32)).toEqual(center);
  const patch = { ...defaults, motion: m };
  expect(decode(encode(initial(patch))).patch).toEqual(patch);
  expect(modulation(patch, 15, []).cutoff).toBe(12800);
  expect(modulation(patch, 15, []).echo).toBe(0);
  expect(modulation(patch, 16, []).cutoff).toBe(defaults.cutoff);
  expect(
    modulation({ ...patch, motion: { ...m, enabled: false } }, 15, []).echo,
  ).toBe(defaults.echo);
  m.path.pop();
  expect(() => decode(encode(initial(patch)))).toThrow();
});
