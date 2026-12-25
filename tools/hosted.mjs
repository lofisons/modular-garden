import { html, named } from "./face.mjs";
import { chromium, firefox, webkit } from "playwright";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { serve } from "./server.mjs";

const engine = { firefox, webkit }[process.env.BROWSER] || chromium;
const browser = await engine.launch(
  engine === chromium
    ? { executablePath: process.env.CHROMIUM, args: ["--no-sandbox"] }
    : {},
);
const server = await serve();
const url = process.env.GARDEN_URL || server.url;
const errors = [];
try {
  const context = await browser.newContext({
    viewport: { width: 940, height: 820 },
  });
  const click = (p, name) =>
    p.getByRole("button", { name: named(name), exact: true }).first().click();
  const setup = async (ctx) => {
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("request", (r) => {
      if (!r.url().startsWith(url) && !r.url().match(/^(file|blob|data):/))
        errors.push("Unexpected network " + r.url());
    });
    return page;
  };
  const p = await setup(context);
  await p.goto(url);
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  assert.equal(
    await p.evaluate(() => navigator.serviceWorker.controller.scriptURL),
    url + "garden-worker.js",
  );
  await p.evaluate(async () => {
    await document.fonts.ready;
  });
  await click(p, "Sesión");
  await click(p, "Café al sol");
  await click(p, "Copiar enlace");
  const link = await p.getByLabel("Enlace de la semilla").inputValue();
  assert.ok(link.startsWith(url + "#garden="));
  await p.waitForTimeout(320);
  if (!process.env.GARDEN_URL) server.disconnect();
  if (engine !== webkit || process.env.GARDEN_URL)
    await context.setOffline(true);
  await p.reload();
  assert.equal(
    await p.getByLabel("Nombre", { exact: true }).inputValue(),
    "Café al sol",
  );
  await click(p, "Manual");
  await click(p, "Cerrar");
  await click(p, "▶ Tocar");
  // Wait on captured audio. A browser can spend the first second or more
  // opening its output device while the transport is already running.
  const hasAudio = /0:(?:0[1-9]|[1-5][0-9]) en memoria/i;
  await p.getByText(hasAudio).waitFor({ timeout: 15000 });
  await click(p, "■ Detener");
  await p.getByText(hasAudio).waitFor();
  console.log("Hosted / offline cache / local audio / library");
  await p.goto(url + "#garden=invalid");
  await p.getByText(/El enlace no se pudo leer/).waitFor();
  assert.equal(
    await p.getByLabel("Nombre", { exact: true }).inputValue(),
    "Café al sol",
  );
  await click(p, "Nueva");
  await p.goto(link);
  await click(p, "Conservar sesión");
  assert.equal(
    await p.getByLabel("Nombre", { exact: true }).inputValue(),
    "Mi jardín",
  );
  await p.goto(link);
  await click(p, "Abrir semilla");
  assert.equal(
    await p.getByLabel("Nombre", { exact: true }).inputValue(),
    "Café al sol",
  );
  await context.close();
  const off = await browser.newContext({ offline: engine !== webkit });
  const file = await setup(off);
  if (engine === webkit) await file.route(/^https?:/, (r) => r.abort());
  const intercept = !!process.env.ISOLATE_HTML;
  if (intercept) {
    await file.route(url, (r) =>
      r.fulfill({ path: html, contentType: "text/html" }),
    );
    await file.goto(url);
  } else await file.goto(pathToFileURL(html).href);
  await click(file, "Manual");
  await click(file, "Ir a Sesión");
  await click(file, "Marea baja");
  await click(file, "▶ Tocar");
  await file.getByText(hasAudio).waitFor({ timeout: 15000 });
  await click(file, "■ Detener");
  await file.getByText(hasAudio).waitFor();
  if (!intercept) {
    assert.equal(
      await file.getByRole("button", { name: "Copiar enlace" }).count(),
      0,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Share consent / malformed seed / portable",
    intercept ? "isolated HTML" : "file URL",
  );
} finally {
  server.stop();
  await browser.close();
}
