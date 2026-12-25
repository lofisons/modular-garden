import { named, tempo } from "./face.mjs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { serve } from "./server.mjs";
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: "custom",
  configFile: false,
});
const { examples } = await vite.ssrLoadModule("/src/examples.ts");
const { defaults } = await vite.ssrLoadModule("/src/music.ts");
const { encode, decode } = await vite.ssrLoadModule("/src/project.ts");
const { pack, digest } = await vite.ssrLoadModule("/src/rhythm.ts");
await vite.close();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
const s = await serve();
const errors = [];
try {
  const p = await browser.newPage({ acceptDownloads: true });
  p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    p.getByRole("button", { name: named(name), exact: true }).first().click();
  // As stored by 0.2.1. Four levels, no timbres, no Arp and no ensemble state.
  const legacy = {
    ...defaults,
    bpm: 89,
    garden: {
      chords: [{ root: 2, name: "Dm", notes: [50, 53, 57], strum: 0.012 }],
      tracks: ["Grow", "Follow", "Follow", "Grow", "Manual"].map(
        (mode, index) => ({
          mode,
          size: 8,
          division: 2,
          pan: 0,
          mute: false,
          solo: false,
          cells: index === 2 ? { 1: [{ n: 38, len: 1, v: 0.6 }] } : {},
        }),
      ),
    },
  };
  await p.goto(s.url);
  await p.evaluate(
    (value) => localStorage.setItem("mg-patch-2", value),
    JSON.stringify(legacy),
  );
  await p.reload();
  assert.equal(await tempo(p), "89");
  await click("Jardín");
  await p.locator(".progression-of").getByText(/Dm/).first().waitFor();
  await click("Sesión");
  const book = structuredClone(examples[0]);
  book.title = "Prueba de muestras";
  for (let j = 0; j < 6; j++) {
    const pcm = pack(
      Float32Array.from(
        { length: 96000 },
        (_, i) => 0.1 * Math.sin((i * (j + 1) * Math.PI) / 120),
      ),
    );
    book.patch.kit.rows[j].clip = {
      pcm,
      name: "test" + j + ".wav",
      from: 0,
      to: 4,
      hash: digest(pcm),
    };
  }
  const source = encode(book);
  assert.ok(source.length > 900000);
  const input = p.getByLabel("Abrir .garden");
  await input.setInputFiles({
    name: "large.garden",
    mimeType: "application/json",
    buffer: Buffer.from(source),
  });
  await p.waitForFunction(() => localStorage.getItem("mg-web-1") === "db");
  await click("Guardar copia");
  await p.getByText(/Biblioteca de este navegador/).waitFor();
  await p.reload();
  const title = p.getByLabel("Nombre", { exact: true });
  assert.equal(await title.inputValue(), book.title);
  const verify = async () => {
    const download = p.waitForEvent("download");
    await click("↓ .garden");
    const file = await download;
    const result = readFileSync(await file.path(), "utf8");
    assert.deepEqual(decode(result), decode(source));
    assert.equal(Object.keys(JSON.parse(result).samples).length, 6);
  };
  await verify();
  await click("Nueva");
  await p.waitForTimeout(290);
  await p.reload();
  assert.equal(await title.inputValue(), "Mi jardín");
  await p.locator("details summary").first().click();
  await click("Volver a la anterior");
  await p.waitForFunction(
    (value) => document.querySelector("input[maxlength='64']")?.value === value,
    book.title,
  );
  await verify();
  await click("Marea baja");
  await click("Andén 7");
  await p.waitForFunction(() =>
    document.body.innerText.includes("Sesión anterior · Prueba de muestras"),
  );
  await click("Volver a la anterior");
  await p.waitForFunction(
    (value) => document.querySelector("input[maxlength='64']")?.value === value,
    book.title,
  );
  await verify();
  await click("Nueva");
  await click("Abrir copia");
  await p.waitForFunction(
    (value) => document.querySelector("input[maxlength='64']")?.value === value,
    book.title,
  );
  await verify();
  const gone = JSON.parse(source);
  delete gone.samples[Object.keys(gone.samples)[0]];
  await input.setInputFiles({
    name: "missing.garden",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(gone)),
  });
  await p.getByText(/Archivo inválido/).waitFor();
  await verify();
  assert.equal(
    await p.evaluate(() => JSON.parse(localStorage.getItem("mg-patch-2")).bpm),
    89,
  );
  console.log(
    "Legacy backup, six imported samples, large IndexedDB project and missing media",
  );
  await click("Nueva");
  await p.addInitScript(() => {
    const Base = window.AudioContext;
    window.AudioContext = class extends Base {
      constructor(...args) {
        super(...args);
        window.testAudio = this;
      }
    };
  });
  await p.waitForTimeout(260);
  await p.reload();
  await click("▶ Tocar");
  await p.waitForFunction(() => window.testAudio.state === "running");
  await p.evaluate(() => window.testAudio.suspend());
  await click("Reactivar audio");
  await p.waitForFunction(() => window.testAudio.state === "running");
  await click("■ Detener");
  await p.waitForTimeout(200);
  assert.deepEqual(errors, []);
  console.log("Audio interruption recovered");
  const blocked = await browser.newPage();
  blocked.on("pageerror", (e) => errors.push(e.message));
  await blocked.addInitScript(() => {
    for (const name of ["localStorage", "indexedDB"])
      Object.defineProperty(window, name, {
        get: () => {
          throw new DOMException("Blocked", "SecurityError");
        },
      });
  });
  await blocked.goto(s.url);
  await blocked.getByRole("button", { name: "Sesión" }).click();
  await blocked.getByText(/biblioteca local/).waitFor();
  await blocked.getByRole("button", { name: "Andén 7", exact: true }).click();
  const saved = blocked.waitForEvent("download");
  await blocked.getByRole("button", { name: "↓ .garden" }).click();
  assert.equal(
    decode(readFileSync(await (await saved).path(), "utf8")).title,
    "Andén 7",
  );
  assert.deepEqual(errors, []);
  console.log("Restricted storage still allows .garden");
} finally {
  await browser.close();
  s.stop();
}
