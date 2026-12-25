import { chosen, desktop, html, named, patch, pick } from "./face.mjs";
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
  const root = p.getByRole("dialog", { name: "Invernadero" });
  // While Greenhouse is open its keys are the ones in reach.
  const click = async (name) =>
    ((await root.count()) ? root : p)
      .getByRole("button", { name: named(name), exact: true })
      .first()
      .click();
  await p.goto("http://localhost/#seed=navidad");
  await p.evaluate(() => document.fonts.ready);
  await click("Tocar villancicos");
  await root.waitFor();
  const title = () => p.locator("footer [role=status]").textContent();
  assert.match(await title(), /^Modo Navidad · /);
  await p.waitForTimeout(2600);
  const frame = (format) => pick(root, "Formato de pantalla", format);
  for (const [format, name] of [
    ["16:9", "wide"],
    ["1:1", "square"],
    ["9:16", "tall"],
  ]) {
    await frame(format);
    await p.waitForTimeout(350);
    const save = p.waitForEvent("download");
    await click("↓ PNG");
    await (await save).saveAs("dist/winter-" + name + ".png");
  }
  await frame("16:9");
  await click("Paletas");
  if (desktop) {
    await click("Oscuras");
    await click("Nochebuena");
  } else await root.getByRole("radio", { name: /^Nochebuena/ }).click();
  await p.waitForTimeout(350);
  await p.screenshot({ path: "dist/winter-night.png" });
  assert.ok(await root.getByRole("button", { name: "Detener" }).isVisible());
  await click("Detener");
  await click("← Volver");
  await click("Sesión");
  await p.getByLabel("Villancicos").selectOption({ label: "Cascabeles" });
  assert.match(await title(), /^Abierto · Cascabeles/);
  await p.screenshot({ path: "dist/winter-session.png" });
  await patch(p, "Jardín de lluvia");
  await patch(p, "Cobija");
  assert.equal(await chosen(p, "Patch"), "Cobija");
  await p.keyboard.press("Control+z");
  await p.waitForTimeout(100);
  assert.equal(await chosen(p, "Patch"), "Jardín de lluvia");
  assert.deepEqual(errors, []);
  console.log("Christmas link, snow at three sizes, carols and warm looks");
} finally {
  await browser.close();
}
