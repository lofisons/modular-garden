import { by, desktop, html, named, pick } from "./face.mjs";
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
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
  const colour = async (light, name) => {
    if (!desktop)
      return root.getByRole("radio", { name: new RegExp(`^${name}( ${light})?$`) }).click();
    await click(light === "claro" ? "Claras" : "Oscuras");
    await click(`${name} ${light}`);
  };
  const size = by("Tamaño de imagen", "Tamaño de imagen y vídeo");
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
  const resolution = root.getByLabel(size);
  await pick(root, size, "small", /Ligero/);
  // Films belong to the desktop. The web saves pictures.
  assert.equal(
    await root.getByRole("button", { name: /vídeo/i }).count(),
    desktop ? 2 : 0,
  );
  if (desktop) {
    await click("● Grabar vídeo");
    assert.ok(await resolution.isDisabled());
    await p.waitForTimeout(4550);
    const download = p.waitForEvent("download");
    await click("■ Guardar vídeo");
    const movie = await download;
    const file = "dist/watch." + movie.suggestedFilename().split(".").at(-1);
    await movie.saveAs(file);
    const bytes = (await stat(file)).size;
    console.log(file, bytes, "bytes");
    assert.ok(bytes > 25000);
    const infoSmall = JSON.parse(
      execFileSync("ffprobe", [
        "-v",
        "error",
        "-show_entries",
        "stream=width,height,channels",
        "-of",
        "json",
        file,
      ]),
    );
    assert.ok(
      infoSmall.streams.some((s) => s.width === 1280 && s.height === 720),
    );
    assert.ok(infoSmall.streams.some((s) => s.channels === 2));
  }
  if (!process.env.LIGHT) await pick(root, size, "full", "1920 × 1080");
  await click("Ocultar controles");
  await click("Mostrar controles");
  await click("Tocar canción");
  await p.waitForTimeout(6900);
  await image("print-song");
  await click("Parar canción");
  if (desktop && process.env.LONG) {
    const download = p.waitForEvent("download", { timeout: 40000 });
    await click("● Vídeo de canción");
    const clip = await download,
      path = "dist/watch-song." + clip.suggestedFilename().split(".").at(-1);
    await clip.saveAs(path);
    const info = JSON.parse(
      execFileSync("ffprobe", [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,width,height:format=duration",
        "-of",
        "json",
        path,
      ]),
    );
    assert.deepEqual(info.streams.map((s) => s.codec_type).sort(), [
      "audio",
      "video",
    ]);
    assert.equal(
      info.streams.find((s) => s.codec_type === "video").width,
      process.env.LIGHT ? 1280 : 1920,
    );
    assert.ok(+info.format.duration > 27 && +info.format.duration < 30);
    console.log(path, info);
  }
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
