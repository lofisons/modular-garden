import { html, by } from "./face.mjs";
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 920 },
  });
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.on("console", (m) => {
    if (m.type() === "error") {
      errors.push(m.text());
      console.error(m.text());
    }
  });
  page.setDefaultTimeout(6500);
  const url = process.env.GARDEN_URL ?? "http://localhost/";
  if (!process.env.GARDEN_URL)
    await page.route(url, (r) =>
      r.fulfill({ path: html, contentType: "text/html" }),
    );
  await page.goto(url);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const download = async (name, file) => {
    const waiting = page.waitForEvent("download", { timeout: 30000 });
    await click(name);
    await (await waiting).saveAs("dist/" + file);
    return readFileSync("dist/" + file);
  };
  const key = async (code, ms) => {
    await page.keyboard.down(code);
    await page.waitForTimeout(ms);
    await page.keyboard.up(code);
  };
  const wav = (buf, min = 0.01) => {
    assert.equal(buf.toString("ascii", 0, 4), "RIFF");
    assert.equal(buf.readUInt32LE(4) + 8, buf.length);
    assert.equal(buf.readUInt32LE(40) + 44, buf.length);
    let peak = 0;
    for (let j = 44; j < buf.length; j += 2)
      peak = Math.max(peak, Math.abs(buf.readInt16LE(j)) / 32768);
    assert.ok(peak > min, "Peak " + peak + " should exceed " + min);
  };
  await click("Bloom en vivo");
  await click("Conectar ensamble");
  await click("● Grabar acordes");
  await page.keyboard.down("e");
  await key("1", 290);
  await page.waitForTimeout(180);
  await key("6", 300);
  await page.keyboard.up("e");
  await click("■ Guardar toma");
  await page.getByText(/2 acordes guardados/).waitFor();
  console.log("Free performance recorded");
  await click("▶ Tocar");
  await page.waitForTimeout(2300);
  await click("■ Detener");
  await click("Sesión");
  const seed = JSON.parse(await download("↓ .garden", "my.garden"));
  const { take } = seed.patch.garden;
  assert.ok(take.events[1].at > take.events[0].len);
  assert.deepEqual(
    take.events.map((e) => e.chord.name),
    ["C", "F"],
  );
  const audio = await download("Guardar audio en vivo", "harvest.wav");
  wav(audio);
  await click("Recuperar notas");
  await page.getByLabel("Evento de cosecha").waitFor();
  await click("Volver al patrón");
  await click("Café al sol");
  await click("Guardar copia");
  await page.getByText(/Biblioteca de este navegador/).waitFor();
  await click("Copiar enlace");
  const shared = await page.getByLabel("Enlace de la semilla").inputValue();
  assert.match(shared, /#garden=/);
  await click("Nueva");
  await page.goto(shared);
  await click("Abrir semilla");
  assert.equal(
    await page.getByLabel("Nombre", { exact: true }).inputValue(),
    "Café al sol",
  );
  await page.getByLabel("Contenido para exportar").selectOption("song");
  const mid = await download("Archivo MIDI", "song.mid");
  assert.equal(mid.toString("ascii", 0, 4), "MThd");
  assert.equal(mid.readUInt16BE(10), 6);
  const song = await download("Mezcla WAV", "song.wav");
  wav(song);
  assert.equal(song.length, 44 + Math.ceil(44100 * ((8 * 240) / 76 + 2.5)) * 4);
  console.log("Scene with tempo / MIDI / WAV / local library / shared seed");
  await page.getByLabel("Contenido para exportar").selectOption("actual");
  await page
    .getByRole("combobox", { name: "Compases", exact: true })
    .selectOption("1");
  await download("Pistas ZIP", "stems.zip");
  execFileSync("unzip", ["-t", "dist/stems.zip"]);
  const sizes = [];
  for (const [i, name] of ["Lead", "Pad", "Bajo", "Drums", "Aire"].entries()) {
    const file = execFileSync(
      "unzip",
      ["-p", "dist/stems.zip", i + 1 + "-" + name + ".wav"],
      { maxBuffer: 2000000 },
    );
    sizes.push(file.length);
    if (i !== 4) wav(file, 0.001);
  }
  assert.ok(sizes.every((n) => n === sizes[0]));
  await click("▶ Tocar canción");
  await page.getByText("CANCIÓN · Luz").waitFor();
  await page.getByText("CANCIÓN · Mesas").waitFor({ timeout: 9500 });
  await click("■ Detener canción");
  await click("▶ Tocar");
  await page.getByLabel("Cambio de escena").selectOption("4");
  await click("Lanzar");
  await page.getByText("Escena · Luz").waitFor();
  await click("■ Detener");
  await click("Ritmo");
  await page
    .locator(".rhythm input[type=file]")
    .setInputFiles("dist/harvest.wav");
  await page.getByLabel("Recortar muestra", { exact: true }).first().waitFor();
  await page
    .locator(by("[data-slot=step-lane]", ".beatGrid .kps-steps"))
    .last()
    .locator(by("[data-slot=step]", ".kps-step"))
    .first()
    .click();
  await page.getByLabel("Condición del golpe").selectOption("4");
  await click("Sesión");
  const withSample = JSON.parse(await download("↓ .garden", "sample.garden"));
  assert.equal(Object.keys(withSample.samples).length, 1);
  assert.equal(withSample.patch.kit.rows[7].steps["0"].every, 4);
  await click("Copiar enlace");
  await page.getByText(/Hay muestras locales/).waitFor();
  await page.getByLabel("Abrir .garden").setInputFiles("dist/my.garden");
  await page.getByText(/Abierto · Mi jardín/).waitFor();
  writeFileSync(
    "dist/reject.garden",
    JSON.stringify({
      version: 1,
      format: "modular-garden",
      patch: { bpm: Infinity },
    }),
  );
  await page.getByLabel("Abrir .garden").setInputFiles("dist/reject.garden");
  await page.getByText(/Archivo inválido/).waitFor();
  await page.waitForTimeout(330);
  await page.reload();
  await click("Bloom en vivo");
  assert.equal(await page.locator(".chordTape button").count(), 2);
  console.log("Sampler / invalid import / recovery / stems / song launch");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
