import { show, html, by, desktop, named, chord, key } from "./face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(5100);
  await page.route("http://localhost/", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  await page.goto("http://localhost/");
  await page.evaluate(() => document.fonts.ready);
  const click = (name) =>
    page.getByRole("button", { name: named(name), exact: true }).first().tap();
  const read = () => page.locator(chord).first().textContent();
  // On a phone of the web it is under the dots.
  if (!desktop) await click("Más controles");
  await click("Enfocar");
  const sizes = [
    [390, 844],
    [320, 568],
    [360, 740],
    [412, 830],
    [768, 1024],
    [740, 360],
    [844, 390],
    [1024, 768],
    [1366, 768],
  ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const metrics = await page.evaluate((keys) => {
      const rect = (el) => Math.round(el.getBoundingClientRect().bottom);
      return {
        right: document.documentElement.scrollWidth,
        base: rect(document.querySelector(keys)),
        record: rect(document.querySelector(".recordDock button")),
        cuts: [...document.querySelectorAll("button,select")]
          .filter((b) => b.clientWidth > 0 && b.clientWidth < b.scrollWidth - 3)
          .map((b) => b.innerText),
      };
    }, by(".live-keys", ".liveKeys"));
    console.log(width, metrics);
    assert.ok(metrics.right <= width);
    assert.ok(metrics.record <= height);
    assert.ok(metrics.base <= height, "El teclado debe quedar a la vista");
    assert.deepEqual(metrics.cuts, []);
    if (process.env.SHOTS || width === 360 || width === 844)
      await page.screenshot({ path: "dist/focus-" + width + ".png" });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Fijar");
  await click("● Grabar");
  // Press a modifier with one finger and slide a second finger up the keyboard.
  const session = await page.context().newCDPSession(page);
  const finger = async (node, id, y = 0.75) => {
    const rect = await node.boundingBox();
    return { x: rect.x + rect.width * 0.5, y: rect.y + rect.height * y, id };
  };
  const touch = async (type, ...touchPoints) => {
    await session.send("Input.dispatchTouchEvent", { type, touchPoints });
    await page.waitForTimeout(80);
  };
  const modifier = await finger(page.locator(by(".kind-of", ".modifiers button")).nth(2), 1),
    c = await finger(page.locator(key(48)), 2),
    f = await finger(page.locator(key(53)), 2),
    ninth = await finger(page.locator(by(".kind-of", ".modifiers button")).last(), 3);
  await touch("touchStart", modifier);
  await touch("touchStart", modifier, c);
  assert.equal(await read(), "C");
  await touch("touchStart", modifier, c, ninth);
  assert.equal(await read(), "Cadd9");
  await touch("touchMove", modifier, f, ninth);
  assert.equal(await read(), "Fadd9");
  await touch("touchEnd");
  assert.equal(await read(), "—");
  await click("■ Guardar");
  await click("Pulsar");
  await click("← Volver");
  assert.ok((await page.locator(".chordTape button").count()) >= 2);
  await click("Manual");
  await page.keyboard.press("1");
  await click("Cerrar");
  assert.equal(await read(), "—");
  await page.locator(key(48)).focus();
  await page.keyboard.down("Enter");
  assert.notEqual(await read(), "—");
  await page.keyboard.up("Enter");
  assert.equal(await read(), "—");
  await page.keyboard.press("ArrowRight");
  assert.equal(
    await page.evaluate(
      () =>
        document.activeElement.dataset.pitch ??
        document.activeElement.dataset.note,
    ),
    "49",
  );
  await click("Sesión");
  await click("Café al sol");
  await show(page, "Canción");
  await click("▶ Tocar canción");
  await click("Bloom en vivo");
  await page.keyboard.down("1");
  await page.waitForTimeout(160);
  assert.equal(await read(), "—");
  await page.keyboard.up("1");
  await page.keyboard.press("Escape");
  await page.getByText("Silencio · Esc").waitFor();
  assert.deepEqual(errors, []);
  console.log("Focus layout, touch chords, glide, key release and song lock");
} finally {
  await browser.close();
}
