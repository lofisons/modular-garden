import { html, by, desktop, named, key, pick, chosen } from "./face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1220, height: 1060 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(4500);
  await page.addInitScript(() => {
    window.started = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.started.push(
        Math.round(69 + 12 * Math.log2(this.frequency.value / 440)),
      );
      return start.apply(this, args);
    };
  });
  await page.route("http://localhost/", (route) =>
    route.fulfill({
      path: html,
      contentType: "text/html",
    }),
  );
  await page.goto("http://localhost/");
  const click = (name) =>
    page.getByRole("button", { name: named(name), exact: true }).click();
  const mode = (name, m) => pick(page, "Modo " + name, m);
  const wait = async (i, n) =>
    page.waitForFunction(
      ([i, n]) =>
        document.querySelectorAll(".routesLive output")[i]?.textContent === n,
      [i, n],
    );
  await click("Bloom en vivo");
  await click("Conectar ensamble");
  await mode("Lead", "Arp");
  await mode("Aire", "Follow");
  if (desktop) {
    await click("Ida y vuelta");
    await click("1/16");
  } else {
    await pick(page, "Dirección del arpegio", "↕");
    await pick(page, "Velocidad del arpegio", "1/16");
  }
  await click("Hold");
  await page.locator(by(".kind-of", ".modifiers button")).nth(2).click();
  await page.locator(key(48)).click();
  await wait(0, "C3 E3 G3");
  await wait(1, "C2");
  await wait(3, "G4");
  await wait(2, "E3");
  await page.screenshot({ path: "dist/ensemble.png", fullPage: true });
  await page.keyboard.press("]");
  await wait(0, "E3 G3 C4");
  await wait(1, "C2");
  await wait(3, "C5");
  const starts = await page.evaluate(() => window.started);
  assert.equal(starts.filter((n) => n === 36).length, 1);
  assert.ok(starts.includes(60) && starts.includes(72));
  await mode("Bajo", "Manual");
  await wait(1, "Desconectado");
  await mode("Pad", "Loop");
  await wait(0, "Patrón propio");
  await click("Capturar 0/16");
  await click("Soltar");
  await wait(2, "—");
  await wait(3, "—");
  await mode("Pad", "Follow");
  await mode("Bajo", "Follow");
  await click("▶ Tocar");
  await wait(0, "E3 G3 C4");
  await click("Hold");
  await page.locator(key(53)).click();
  await wait(1, "F2");
  await click("Soltar");
  await wait(1, "C2");
  await click("■ Detener");
  await page.reload();
  await click("Bloom en vivo");
  assert.equal(await chosen(page, "Modo Lead"), "Arp");
  await page.setViewportSize({ width: 390, height: 800 });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
