import { html } from "../face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 920 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.setDefaultTimeout(4000);
  await p.route("http://localhost/", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  await p.goto("http://localhost/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Jardín");
  await click("Piano roll");
  const note = p.locator(".rollFrame [data-index]");
  await click("Nueva nota");
  await note.first().waitFor();
  assert.equal(await note.count(), 1);
  await note.first().click();
  const pitch0 = (await note.first().boundingBox()).y;
  await p.keyboard.press("ArrowUp");
  await p.waitForTimeout(160);
  const pitch1 = (await note.first().boundingBox()).y;
  assert.ok(pitch1 < pitch0);
  const before = await note.first().boundingBox();
  await p.keyboard.press("Shift+ArrowRight");
  await p.waitForTimeout(160);
  const after = await note.first().boundingBox();
  assert.ok(after.width > before.width);
  await p.keyboard.press("Delete");
  assert.equal(await note.count(), 0);
  await p.keyboard.press("Control+z");
  await note.first().waitFor();
  await click("Fijar las cinco pistas");
  // The written note takes the first beat of every bar, in place of the chord.
  assert.equal(await note.count(), 4);
  await click("Lead");
  await p.locator(".rollFrame").scrollIntoViewIfNeeded();
  await p.screenshot({ path: "dist/roll.png" });
  const current = await note.count();
  await note.nth(2).click();
  await p.keyboard.press("Delete");
  assert.equal(await note.count(), current - 1);
  await click("Drums");
  await p.setViewportSize({ width: 360, height: 740 });
  await p.locator(".rollFrame").scrollIntoViewIfNeeded();
  await p.screenshot({ path: "dist/roll-mobile.png" });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    360,
  );
  await click("Volver al patrón");
  await click("Pad");
  assert.equal(await note.count(), 1);
  await p.reload();
  await click("Piano roll");
  assert.equal(await note.count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "Piano roll · pencil, keyboard, resize, undo, edit frozen take and recover pattern",
  );
} finally {
  await b.close();
}
