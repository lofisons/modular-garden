// MINUTES=60 node lab/soak.mjs · a scripted resident plays alone for a long time.
// Counts bars against the wall clock: a stall of the audio would leave them behind.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { openDoor } from "./dist/door/door.js";
import { call } from "./mg.mjs";
const minutes = +(process.env.MINUTES ?? 1);
const bpm = 120;
const door = await openDoor(
  fileURLToPath(new URL("dist/app", import.meta.url)),
  47930,
);
const dj = "ENSAYO";
const say = (name, args) => call(name, { dj, ...args }, door.url);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(door.page + "#aire");
  await p.locator("dialog.onAir").waitFor();
  await say("take_decks");
  await say("plan", {
    actions: [
      { op: "seed.load", name: "marea" },
      { op: "tempo.set", bpm },
      { op: "motif.keep", name: "inicio" },
    ],
  });
  let g = await say("start_music");
  const position = () =>
    p
      .evaluate(() => performance.now())
      .then(async (at) => {
        const { transport } = await say("get_garden");
        return { at, bar: transport.bar };
      });
  const heap = () =>
    p.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1048576));
  g = await say("wait", { untilBar: 5 });
  const first = await position(),
    memory = [await heap()];
  let refused = 0,
    quiet = 0,
    turns = 0;
  const moves = [
    () => ({ op: "pattern.vary", track: "drums", amount: 0.2 }),
    () => ({ op: "pattern.vary", track: "lead", amount: 0.2 }),
    () => ({
      op: "mix.set",
      track: pick(["lead", "drums", "air", "bass"]),
      level: pick([0, 25, 45]),
      bars: 4,
    }),
    () => ({ op: "filter.set", cutoff: pick([500, 1200, 2600]), bars: 4 }),
    () => ({ op: "motif.recall", name: "inicio" }),
    () => ({
      op: "chords.set",
      chords: ["D", "Bb", "F", "C"].slice(pick([0, 1, 2])).map((root) => ({
        root,
        kind: pick(["maj", "min"]),
        color: pick(["7", "9", "triad"]),
      })),
    }),
  ];
  while (performance.now() < minutes * 60000) {
    turns++;
    try {
      const { atBar } = await say("plan", {
        actions: [pick(moves)(), pick(moves)()],
      });
      g = await say("wait", { untilBar: atBar + 1 });
    } catch (e) {
      refused++;
      console.log(e.message);
      await say("wait", { untilBar: g.transport.bar + 2 });
    }
    if (g.transport.levelDb < -60) quiet++;
    if (turns % 8 === 0) memory.push(await heap());
  }
  const last = await position();
  const expected = ((last.at - first.at) * bpm) / 240000;
  const failed = g.recent.filter((x) => x.includes("NOT DONE"));
  console.log({
    turns,
    refused,
    quiet,
    bars: last.bar - first.bar,
    expected: Math.round(expected * 100) / 100,
    memoryMB: memory,
    failed,
  });
  assert.ok(
    Math.abs(last.bar - first.bar - expected) < 1.5,
    "the clock stalled",
  );
  assert.deepEqual([...failed, ...errors], []);
  assert.equal(refused, 0);
} finally {
  await browser.close();
  door.close();
}
