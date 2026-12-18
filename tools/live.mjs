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
      path: "dist/Modular-Garden.html",
      contentType: "text/html",
    }),
  );
  await page.goto("http://localhost/");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Bloom en vivo");
  await click("Bajo");
  const header = page.locator(".instrument .readout strong");
  const check = async (name) => {
    await page.waitForFunction(
      (n) =>
        document.querySelector(".instrument .readout strong")?.textContent ===
        n,
      name,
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
  await page.locator(".liveKeys button").first().click();
  assert.notEqual(await header.textContent(), "—");
  await click("Capturar 0/16");
  await click("Soltar");
  await check("—");
  await click("Nota");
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
  assert.equal(await page.locator(".slots button:enabled").count(), 1);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
