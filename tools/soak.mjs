// Let the clock run longer than the audio history. Use SOAK=900 for a 15 minute rehearsal.
import { html } from "./face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox", "--enable-precise-memory-info"],
});
try {
  const p = await browser.newPage();
  const errors = [];
  p.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  await p.route("http://localhost/", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  await p.addInitScript(() => {
    window.observation = { started: 0, ended: 0 };
    const start = AudioScheduledSourceNode.prototype.start;
    for (const klass of [OscillatorNode, AudioBufferSourceNode]) {
      const run = klass.prototype.start || start;
      klass.prototype.start = function (...args) {
        window.observation.started++;
        this.addEventListener("ended", () => window.observation.ended++, {
          once: true,
        });
        return run.apply(this, args);
      };
    }
    const Audio = window.AudioContext;
    window.AudioContext = class extends Audio {
      constructor(...args) {
        super(...args);
        window.context = this;
      }
    };
  });
  await p.goto("http://localhost/");
  p.setDefaultTimeout(7500);
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("Sesión");
  await click("Café al sol");
  await click("Repetir canción");
  await click("▶ Tocar canción");
  const start = Date.now(),
    seconds = +(process.env.SOAK || 214),
    stats = [];
  const measure = async () => {
    const sample = await p.evaluate(() => ({
      time: +window.context.currentTime.toFixed(3),
      active: window.observation.started - window.observation.ended,
      played: window.observation.started,
      scene: document.querySelector(".banner b")?.innerText,
      meter: document.querySelector(".count").textContent,
      heap: Math.round(performance.memory.usedJSHeapSize / 1048576),
      memory: [...document.querySelectorAll(".caption span")].find((e) =>
        e.innerText.includes("MEMORIA"),
      )?.innerText,
    }));
    const ms = (Date.now() - start) / 1000;
    assert.ok(
      sample.active < 144,
      "Unexpected count of active audio nodes " + sample.active,
    );
    assert.ok(sample.played > (stats.at(-1)?.played || 0), "Clock stopped");
    assert.ok(sample.time > ms * 0.93, "Audio clock falling behind");
    assert.ok(sample.scene?.includes("CANCIÓN"));
    assert.deepEqual(errors, []);
    console.log(sample);
    stats.push(sample);
  };
  while (Date.now() - start < seconds * 1000 - 500) {
    await p.waitForTimeout(
      Math.min(19000, seconds * 1000 - (Date.now() - start)),
    );
    await measure();
  }
  await click("■ Detener canción");
  const n = Math.floor(Math.min(32, (seconds * 76) / 240));
  const bars = [32, 16, 8, 4, 2, 1].find((x) => x <= n) || 1;
  await p.getByLabel("Últimos").selectOption(String(bars));
  if (process.env.ON_BAR)
    await p
      .getByRole("combobox", { name: "Corte", exact: true })
      .selectOption("bars");
  const wav = p.waitForEvent("download");
  await click("Guardar audio en vivo");
  await (await wav).saveAs("dist/soak.wav");
  const audio = readFileSync("dist/soak.wav");
  const lost = await p
    .getByText(/último WAV en vivo faltaron/)
    .allTextContents();
  console.log(lost.length ? lost[0] : "No capture warning");
  const length = (audio.length - 44) / (4 * audio.readUInt32LE(24));
  assert.ok(
    Math.abs(length - (240 * bars) / 76) < 0.2,
    "Wrong harvest length " + length,
  );
  let silent = 0,
    peak = 0,
    run = 0;
  for (let j = 44; j < audio.length; j += 4) {
    const v = Math.abs(audio.readInt16LE(j));
    peak = Math.max(peak, v);
    if (!v) run++;
    else run = 0;
    silent = Math.max(silent, run);
  }
  assert.ok(peak > 1500 && peak < 32768, "Unusable level");
  assert.ok(silent < audio.readUInt32LE(24) * 0.5, "Unexpected gaps");
  await click("Recuperar notas");
  await p.getByLabel("Evento de cosecha").waitFor();
  await p.waitForTimeout(400);
  await p.reload();
  await p.getByLabel("Evento de cosecha").waitFor();
  console.log({
    length,
    peak,
    silentFrames: silent,
    events: await p.getByLabel("Evento de cosecha").locator("option").count(),
  });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
