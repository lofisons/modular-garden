import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import { Deck, type Host } from "./deck";
import { orders, perform, readAction } from "./commands";
import { fillBank } from "../src/bank";
import { factoryDisc, listen, press } from "../src/decks";
import { examples } from "../src/examples";
import { growth, presets } from "../src/music";
import { decode, encode, initial, type Book } from "../src/project";
import { chordAt } from "../src/roots";
import { plan as score } from "../src/score";

fillBank(new Uint8Array(readFileSync("src/bank/sounds.bin")));
const mine = press(
  { rate: 8000, sides: [0, 1].map(() => new Float32Array(16000).fill(0.2)) },
  { name: "Mi voz", beats: 4 },
);
const samples: Record<string, object> = {
  "tempo.set": { bpm: 70, bars: 4 },
  "key.set": { root: "F#", scale: "minor" },
  "chords.set": {
    chords: [
      { root: "D", kind: "min", color: "9" },
      { root: "Bb", kind: "maj", color: "maj9" },
      { root: "C", kind: "sus2" },
    ],
  },
  "melody.set": { steps: [0, -1, 4, 2, -1, 7, 4, -1] },
  "pattern.vary": { track: "drums", amount: 0.3 },
  "drums.set": { row: "hat", steps: "x.o.x.o.x.o.x.oo", swing: 20 },
  "drums.euclid": { row: "rim", hits: 5, turn: 2 },
  "drums.row": { row: "kick", on: "no" },
  "track.notes": {
    track: "bass",
    steps: 32,
    notes: [
      { at: 0, pitch: "D2", len: 3 },
      { at: 20, pitch: 45, len: 2, vel: 0.6 },
    ],
  },
  "carol.set": { name: "noche-de-paz", part: 1 },
  "track.mode": { track: "lead", mode: "arp" },
  "track.sound": { track: "pad", sound: "Bruma" },
  "sound.dress": { name: "chimenea", bars: 4 },
  "mix.set": { track: "air", level: 30, bars: 4 },
  "mix.pan": { track: "lead", pan: -30 },
  "filter.set": { cutoff: 900, bars: 8 },
  "space.set": { echo: 40, room: 60 },
  "envelope.set": { attack: 0.3, decay: 0.4, sustain: 0.6, release: 0.7 },
  "growth.set": { density: 60, memory: 80 },
  "kit.set": { name: "Caoba" },
  "disc.load": { side: "a", name: "neon" },
  "disc.play": { side: "a", on: "no" },
  "disc.cross": { to: 40, bars: 4 },
  "disc.set": { side: "b", tone: -30, echo: 20, bars: 2 },
  "disc.speed": { side: "a", speed: 80 },
  "disc.edit": { side: "a", from: 0.5, to: 2.5, do: ["reverse", "loud"] },
  "disc.slice": { side: "a" },
  "seed.load": { name: "marea" },
  "motif.keep": { name: "inicio" },
  "motif.recall": { name: "inicio" },
  "palette.set": { name: "nord", mode: "dark" },
  "title.set": { title: "Lluvia" },
};
let book: Book, playing: boolean, position: number, deck: Deck, saved: Book[];
let host: Host;
beforeEach(() => {
  vi.useRealTimers();
  book = initial(presets[0].patch);
  playing = false;
  position = 0;
  saved = [];
  host = {
    book: () => book,
    adopt: (b) => void (book = b),
    playing: () => playing,
    song: () => false,
    position: () => position,
    start: () => void (playing = true),
    audio: () => "running",
    level: () => -20,
    palettes: () => ["nord"],
    palette: () => {},
    seed: async () => examples[1],
    crate: () => ["Mi voz"],
    disc: async (name) => {
      if (name !== "Mi voz") throw Error("No disc called " + name);
      return mine;
    },
    save: async (b) => void saved.push(b),
    back: async (b) => void saved.push(b),
    changed: () => {},
  };
  deck = new Deck(host);
});
const plan = (actions: object[], rest = {}) =>
  deck.call("plan", { dj: "AME", actions, ...rest }) as Promise<{
    atBar: number;
  }>;
function play(from: number, to: number) {
  for (let step = from * 16; step < to * 16; step += 4) {
    position = step;
    deck.beat(step);
  }
}
const start = async () => {
  await deck.call("take_decks", { dj: "AME" });
  await deck.call("start_music", { dj: "AME" });
};

