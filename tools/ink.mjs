import { html } from "./face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
const issues = [];
try {
  const p = await b.newPage({
    viewport: { width: 1280, height: 860 },
    colorScheme: "light",
  });
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => issues.push(e.message));
  await p.route("http://localhost/", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  await p.addInitScript(() =>
    localStorage.setItem(
      "lofisons-scheme",
      JSON.stringify({ mode: "system", scheme: "nord" }),
    ),
  );
  await p.goto("http://localhost/");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const open = async () => {
    await click("Colores");
    await p.getByRole("dialog", { name: "Colores del jardín" }).waitFor();
  };
  const check = async () =>
    assert.ok(
      await p.evaluate(() => {
        const box = document.querySelector("[role=dialog] .colouring");
        return (
          document.documentElement.scrollWidth <= innerWidth &&
          box.scrollWidth <= box.clientWidth + 1
        );
      }),
    );
  const paper = async () =>
    p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await p.locator("html[data-palette]").waitFor();
  const morning = await paper();
  await p.emulateMedia({ colorScheme: "dark" });
  await p.locator("html.dark").waitFor();
  const evening = await paper();
  assert.notEqual(morning, evening);
  await p.screenshot({ path: "dist/nord.png", fullPage: true });
  await click("Invernadero");
  // A film starts in the ink of the instrument and can then take its own.
  const film = () =>
    p
      .locator(".greenhouse")
      .evaluate((e) => getComputedStyle(e).backgroundColor);
  const rgb = (color) =>
    p.evaluate((color) => {
      const g = document.createElement("canvas").getContext("2d");
      g.fillStyle = color;
      g.fillRect(0, 0, 1, 1);
      return [...g.getImageData(0, 0, 1, 1).data].join();
    }, color);
  assert.equal(await rgb(await film()), await rgb(evening));
  await click("Paletas");
  const seen = new Set();
  const cards = p.locator(".shelf-of .cards-of [role=radio]");
  assert.ok((await cards.count()) >= 34);
  // The last one is one's own.
  for (const card of (await cards.all()).slice(0, -1)) {
    await card.click();
    assert.equal(await card.getAttribute("aria-checked"), "true");
    seen.add(await film());
  }
  assert.ok(seen.size >= 32, "every palette has its own paper: " + seen.size);
  await p.getByRole("radio", { name: /^lofisons oscuro/ }).click();
  assert.equal(await film(), "rgb(33, 25, 196)");
  // Any accent over it.
  await p.getByRole("radio", { name: "Menta", exact: true }).click();
  await p.waitForTimeout(540);
  await p.screenshot({ path: "dist/nord-film.png" });
  await click("← Volver");
  assert.equal(await paper(), evening);
  await open();
  await check();
  await p.screenshot({ path: "dist/ink.png" });
  await p.setViewportSize({ width: 320, height: 667 });
  await check();
  await p.screenshot({ path: "dist/ink-mobile.png" });
  await p.getByRole("radio", { name: /^Tu mezcla/ }).click();
  await check();
  await p.screenshot({ path: "dist/custom.png" });
  const hex = p.locator(".tint .colour-hex input");
  await p.locator(".tint-parts [role=radio]").first().click();
  await hex.fill("#ffffff");
  await hex.press("Enter");
  await click("Listo");
  const white = () =>
    p.waitForFunction(
      () =>
        getComputedStyle(document.body).backgroundColor ===
        "rgb(255, 255, 255)",
    );
  await white();
  await p.reload();
  await p.getByRole("button", { name: "Colores", exact: true }).waitFor();
  await white();
  assert.equal(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem("lofisons-scheme")).scheme,
    ),
    "nord",
  );
  await open();
  await click("Seguir a lofisons");
  await click("Listo");
  assert.equal(await paper(), evening);
  // What is chosen in another page of the site, in Silk, comes before the old scheme.
  await p.evaluate(() => {
    const newValue = JSON.stringify({ palette: "ume", accent: "menta" });
    localStorage.setItem("lofisons-silk", newValue);
    dispatchEvent(new StorageEvent("storage", { key: "lofisons-silk", newValue }));
  });
  await p.locator("html[data-palette=ume]").waitFor();
  assert.deepEqual(issues, []);
  console.log(
    "Site theme, system mode, recording palette, custom paper and independent override",
    morning,
    evening,
  );
} finally {
  await b.close();
}
