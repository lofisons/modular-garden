// node lab/check.mjs · two DJs play a short set through the door, in a browser.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openDoor } from "./dist/door/door.js";
import { call } from "./mg.mjs";
const door = await openDoor(
  fileURLToPath(new URL("dist/app", import.meta.url)),
  47900,
);
const say = (name, args) => call(name, args, door.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
try {
  await assert.rejects(say("get_garden"), /not open/);
  const p = await browser.newPage({
    viewport: { width: 1360, height: 765 },
    deviceScaleFactor: 2,
  });
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  // Headless Chromium lets every page sound. Hold it as a desktop browser does.
  await p.addInitScript(() => {
    let touched = false;
    addEventListener("pointerdown", () => (touched = true), true);
    const { resume, suspend } = AudioContext.prototype;
    AudioContext.prototype.resume = function () {
      return touched ? resume.call(this) : Promise.resolve();
    };
    const Real = AudioContext;
    window.AudioContext = class extends Real {
      constructor(options) {
        super(options);
        if (!touched) void suspend.call(this);
      }
    };
  });
  await p.goto(door.page);
  await p.getByText(door.url).waitFor();

  // Without a click a browser holds the sound, and the agent is told so.
  await say("take_decks", { dj: "AME" });
  let g = await say("start_music", { dj: "AME" });
  assert.equal(g.transport.sound, "waiting for a click");
  await p.getByRole("button", { name: "Al aire" }).click();
  await p.locator("dialog.onAir").click();
  await p.waitForTimeout(2600);
  g = await say("get_garden", { dj: "AME" });
  assert.equal(g.transport.sound, "running");
  assert.ok(g.decks.yours && g.transport.levelDb > -60, "no sound");

  await say("plan", {
    dj: "AME",
    atBar: g.transport.bar + 1,
    actions: [
      { op: "seed.load", name: "cafe" },
      { op: "tempo.set", bpm: 160 },
      { op: "title.set", title: "Llovizna" },
      { op: "motif.keep", name: "inicio" },
      { op: "palette.set", name: "nord", mode: "dark" },
    ],
  });
  const at = g.transport.bar + 1;
  g = await say("wait", { dj: "AME", untilBar: at + 1 });
  assert.equal(g.garden.title, "Llovizna");
  assert.equal(g.transport.bpm, 160);
  const plan = await say("plan", {
    dj: "AME",
    actions: [
      { op: "filter.set", cutoff: 500, bars: 2 },
      { op: "drums.set", row: "hat", steps: "x.o.x.o.x.o.x.oo" },
      {
        op: "chords.set",
        chords: [
          { root: "D", kind: "min", color: "9" },
          { root: "Bb", kind: "maj", color: "maj7" },
        ],
      },
    ],
  });
  await say("take_decks", { dj: "YORU" });
  await assert.rejects(
    say("plan", { dj: "YORU", actions: [{ op: "tempo.set", bpm: 60 }] }),
    /AME is on the decks/,
  );
  const turn = say("wait", { dj: "YORU" });
  g = await say("wait", { dj: "AME", untilBar: plan.atBar + 2 });
  assert.equal(g.garden.filter.cutoff, 500);
  assert.equal(g.garden.chords[0], "Dm9");
  await p.screenshot({ path: "lab/dist/air.png" });
  await say("hand_over", { dj: "AME" });
  assert.ok((await turn).decks.yours);

  // The picture is alive.
  const same = await p.evaluate(async () => {
    const canvas = document.querySelector("dialog.onAir canvas");
    const shot = () => canvas.toDataURL("image/webp", 0.1);
    const a = shot();
    await new Promise((r) => setTimeout(r, 500));
    return a === shot();
  });
  assert.equal(same, false, "the picture does not move");

  // Two records, a new kit and the crossfader, on their bar.
  const spin = await say("plan", {
    dj: "YORU",
    actions: [
      { op: "kit.set", name: "Asfalto" },
      { op: "disc.load", side: "a", name: "Tostador" },
      { op: "disc.load", side: "b", name: "Cafetera" },
      { op: "disc.set", side: "b", tone: 40 },
      { op: "disc.cross", to: 60, bars: 1 },
    ],
  });
  g = await say("wait", { dj: "YORU", untilBar: spin.atBar + 1 });
  assert.match(JSON.stringify(g.garden), /Tostador.*Cafetera/);

  // The person takes the garden back, plays, and lends it again.
  await p.keyboard.press("Escape");
  await say("plan", {
    dj: "YORU",
    actions: [{ op: "mix.set", track: "drums", level: 0 }],
  });
  await p.screenshot({ path: "lab/dist/desk.png" });
  await p.getByRole("button", { name: "Tomar el control" }).click();
  await assert.rejects(
    say("plan", { dj: "YORU", actions: [{ op: "tempo.set", bpm: 60 }] }),
    /A person has the garden/,
  );
  g = await say("get_garden");
  assert.equal(g.open, false);
  assert.equal(g.plans.length, 0);
  assert.ok(g.transport.playing, "the music goes on");
  await p.getByRole("button", { name: "Devolver a los agentes" }).click();
  await say("harvest", { dj: "YORU", title: "Cosecha de prueba" });
  await p.getByRole("button", { name: "Sesión" }).first().click();
  await p
    .locator("b", { hasText: "Cosecha de prueba" })
    .waitFor({ state: "attached" });
  await p
    .locator("b", { hasText: "Antes de los agentes" })
    .waitFor({ state: "attached" });

  // The laboratory films Greenhouse with its sound.
  await p.getByRole("button", { name: "Invernadero" }).click();
  await p.getByRole("button", { name: "● Grabar vídeo" }).click();
  await p.waitForTimeout(2500);
  const film = p.waitForEvent("download");
  await p.getByRole("button", { name: "■ Guardar vídeo" }).click();
  assert.ok((await stat(await (await film).path())).size > 25000);
  await p.keyboard.press("Escape");

  // A second window never plays on top of the first.
  const other = await browser.newPage();
  await other.goto(door.page);
  await other.getByText("otra ventana").waitFor();
  await other.getByRole("button", { name: "Usar esta" }).click();
  await p.getByText("otra ventana").waitFor();
  await p.getByRole("button", { name: "Tocar", exact: true }).waitFor();
  g = await say("get_garden");
  assert.equal(g.transport.playing, false);

  await other.setViewportSize({ width: 320, height: 700 });
  const wide = await other.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  assert.ok(wide <= 0, `overflows ${wide}px at 320`);
  await other.screenshot({ path: "lab/dist/desk-320.png" });
  await other.close();
  await new Promise((r) => setTimeout(r, 200));
  await p.close();
  await new Promise((r) => setTimeout(r, 200));
  await assert.rejects(say("get_garden"), /not open/);
  assert.deepEqual(errors, []);
  console.log("Dos DJs, una persona y dos ventanas · todo en su compás");
} finally {
  await browser.close();
  door.close();
}