test("every order lands on every seed and survives a .garden", () => {
  expect(Object.keys(samples).sort()).toEqual(Object.keys(orders).sort());
  for (const seed of [initial(presets[1].patch), ...examples])
    for (const [op, args] of Object.entries(samples)) {
      const from = op.startsWith("disc.")
        ? perform(seed.patch, readAction({ op: "disc.load", side: "a", name: "Tunel" }), 0).patch!
        : seed.patch;
      const { patch } = perform(from, readAction({ op, ...args }), 5);
      const next = { ...seed, patch: patch! };
      expect(decode(encode(next)).patch.bpm).toBe(next.patch.bpm);
      for (let t = 0; t < 64; t++)
        for (const v of score(patch!, t)) expect(v.n).toBeGreaterThanOrEqual(0);
    }
});
test("a wrong order says what it wanted", () => {
  expect(() =>
    readAction({ op: "mix.set", track: "bass", level: 100 }),
  ).toThrow("mix.set.level: expected 0..85");
  expect(() => readAction({ op: "mix.set", trak: "bass" })).toThrow("trak");
  expect(() => readAction({ op: "constructor" })).toThrow("op");
  expect(() =>
    readAction({ op: "drums.set", row: "hat", steps: "x-x-" }),
  ).toThrow("steps");
});
test("a progression starts on the bar where it lands", async () => {
  await start();
  play(0, 1);
  const { atBar } = await plan([
    { op: "chords.set", ...samples["chords.set"] },
  ]);
  expect(atBar).toBe(5);
  play(1, 5);
  const names = [4, 5, 6, 7].map(
    (bar) => chordAt(book.patch.garden!, bar * 16)!.name,
  );
  expect(names).toEqual(["Dm9", "A♯maj9", "Csus2", "Dm9"]);
  expect(deck.state().garden.chords).toEqual(["Dm9", "A♯maj9", "Csus2"]);
  expect(deck.state().garden.chordNow).toBe(1);
});
test("a loop starts on the bar where it lands", () => {
  const { patch } = perform(
    book.patch,
    readAction({
      op: "track.notes",
      track: "bass",
      steps: 12,
      notes: [{ at: 0, pitch: 38, len: 1 }],
    }),
    5,
  );
  expect(
    score(patch!, 80)
      .filter((v) => v.id === 2)
      .map((v) => v.n),
  ).toEqual([38]);
  expect(score(patch!, 84).filter((v) => v.id === 2)).toEqual([]);
});
test("all of a plan or nothing of it", async () => {
  await start();
  play(0, 1);
  const before = book;
  await plan([
    { op: "tempo.set", bpm: 90 },
    { op: "motif.recall", name: "nadie" },
  ]);
  play(1, 5);
  expect(book).toBe(before);
  expect(deck.log.at(-1)).toMatchObject({ failed: true });
});
test("a glide arrives, and a hand on the fader ends it", async () => {
  await start();
  play(0, 1);
  await plan([{ op: "mix.set", track: "bass", level: 9, bars: 4 }], {
    atBar: 2,
  });
  play(1, 3);
  const half = book.patch.levels[2];
  expect(half).toBeLessThan(49);
  expect(half).toBeGreaterThan(9);
  play(3, 6);
  expect(book.patch.levels[2]).toBe(9);
  await plan([{ op: "mix.set", track: "bass", level: 60, bars: 4 }]);
  play(6, 9);
  book = { ...book, patch: { ...book.patch, levels: [61, 52, 20, 39] } };
  play(9, 14);
  expect(book.patch.levels[2]).toBe(20);
  expect(deck.revision).toBe(1);
});
test("a person has priority", async () => {
  await start();
  play(0, 1);
  await plan([{ op: "tempo.set", bpm: 90 }], { expectedRevision: 0 });
  book = {
    ...book,
    patch: {
      ...book.patch,
      growth: { ...growth(), locks: [false, false, true, false, false] },
    },
  };
  play(1, 5);
  expect(book.patch.bpm).toBe(78);
  await expect(
    plan([{ op: "mix.set", track: "bass", level: 5 }]),
  ).rejects.toThrow("a person fixed bass");
  await plan([{ op: "tempo.set", bpm: 90 }]);
  deck.lend(false);
  play(5, 9);
  expect(book.patch.bpm).toBe(78);
  await expect(plan([{ op: "tempo.set", bpm: 90 }])).rejects.toThrow("person");
  expect(deck.state().open).toBe(false);
});
test("two DJs take turns", async () => {
  await start();
  await deck.call("take_decks", { dj: "YORU" });
  await expect(
    deck.call("plan", { dj: "YORU", actions: [{ op: "tempo.set", bpm: 60 }] }),
  ).rejects.toThrow("AME is on the decks");
  const turn = deck.call("wait", { dj: "YORU" });
  await deck.call("hand_over", { dj: "AME" });
  expect(await turn).toMatchObject({ decks: { dj: "YORU", yours: true } });
  vi.useFakeTimers({ now: Date.now() + 11 * 60000 });
  expect(await deck.call("take_decks", { dj: "KIRI" })).toMatchObject({
    decks: { dj: "KIRI" },
  });
});
test("a motif comes back in the bar it is asked for", async () => {
  await start();
  play(0, 1);
  await plan(
    [
      { op: "chords.set", ...samples["chords.set"] },
      { op: "motif.keep", name: "a" },
    ],
    { atBar: 3 },
  );
  play(1, 4);
  await plan([{ op: "chords.set", chords: [{ root: "A", kind: "min" }] }], {
    atBar: 6,
  });
  await plan([{ op: "motif.recall", name: "a" }], { atBar: 9 });
  play(4, 10);
  expect(chordAt(book.patch.garden!, 8 * 16)!.name).toBe("Dm9");
  expect(chordAt(book.patch.garden!, 9 * 16)!.name).toBe("A♯maj9");
});
test("one plan per bar, none in the past, none after a restart", async () => {
  await start();
  play(0, 4);
  await expect(
    plan([{ op: "tempo.set", bpm: 90 }], { atBar: 4 }),
  ).rejects.toThrow("soonest");
  await plan([{ op: "tempo.set", bpm: 90 }], { atBar: 8 });
  await expect(
    plan([{ op: "tempo.set", bpm: 80 }], { atBar: 8 }),
  ).rejects.toThrow("already has a plan");
  play(0, 9);
  expect(book.patch.bpm).toBe(78);
});
test("the person's garden is kept before the first set", async () => {
  await start();
  await deck.call("take_decks", { dj: "AME" });
  expect(saved).toHaveLength(1);
  await deck.call("harvest", { dj: "AME", title: "Lluvia" });
  expect(saved[1].title).toBe("Lluvia");
});
test("text for the air has no control characters", () => {
  const a = readAction({ op: "title.set", title: "Llu\nvia\u202e hoy" });
  expect(a.args.title).toBe("Llu via hoy");
});
test("an agent mixes, edits and samples discs", async () => {
  await start();
  play(0, 1);
  await expect(
    plan([{ op: "disc.load", side: "a", name: "Nada" }]),
  ).rejects.toThrow("No disc called Nada");
  await expect(plan([{ op: "disc.slice", side: "b" }])).rejects.toThrow(
    "disc.load first",
  );
  await plan(
    [
      { op: "disc.load", side: "a", name: "Neon" },
      { op: "disc.load", side: "b", name: "Mi voz", play: "no" },
      { op: "disc.edit", side: "b", from: 0.5, to: 1.5, do: ["reverse"] },
      { op: "disc.cross", to: 100, bars: 2 },
    ],
    { atBar: 3 },
  );
  play(1, 3);
  const { sides } = book.patch.decks!;
  expect(sides[0]).toMatchObject({ on: true, clip: { hash: factoryDisc("Neon")!.hash } });
  expect(sides[1]).toMatchObject({ on: false, clip: { beats: 2, n: 8000, to: 1 } });
  expect(listen(sides[1].clip!).sides[0]).toHaveLength(8000);
  play(3, 5);
  expect(book.patch.decks!.cross).toBe(100);
  expect(deck.state().garden.turntables).toMatchObject({
    a: { disc: "Neon", bpm: 124, on: true },
    b: { disc: "Mi voz", beats: 2, seconds: 1 },
  });
  await plan([{ op: "disc.slice", side: "a", row: "snare" }], { atBar: 6 });
  play(5, 6);
  expect(book.patch.kit!.rows[1].clip!.name).toBe("Neon");
});
