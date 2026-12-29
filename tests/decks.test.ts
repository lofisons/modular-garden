import { readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import * as bank from "../src/bank";
import {
  beatsOf,
  bpmOf,
  decks,
  factoryDisc,
  gainsOf,
  listen,
  paceOf,
  placeOf,
  press,
  pulse,
  toPad,
  toPads,
  work,
} from "../src/decks";
import { sounds, recordedFrom, descriptions } from "../src/instruments";
import { defaults } from "../src/music";
import {
  carriesAudio,
  decode,
  encode,
  initial,
  readPatch,
  renderable,
  turntables,
} from "../src/project";
import { plan } from "../src/score";
import { kitFrom, strike, digest, unpack } from "../src/rhythm";

beforeAll(() =>
  bank.fillBank(new Uint8Array(readFileSync("src/bank/sounds.bin"))),
);
const tone = (seconds: number, rate = 32000) => ({
  rate,
  sides: [220, 330].map((f) =>
    Float32Array.from(
      { length: seconds * rate },
      (_, i) => 0.5 * Math.sin((2 * Math.PI * f * i) / rate),
    ),
  ),
});

test("every recorded sound is in the bank and has its words", () => {
  expect(descriptions.length).toBe(sounds.length);
  const all = readFileSync("src/bank/sounds.bin").length;
  for (const s of sounds.slice(recordedFrom)) {
    const zones = bank.zonesOf(s)!;
    expect(zones.length).toBe(3);
    for (const z of zones) {
      expect(z.at + ((z.n + 1) >> 1)).toBeLessThanOrEqual(all);
      if (z.loop) expect(z.loop).toBeLessThan(z.n);
    }
  }
});
test("squeezed audio comes back close to what it was", () => {
  const x = tone(0.5).sides[0],
    y = bank.unsqueeze(bank.squeeze(x), 0, x.length);
  let off = 0;
  // The first milliseconds climb from silence.
  for (let i = 400; i < x.length; i++) off += (y[i] / 32767 - x[i]) ** 2;
  expect(Math.sqrt(off / x.length)).toBeLessThan(0.01);
});
test("a kit brings eight samples that a garden accepts", () => {
  for (const kit of bank.kits) {
    const clips = bank.kitClips(kit.name);
    expect(clips.length).toBe(8);
    for (const c of clips) {
      expect(digest(c.pcm)).toBe(c.hash);
      expect(Math.max(...unpack(c.pcm).map(Math.abs))).toBeGreaterThan(0.1);
    }
  }
});
test("a disc in time depends only on the step", () => {
  const d = factoryDisc("Tostador")!;
  expect(Math.round(bpmOf(d))).toBe(82);
  expect(placeOf(d, 0)).toBe(0);
  expect(placeOf(d, 16)).toBeCloseTo(d.to / 2);
  expect(placeOf(d, 32)).toBe(0);
  const s = { ...decks().sides[0], clip: d };
  expect(paceOf(s, 82)).toBeCloseTo(1, 3);
  expect(paceOf(s, 164)).toBeCloseTo(2, 3);
  expect(paceOf({ ...s, sync: false, speed: 50 }, 164)).toBe(0.5);
});
test("the crossfader keeps the power and closes at its ends", () => {
  const d = decks();
  const [a, b] = gainsOf(d);
  expect(a).toBeCloseTo(b);
  expect(gainsOf({ ...d, cross: -100 })[1]).toBeCloseTo(0);
  expect(gainsOf({ ...d, cross: 100 })[0]).toBeCloseTo(0);
  expect(a * a + b * b).toBeCloseTo((0.8 * 0.55) ** 2);
});
test("the beats of a loop are read from its name, its length or its pulse", () => {
  const four = tone(4);
  expect(beatsOf(four, "", 120).beats).toBe(8);
  expect(beatsOf(four, "drums 90bpm", 120).beats).toBe(6);
  const rate = 8000,
    x = new Float32Array(rate * 40);
  for (let t = 0; t < 40; t += 60 / 96)
    for (let i = 0; i < 300; i++)
      x[Math.floor(t * rate) + i] = Math.sin(i) * Math.exp(-i / 80);
  expect(pulse({ rate, sides: [x, x] })).toBeCloseTo(96, -0.5);
});
test("the editor cuts, turns round, evens out and sends to the pads", () => {
  const sound = tone(2);
  sound.sides[0].fill(0, 0, 32000);
  const d = press(sound, { name: "prueba", beats: 4 });
  const cut = work({ ...d, from: 1, beats: 2 }, "trim");
  expect(cut.n).toBe(32000);
  expect(cut.to).toBe(1);
  const back = listen(work(d, "reverse")).sides[0];
  expect(Math.max(...back.slice(33000).map(Math.abs))).toBeLessThan(0.02);
  const loud = listen(work(d, "loud")).sides[0];
  expect(Math.max(...loud)).toBeGreaterThan(0.9);
  const soft = listen(work(d, "soft")).sides[1];
  expect(Math.abs(soft[d.n - 1])).toBeLessThan(0.03);
  const pads = toPads(d);
  expect(pads.length).toBe(8);
  expect(pads[0].to).toBeCloseTo(0.25, 3);
  expect(toPad(d).to).toBe(2);
});
test("discs travel in the garden once each, and a broken one stays out", () => {
  const clip = press(tone(1), { name: "mío", beats: 2 }),
    both = decks();
  both.sides = both.sides.map((s) => ({ ...s, clip, on: true }));
  const book = initial({ ...defaults, decks: both });
  book.scenes = [{ title: "a", bars: 2, repeats: 1, patch: book.patch }];
  const text = encode(book);
  expect(text.split(clip.pcm).length).toBe(2);
  expect(decode(text)).toEqual(book);
  expect(carriesAudio(book.patch)).toBe(true);
  expect(renderable(book.patch, 1).decks).toBeUndefined();
  expect(renderable(book.patch, turntables).decks).toBe(both);
  const bad = (x: object) => () =>
    readPatch({
      ...defaults,
      decks: { ...both, sides: [{ ...both.sides[0], ...x }, both.sides[1]] },
    });
  expect(bad({})).not.toThrow();
  expect(bad({ clip: { ...clip, hash: "00000000" } })).toThrow();
  expect(bad({ clip: { ...clip, n: clip.n + 2 } })).toThrow();
  expect(bad({ clip: { ...clip, beats: 0 } })).toThrow();
  expect(bad({ level: 101 })).toThrow();
});

test("a deck jam suppresses the old pattern and keeps pads out of the deck stem", () => {
  const kit = kitFrom([]);
  kit.rows[1].steps[0] = strike();
  const d = decks();
  d.mix = "decks";
  d.sides[0].clip = factoryDisc("Tostador");
  d.sides[0].on = true;
  const p = { ...defaults, kit, decks: d };
  expect(plan(p, 0)).toEqual([]);
  d.mix = "pads";
  expect(plan(p, 0).map(v => [v.id, v.n])).toEqual([[3, 1]]);
  expect(plan(renderable(p, turntables), 0)).toEqual([]);
  expect(renderable(p, 3).decks?.sides.some(s => s.on)).toBe(false);
  expect(plan(renderable(p, 3), 0)).toEqual(plan(p, 0));
  d.mix = "garden";
  expect(plan(p, 0).some(v => v.id !== 3)).toBe(true);
});
