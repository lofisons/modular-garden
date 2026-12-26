import { html, named, pick } from "./face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1368, height: 900 },
    acceptDownloads: true,
  });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.route("http://localhost/", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  await p.goto("http://localhost/");
  await p.evaluate(() => document.fonts.ready);
  const root = p.getByRole("dialog", { name: "Invernadero" });
  // While Greenhouse is open its keys are the ones in reach.
  const click = async (name) =>
    ((await root.count()) ? root : p)
      .getByRole("button", { name: named(name), exact: true })
      .first()
      .click();
  const colour = (light, name) =>
    root
      .getByRole("radio", {
        name: new RegExp(`^${name}( ${light})?$`),
      })
      .click();
  const size = "Tamaño de imagen";
  await click("Sesión");
  await click("Café al sol");
  await click("Invernadero");
  await root.waitFor();
  await click("Tocar");
  const image = async (name) => {
    await p.waitForTimeout(310);
    const save = p.waitForEvent("download");
    await click("↓ PNG");
    await (await save).saveAs("dist/" + name + ".png");
  };
  await image("print");
  await p.screenshot({ path: "dist/greenhouse.png" });
  await click("Paletas");
  for (const [format, theme, name] of [
    ["1:1", ["oscuro", "lofisons"], "print-square"],
    ["9:16", ["claro", "Pino"], "print-tall"],
  ]) {
    await pick(root, "Formato de pantalla", format);
    await colour(...theme);
    await image(name);
  }
  await pick(root, "Formato de pantalla", "16:9");
  await colour("oscuro", "lofisons");
  await click("Paletas");
  await click("Detener");
  await pick(root, size, "small", /Ligero/);
  // The web saves pictures. The laboratory films, and lab/check.mjs tries it.
  assert.equal(
    await root.getByRole("button", { name: /vídeo/i }).count(),
    0,
  );
  if (!process.env.LIGHT) await pick(root, size, "full", "1920 × 1080");
  await click("Ocultar controles");
  await click("Mostrar controles");
  await click("Tocar canción");
  await p.waitForTimeout(6900);
  await image("print-song");
  await click("Parar canción");
  await click("Pantalla completa");
  await click("Mostrar controles");
  await click("← Volver");
  await root.waitFor({ state: "hidden" });
  await p.setViewportSize({ width: 360, height: 740 });
  await click("Invernadero");
  await p.waitForTimeout(320);
  await p.screenshot({ path: "dist/greenhouse-mobile.png" });
  await p.keyboard.press("Escape");
  await root.waitFor({ state: "hidden" });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
