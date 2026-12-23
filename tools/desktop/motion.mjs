import { html } from "../face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage({ viewport: { width: 1190, height: 905 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.setDefaultTimeout(5500);
  await p.route("http://localhost/", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  await p.goto("http://localhost/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Cultivo");
  await p.getByLabel("Duración del trazo").selectOption("1");
  await p.locator(".strokeGrid").scrollIntoViewIfNeeded();
  const handle = p.locator(".strokeGrid .ka-plane canvas");
  const box = await handle.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await click("● Grabar trazo");
  await p.mouse.move(x, y);
  await p.mouse.down();
  for (const [u, v] of [
    [90, -32],
    [140, -48],
    [46, 8],
    [-95, 55],
  ]) {
    await p.mouse.move(x + u, y + v, { steps: 9 });
    await p.waitForTimeout(180);
  }
  await p.mouse.up();
  await p.getByText(/Trazo de 1 comp/).waitFor();
  await p.screenshot({ path: "dist/motion.png" });
  await click("■ Detener");
  await p.waitForTimeout(320);
  const data = await p.evaluate(() =>
    JSON.parse(localStorage.getItem("mg-web-1")),
  );
  const m = data.patch.motion;
  assert.equal(m.path.length, 64);
  assert.ok(Math.max(...m.path.map((p) => p.x)) > 0.65);
  assert.ok(Math.min(...m.path.map((p) => p.y)) < 0.45);
  await p.reload();
  await click("Trazo activo");
  await click("Usar trazo");
  await click("Borrar trazo");
  await p.keyboard.press("Control+z");
  await p.getByText(/Trazo de 1 comp/).waitFor();
  assert.deepEqual(errors, []);
  console.log("Gesture recording, persistence, bypass and undo");
} finally {
  await b.close();
}
