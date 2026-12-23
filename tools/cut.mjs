// Play into bar three. Keep the first two bars with exactly the same
// start and end for the stereo recording and the notes in the piano roll.
import { html } from "./face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1000, height: 840 },
  });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  if (process.env.FALLBACK)
    await page.addInitScript(() =>
      Object.defineProperty(BaseAudioContext.prototype, "audioWorklet", {
        value: undefined,
      }),
    );
  // Exercise a real missing block without overloading the runner.
  if (process.env.DROP && !process.env.FALLBACK) {
    await page.addInitScript(() => {
      const Node = window.AudioWorkletNode;
      window.AudioWorkletNode = class extends Node {
        constructor(...args) {
          super(...args);
          if (args[1] !== "garden-tape") return;
          let lost = false;
          this.port.addEventListener("message", (event) => {
            if (
              !lost &&
              event.data?.size === 4096 &&
              event.data.at > args[0].sampleRate * 0.5
            ) {
              lost = true;
              event.stopImmediatePropagation();
            }
          });
        }
      };
    });
  }
  await page.route("http://localhost/", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  await page.goto("http://localhost/");
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const click = (name) => button(name).click();
  const label = (name) => page.getByRole("combobox", { name, exact: true });
  await click("Sesión");
  const bpm = page.locator(".bpm input");
  await bpm.fill("120");
  await bpm.press("Enter");
  await label("Corte").selectOption("bars");
  await label("Últimos").selectOption("2");
  assert.ok(await button("Recuperar notas").isDisabled());
  await click("▶ Tocar");
  await page.waitForFunction(() => {
    const [b, i] = document
      .querySelector(".count")
      .textContent.split("·")
      .map(Number);
    return b === 3 && i >= 6;
  });
  await click("■ Detener");
  await page.getByText(/Corte de 2 compases completos · 4.00 s/).waitFor();
  const save = async () => {
    const wait = page.waitForEvent("download");
    await click("Guardar audio en vivo");
    const wav = readFileSync(await (await wait).path());
    const rate = wav.readUInt32LE(24),
      frames = (wav.length - 44) / 4;
    assert.equal(wav.readUInt32LE(40), frames * 4);
    let peak = 0;
    for (let i = 44; i < wav.length; i += 4)
      peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    assert.ok(peak > 1000);
    return { rate, frames, peak };
  };
  const bars = await save();
  if (process.env.DROP && !process.env.FALLBACK) {
    const report = await page
      .getByText(/último WAV en vivo faltaron/)
      .innerText();
    const loss = Number(report.match(/(\d+) ms/)[1]);
    assert.ok(loss >= Math.ceil(4096000 / bars.rate));
    console.log("Interrupted recording reported", loss, "ms");
  }
  assert.equal(bars.frames, bars.rate * 4);
  await click("Recuperar notas");
  await page.getByText(/eventos · 2 compases/).waitFor();
  const notes = await page
    .getByLabel("Evento de cosecha")
    .locator("option")
    .count();
  assert.ok(notes > 2);
  await click("Volver al patrón");
  await label("Corte").selectOption("free");
  const loose = await save();
  assert.equal(loose.frames, bars.frames);
  await label("Corte").selectOption("bars");
  await label("Últimos").selectOption("8");
  await page.getByText(/Corte de 2 compases completos/).waitFor();
  await click("▶ Tocar");
  await page.waitForFunction(() =>
    document.querySelector(".count").textContent.endsWith("04"),
  );
  assert.ok(await button("Recuperar notas").isDisabled());
  await click("■ Detener");
  assert.deepEqual(errors, []);
  console.log(
    "Halfway through bar 3 · exactly two full bars at 120 BPM",
    bars,
    notes,
    "editable notes",
  );
} finally {
  await browser.close();
}
