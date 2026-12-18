import { expect, it } from "vitest";
import { empty, chordAt, type Chord } from "../src/roots";
import { defaults, growth, presets, type Patch } from "../src/music";
import { initial, encode, decode } from "../src/project";
import { Recorder, snapTake, overlay } from "../src/take";
import { plan, modulation, cellAt, variation } from "../src/score";
import { kitFrom, euclid, pack, unpack, digest } from "../src/rhythm";
const C: Chord = { name: "C", root: 0, notes: [48, 52, 55], strum: 0 };
const F: Chord = {
  name: "F",
  root: 5,
  notes: [53, 57, 60],
  strum: 0,
  bass: 29,
};
it("records a held chord, silence and a second chord between sixteenths", () => {
  const r = new Recorder(60);
  r.play(8);
  r.play(8.5, C);
  r.play(9);
  r.play(9.82, F);
  const take = r.finish(12.5)!;
  expect(take.bars).toBe(1);
  expect(take.events[1].at).toBeCloseTo(5.28);
  const garden = { ...empty(), take, useTake: true };
  expect(chordAt(garden, 2.1).notes).toEqual([]);
  expect(chordAt(garden, 17).name).toBe("C");
  const onsets = plan({ ...defaults, garden }, 5);
  expect(onsets.filter((e) => e.id === 1).map((e) => e.n)).toEqual(F.notes);
  expect(onsets.find((e) => e.id === 2)!.n).toBe(29);
  expect(onsets[0].at).toBeCloseTo(0.28);
  expect(snapTake(take, 1).events[1].at).toBe(5);
  expect(take.events[1].at).toBeCloseTo(5.28);
});
it("overlays only the part played, even across a loop boundary", () => {
  const layer = { bars: 1, events: [{ chord: C, at: 0, len: 16 }] };
  expect(
    overlay(layer.events, { at: 4, len: 4, chord: F }).map((e) => e.len),
  ).toEqual([4, 4, 8]);
  const r = new Recorder(60, layer, 12, 2);
  r.play(2.5, F);
  expect(r.finish(3.5)?.events.map((e) => [e.chord.name, e.at, e.len])).toEqual(
    [
      ["F", 0, 2],
      ["C", 2, 12],
      ["F", 14, 2],
    ],
  );
  expect(layer.events[0].len).toBe(16);
});
it("keeps the actual event order and respects non-square patterns", () => {
  const t = empty().tracks[0];
  t.size = 15;
  const u = { ...t, size: 16 };
  expect(
    Array.from({ length: 240 }, (_, i) => cellAt(t, i) + cellAt(u, i)).filter(
      (x) => !x,
    ),
  ).toHaveLength(1);
  expect(
    Array.from({ length: 5 }, (_, i) =>
      cellAt({ ...t, size: 3, direction: "↔" }, i),
    ),
  ).toEqual([0, 1, 2, 1, 0]);
});
it("resolves a fourth-bar fill and a closed hat roll independently", () => {
  const kit = kitFrom([1, 0, 1]);
  kit.rows[0].steps[0].every = 4;
  kit.rows[2].steps[0].repeat = 3;
  const p = { ...defaults, kit };
  const hits = (t: number) => plan(p, t).filter((e) => e.id === 3);
  expect(hits(0).map((e) => e.n)).toEqual([2, 2, 2]);
  expect(hits(48).map((e) => e.n)).toEqual([0, 2, 2, 2]);
  expect(Object.keys(euclid(16, 5, 3))).toHaveLength(5);
  kit.rows[2].steps[0].chance = 0;
  expect(hits(0)).toHaveLength(0);
});
it("modulates cutoff from actual kicks and preserves locked melody", () => {
  const p: Patch = {
    ...defaults,
    growth: growth(),
    links: [{ source: "Kick", target: "Corte", amount: 100, period: 16 }],
  };
  expect(modulation(p, 0, plan(p, 0)).cutoff).toBeGreaterThan(p.cutoff);
  expect(modulation(p, 0, []).cutoff).toBe(p.cutoff);
  p.growth!.locks[0] = true;
  expect(variation(p, 1, 51).steps).toEqual(p.steps);
  for (let i = 0; i < 128; i += 16)
    expect(plan(p, i).filter((e) => e.id === 0)).toEqual(
      plan(p, 0).filter((e) => e.id === 0),
    );
});
it("round trips all presets and deduplicates PCM in a portable file", () => {
  for (const preset of presets)
    expect(decode(encode(initial(preset.patch))).patch).toEqual(preset.patch);
  const pcm = pack(new Float32Array(1000).fill(0.24));
  expect(unpack(pcm)[0]).toBeCloseTo(0.24, 4);
  const kit = kitFrom([2, 5, 6]);
  kit.rows[0].clip = {
    name: "tap.wav",
    hash: digest(pcm),
    pcm,
    from: 0,
    to: 0.03,
  };
  const book = initial({ ...defaults, kit });
  book.scenes.push({ patch: book.patch, title: "Puente", bars: 4, repeats: 2 });
  const file = encode(book);
  expect(file.split(pcm)).toHaveLength(2);
  expect(decode(file)).toEqual(book);
  expect(() => decode(file.replace(pcm, "AA=="))).toThrow();
});
it("rejects unreasonable imported fields before touching the synth", () => {
  const doc = JSON.parse(encode(initial()));
  doc.patch.bpm = 0;
  expect(() => decode(JSON.stringify(doc))).toThrow();
  doc.patch.bpm = 90;
  doc.patch.garden = empty();
  doc.patch.garden.tracks[0].division = 0;
  expect(() => decode(JSON.stringify(doc))).toThrow();
});
it("keeps odd tracks on one harmonic clock and holds a locked generated bass", () => {
  const garden = empty(),
    config = growth();
  garden.tracks[0].size = 15;
  config.pace = 1;
  config.mutation = 0;
  config.memory = 0;
  const p = { ...defaults, growth: config, garden };
  const actual = (tick: number, id: number) =>
    plan(p, tick)
      .filter((e) => e.id === id)
      .map((e) => e.n);
  const bass0 = actual(0, 2);
  expect(actual(16, 2)).not.toEqual(bass0);
  expect(actual(16, 1)[0] - 12).toBe(actual(16, 2)[0]);
  expect(actual(16, 0)[0]).toEqual(actual(16, 1)[0]);
  config.locks[2] = true;
  expect(actual(16, 2)).toEqual(bass0);
});
