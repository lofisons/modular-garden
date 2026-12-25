import { html, by, desktop, named, chord, key, tempo } from "./face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1240, height: 940 },
  });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err));
  await page.addInitScript(() => {
    const input = { id: "fake", type: "input", state: "connected" };
    window.access = { inputs: new Map([["fake", input]]) };
    navigator.requestMIDIAccess = async () => window.access;
    window.send = (data) => input.onmidimessage({ data });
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
  await click("Bloom en vivo");
  await click("Bajo");
  const header = page.locator(chord);
  const check = async (name) => {
    await page.waitForFunction(
      ([at, n]) => document.querySelector(at)?.textContent === n,
      [chord, name],
    );
  };
  await page.keyboard.down("e");
  await page.keyboard.down("1");
  await check("C");
  await page.keyboard.down("f");
  await check("Cadd9");
  await page.keyboard.down("s");
  await check("Cmaj9");
  await page.keyboard.press("]");
  await page.screenshot({ path: "dist/live.png", fullPage: true });
  await page.keyboard.up("1");
  await check("—");
  for (const n of ["e", "s", "f"]) await page.keyboard.up(n);
  await click("Hold");
  await page.locator(key(48)).click();
  assert.notEqual(await header.textContent(), "—");
  await click("Capturar 0/16");
  await click("Soltar");
  await check("—");
  await (desktop ? click("Nota") : page.getByRole("radio", { name: "Nota" }).click());
  await click("MIDI");
  await page.getByText("MIDI · 1").waitFor();
  await page.evaluate(() => window.send([144, 64, 110]));
  await check("E");
  await page.evaluate(() => {
    window.send([176, 64, 127]);
    window.send([128, 64, 0]);
  });
  await check("E");
  await page.evaluate(() => window.send([176, 64, 0]));
  await check("—");
  await click("Mapear");
  const map = page.locator(".hands select");
  await map.selectOption({ label: "Tempo" });
  await click("Aprender");
  const send = (data) => page.evaluate((data) => window.send(data), data);
  await send([176, 20, 9]);
  await send([176, 20, 13]);
  await page.getByText(/acerca el control/).waitFor();
  assert.equal(await tempo(page), "78");
  await send([176, 20, 32]);
  await send([176, 20, 90]);
  for (let i = 0; i < 40 && (await tempo(page)) !== "142"; i++)
    await page.waitForTimeout(50);
  assert.equal(await tempo(page), "142");
  await map.selectOption({ label: "Maj" });
  await click("Aprender");
  await send([144, 38, 100]);
  await send([128, 38, 0]);
  await send([144, 38, 100]);
  await send([144, 64, 80]);
  await check("E");
  await send([144, 64, 0]);
  await send([128, 38, 0]);
  await check("—");
  await click("Quitar mapa Maj");
  await click("Mapear");
  await page.evaluate(() => window.send([144, 64, 80]));
  await check("E");
  await page.evaluate(() => {
    const port = window.access.inputs.get("fake");
    port.state = "disconnected";
    window.access.onstatechange({ port });
  });
  await check("—");
  await page.keyboard.down("2");
  await check("C♯");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await check("—");
  await page.setViewportSize({ width: 390, height: 800 });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await click("Jardín");
  assert.equal(await page.locator(by(".progression-of .chord-face", ".slots button:enabled")).count(), 1);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
