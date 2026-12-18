import { it, expect } from "vitest";
import { VoiceBudget, maxPolyphony } from "../src/polyphony";
import { defaults } from "../src/music";
import { type Voice, plan } from "../src/score";
import { render } from "../src/exports";
import { examples } from "../src/examples";
import { finishPrint } from "../src/project";

const note: Voice = { id: 1, n: 48, origin: "loop", len: 16, at: 0, v: 0.6 };
it("lets every example play on repeat, including tails from the previous scene", () => {
  for (const example of examples) {
    const budget = new VoiceBudget();
    let at = 0;
    for (let n = 0; n < 5; n++) {
      for (const { patch: p, bars, repeats } of example.scenes)
        for (let j = 0; j < repeats; j++)
          for (let i = 0; i < bars * 16; i++) {
            budget.begin(at);
            for (const e of plan(p, i))
              expect(budget.reserve(p, e, at)).toBe(true);
            at += 15 / p.bpm;
          }
    }
  }
});
it("recovers capacity after the scheduled release without truncating held notes", () => {
  const budget = new VoiceBudget();
  for (let n = 0; n < maxPolyphony; n++)
    expect(budget.reserve(defaults, note, 0)).toBe(true);
  budget.begin((16 * 15) / defaults.bpm);
  expect(budget.reserve(defaults, note, 4)).toBe(false);
  budget.begin(12);
  expect(budget.reserve(defaults, note, 12)).toBe(true);
});
it("finds grouped note attacks in a sorted print and refuses pathological overlap before creating audio nodes", async () => {
  const events = Array.from({ length: 384 }, (_, i) => ({
    ...note,
    at: Math.floor(i / 128) + 0.2,
  }));
  const patch = { ...defaults, print: finishPrint(events, 1) };
  expect(plan(patch, 16 + 2)).toHaveLength(128);
  expect(plan(patch, 3)).toHaveLength(0);
  await expect(
    render([{ patch, title: "Denso", bars: 1, repeats: 1 }]),
  ).rejects.toThrow(/voces/);
  expect(() => finishPrint([...events, note], 1)).toThrow(/paso/);
});
