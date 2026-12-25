import { html, named, show } from "./face.mjs";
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
  const click = (name) => p.getByRole("button", { name: named(name), exact: true }).click();
  await click("Jardín");
  await click("Piano roll");
  const note = p.locator(".roll .piece");
  const grid = p.locator(".roll .board");
  await grid.focus();
  await p.keyboard.press("Enter");
  await note.first().waitFor();
  assert.equal(await note.count(), 1);
  const pitch0 = (await note.first().boundingBox()).y;
  await p.keyboard.press("ArrowUp");
  await p.waitForTimeout(160);
  const pitch1 = (await note.first().boundingBox()).y;
  assert.ok(pitch1 < pitch0);
  await p.keyboard.press("Shift+ArrowRight");
  await p.keyboard.press("ArrowRight");
  const after = await note.first().boundingBox();
  assert.ok(after.width > 100);
  await p.keyboard.press("Delete");
  assert.equal(await note.count(), 0);
  await p.keyboard.press("Control+z");
  await note.first().waitFor();
  await click("Fijar las cinco pistas");
  assert.ok((await note.count()) > 5);
  await click("Lead");
  await p.locator(".roll").scrollIntoViewIfNeeded();
  await p.screenshot({ path: "dist/roll.png" });
  const current = await note.count();
  await note.nth(2).click();
  await click("Quitar nota");
  assert.equal(await note.count(), current - 1);
  await click("Drums");
  await p.setViewportSize({ width: 360, height: 740 });
  await show(p, "Pista");
  await p.locator(".roll").scrollIntoViewIfNeeded();
  await p.screenshot({ path: "dist/roll-mobile.png" });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    360,
  );
  await click("Volver al patrón");
  await show(p, "Mezcla");
  await click("Pad");
  await show(p, "Pista");
  assert.equal(await note.count(), 1);
  await p.reload();
  await show(p, "Pista");
  await click("Piano roll");
  assert.equal(await note.count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "Piano roll · pencil, keyboard, resize, undo, edit frozen take and recover pattern",
  );
} finally {
  await b.close();
}
