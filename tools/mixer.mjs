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
  const p = await browser.newPage({
    viewport: { width: 1300, height: 905 },
    acceptDownloads: true,
  });
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("http://localhost/", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  await p.goto("http://localhost/");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("Jardín");
  const bars = ".strips .lofi-level .bar";
  const stereo = '[data-slot="stereo-meter-bar"]';
  const slots = async (s) =>
    p
      .locator(s)
      .evaluateAll((els) =>
        els.map((e) => [e.offsetHeight, e.offsetWidth, e.style.transform]),
      );
  const read = async (s, condition) =>
    p.waitForFunction(
      ([s, condition]) => {
        const values = [...document.querySelectorAll(s)].map((e) =>
          parseFloat(e.style.transform.slice(7)),
        );
        return (
          values.length > 0 &&
          (condition === "on"
            ? values.some((v) => v > 0.08)
            : condition === "stereo"
              ? values.length === 2 && values.every((v) => v > 0.08)
              : values.every((v) => v === 0))
        );
      },
      [s, condition],
    );
  await read(bars, "off");
  const levels = await slots(bars);
  assert.equal(levels.length, 5);
  for (const [height, width] of levels)
    assert.ok(
      height > 55 && width >= 2,
      "Unusable meter " + JSON.stringify(levels),
    );
  await click("▶ Tocar");
  await read(bars, "on");
  await click("Solo Pad");
  await p.waitForFunction(
    (s) =>
      [...document.querySelectorAll(s)].every((e, i) =>
        i === 1
          ? parseFloat(e.style.transform.slice(7)) > 0.03
          : e.style.transform === "scaleY(0)",
      ),
    bars,
  );
  await click("Solo Pad");
  await click("Panel de sonido");
  await read(stereo, "stereo");
  await click("■ Detener");
  await read(stereo, "off");
  await click("Jardín");
  await read(bars, "off");
  await click("▶ Tocar");
  await read(bars, "on");
  await click("■ Detener");
  await click("Sesión");
  const normalize = p.getByRole("checkbox", { name: /Pico WAV/ });
  assert.equal(await normalize.isChecked(), false);
  const bounds = await normalize.boundingBox();
  assert.equal(bounds.width, bounds.height);
  await normalize.check();
  const downloading = p.waitForEvent("download", { timeout: 30000 });
  await click("Mezcla WAV");
  const wav = readFileSync(await (await downloading).path());
  let peak = 0;
  for (let j = 44; j < wav.length; j += 2)
    peak = Math.max(peak, Math.abs(wav.readInt16LE(j)) / 32767);
  const db = 20 * Math.log10(peak);
  assert.ok(Math.abs(db + 1) < 0.001, "Unexpected peak: " + db);
  assert.deepEqual(errors, []);
  console.log(
    "Live mixer, solo, stereo, stop/restart, linked WAV peak",
    db.toFixed(3),
    "dBFS",
  );
} finally {
  await browser.close();
}
