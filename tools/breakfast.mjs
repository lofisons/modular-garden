import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { html } from "./face.mjs";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.addInitScript(() => {
    // Measure the actual signal sent to the speakers, after the limiter.
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (...args) {
      if (this instanceof AnalyserNode && args[0] === this.context.destination)
        window.master = this;
      return connect.apply(this, args);
    };
  });
  await p.route("http://localhost/", r => r.fulfill({ path: html, contentType: "text/html" }));
  await p.goto("http://localhost/#plates");
  const click = name => p.getByRole("button", { name, exact: true }).first().click();
  const peak = () => p.evaluate(async () => {
    const samples = new Float32Array(window.master.fftSize);
    let level = 0;
    for (let i = 0; i < 18; i++) {
      window.master.getFloatTimeDomainData(samples);
      for (const x of samples) level = Math.max(level, Math.abs(x));
      await new Promise(r => setTimeout(r, 25));
    }
    return level;
  });
  await click("Desayuno · 82 BPM");
  await p.waitForFunction(() => document.querySelectorAll("[data-turning]").length === 2);
  assert.ok(await peak() > 0.01, "records are audible");
  await click("Cortar en 8 pads");
  await p.locator(".pads .pad").first().waitFor();
  assert.equal(await p.locator(".pads .pad").count(), 8);
  await p.waitForTimeout(1000);
  assert.ok(await peak() > 0.01, "A keeps playing");
  await click("Platos");
  await click("Frenar Plato A");
  await p.waitForTimeout(1400);
  assert.ok(await peak() < 0.0001, "no synth or old rhythm under the cuts");
  await click("Ritmo");
  await click("Grabar pads");
  await p.keyboard.press("z");
  assert.ok(await peak() > 0.003, "pad audio reaches the master");
  for (const key of "x c v a s d f".split(" ")) {
    await p.keyboard.press(key);
    await p.waitForTimeout(100);
  }
  await click("Fin de pads");
  await click("Sesión");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    p.getByRole("button", { name: /\.garden$/ }).first().click(),
  ]);
  const { patch } = JSON.parse(readFileSync(await download.path(), "utf8"));
  assert.equal(patch.bpm, 82);
  assert.equal(patch.decks.mix, "pads");
  assert.deepEqual(patch.decks.sides.map(s => s.clip.name), ["Tostador", "Cafetera"]);
  assert.ok(patch.kit.rows.every(r => Object.keys(r.steps).length === 1));
  assert.deepEqual(errors, []);
  console.log("Breakfast: 82 BPM, decks, isolated pads, 8 recorded slices");
} finally {
  await browser.close();
}
