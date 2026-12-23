import { html } from "./face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
// Christmas: the link, the snow in every format, a round of carols, the looks.
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1368, height: 900 } });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.route("http://localhost/", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto("http://localhost/#seed=navidad");
  await p.evaluate(() => document.fonts.ready);
  await click("Tocar villancicos");
  const root = p.getByRole("dialog", { name: "Invernadero" });
  await root.waitFor();
  const title = () => p.locator("footer [role=status]").textContent();
  assert.match(await title(), /^Modo Navidad · /);
  await p.waitForTimeout(2600);
  const frame = root.getByLabel("Formato de pantalla");
  for (const [format, name] of [
    ["16:9", "wide"],
    ["1:1", "square"],
    ["9:16", "tall"],
  ]) {
    await frame.selectOption(format);
    await p.waitForTimeout(350);
    const save = p.waitForEvent("download");
    await click("↓ PNG");
    await (await save).saveAs("dist/winter-" + name + ".png");
  }
  await frame.selectOption("16:9");
  await click("Paletas");
  await click("Oscuras");
  await click("Nochebuena");
  await p.waitForTimeout(350);
  await p.screenshot({ path: "dist/winter-night.png" });
  assert.ok(await root.getByRole("button", { name: "Detener" }).isVisible());
  await click("Detener");
  await click("← Volver");
  await click("Sesión");
  await p.getByLabel("Villancicos").selectOption({ label: "Cascabeles" });
  assert.match(await title(), /^Abierto · Cascabeles/);
  await p.screenshot({ path: "dist/winter-session.png" });
  const patch = p.getByLabel("Patch", { exact: true });
  await patch.selectOption("Jardín de lluvia");
  await patch.selectOption("Cobija");
  assert.equal(await patch.inputValue(), "Cobija");
  await p.keyboard.press("Control+z");
  assert.equal(await patch.inputValue(), "Jardín de lluvia");
  assert.deepEqual(errors, []);
  console.log("Christmas link, snow at three sizes, carols and warm looks");
} finally {
  await browser.close();
}
