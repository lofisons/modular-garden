import { html, by } from "./face.mjs";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1320, height: 960 },
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e);
    console.error(e);
  });
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route("http://localhost/", (route) =>
    route.fulfill({
      path: html,
      contentType: "text/html",
    }),
  );
  await page.goto("http://localhost/");
  await page.evaluate(() => document.fonts.ready);
  page.setDefaultTimeout(3500);
  const click = async (re) =>
    page.getByRole("button", { name: re }).first().click();
  await click(/^Jardín$/);
  await click(/Capturar/);
  for (const key of "6415") await page.keyboard.press(key);
  await click(/Terminar/);
  assert.equal(await page.locator(".slots button:enabled").count(), 4);
  await click(/^Bajo$/);
  await page.getByText(/Tocar/).first().click({ timeout: 4000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: "dist/app.png", fullPage: true });
  await click(/Grabar teclas/);
  await page.keyboard.down("a");
  await page.waitForTimeout(320);
  await page.keyboard.up("a");
  await click(/Fin de toma/);
  assert.equal(await page.locator(".sequenceCells button:enabled").count(), 1);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.screenshot({ path: "dist/phone.png", fullPage: true });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.setViewportSize({ width: 1320, height: 960 });
  await page.reload();
  assert.equal(await page.locator(".slots button:enabled").count(), 4);
  await click(/^Bajo$/);
  assert.equal(await page.locator(".sequenceCells button:enabled").count(), 1);
  await click(/Tocar/);
  const wait = page.waitForEvent("download", { timeout: 10000 });
  await page.getByText(/WAV/).first().click();
  await (await wait).saveAs("dist/music.wav");
  // Isolate the captured piano roll from all generated parts.
  await page.getByLabel("Modo de pista").selectOption("Loop");
  await click(/^Solo Bajo$/);
  await page.getByLabel("Compases para exportar").selectOption("1");
  const capture = page.waitForEvent("download");
  await page.locator(".actions button").last().click();
  await (await capture).saveAs("dist/bass.wav");
  const solo = readFileSync("dist/bass.wav").subarray(44);
  assert.equal(solo.length, Math.ceil(44100 * (240 / 78 + 2.5)) * 4);
  assert(solo.some((v) => v !== 0));
  await click(/^Solo Bajo$/);
  await page.getByLabel("Compases para exportar").selectOption("8");
  await click(/Panel de sonido/);
  const jack = (i) => page.locator('[data-jack="' + i + '"]');
  const pcm = readFileSync("dist/music.wav").subarray(44);
  assert(pcm.some((v) => v !== 0));
  for (const [src, dst] of [
    [0, 4],
    [1, 6],
    [2, 7],
    [3, 5],
  ]) {
    await jack(src).click();
    await jack(dst).click();
  }
  const muted = page.waitForEvent("download", { timeout: 10000 });
  await page.locator(".actions button").last().click();
  await (await muted).saveAs("dist/muted.wav");
  const silence = readFileSync("dist/muted.wav").subarray(44);
  assert.equal(silence.length, pcm.length);
  assert(silence.every((v) => v === 0));
  await page
    .locator(".bar select")
    .first()
    .selectOption({ label: "Jardín de lluvia" });
  await jack(0).click();
  await jack(5).click();
  assert.match(await jack(0).getAttribute("aria-label"), /ECO/);
  await jack(0).click();
  await jack(5).click();
  assert.match(await jack(0).getAttribute("aria-label"), /libre/);
  await jack(0).dragTo(jack(6));
  assert.match(await jack(0).getAttribute("aria-label"), /SALA/);
  await page.keyboard.press("a");
  await page
    .locator(".bar select")
    .first()
    .selectOption({ label: "Nubes de papel" });
  await page
    .getByRole("button", { name: by("Ultramar", "Orchid"), exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 800 });
  await page.screenshot({ path: "dist/mobile.png", fullPage: true });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.getByText(/Detener/).click();
  await page.reload();
  assert.equal(
    await page.locator(".bar select").first().inputValue(),
    "Nubes de papel",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
