import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
const issues = [];
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => issues.push(e.message));
  await p.route("http://localhost/", (r) =>
    r.fulfill({ path: "dist/Modular-Garden.html", contentType: "text/html" }),
  );
  // Colours saved by earlier versions stay where they were.
  await p.addInitScript(() => localStorage.setItem("mg-ink", "earlier"));
  await p.goto("http://localhost/");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const paper = () =>
    p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const pressed = (name) =>
    p
      .getByRole("button", { name, exact: true })
      .getAttribute("aria-pressed");
  const seen = new Set();
  for (const name of ["Orchid", "Frosted", "Plata"]) {
    await click(name);
    assert.equal(await pressed(name), "true");
    seen.add(await paper());
    await p.screenshot({ path: "dist/" + name + ".png", fullPage: true });
  }
  assert.equal(seen.size, 3);
  await click("Orchid");
  const orchid = await paper();
  await click("Invernadero");
  assert.equal(await p.getByLabel("Paleta de pantalla").inputValue(), "Tema");
  const film = await p.evaluate(() => [
    getComputedStyle(document.querySelector(".greenhouse")).backgroundColor,
    getComputedStyle(document.querySelector(".watchBar")).backgroundColor,
  ]);
  assert.equal(film[0], film[1]);
  await p.waitForTimeout(540);
  await p.screenshot({ path: "dist/orchid-film.png" });
  await click("← Volver");
  await p.reload();
  assert.equal(await paper(), orchid);
  assert.equal(await pressed("Orchid"), "true");
  assert.equal(await p.evaluate(() => localStorage["mg-ink"]), "earlier");
  await p.setViewportSize({ width: 320, height: 667 });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  assert.deepEqual(issues, []);
  console.log("Kinu palettes, films, persistence and 320 px", [...seen]);
} finally {
  await b.close();
}
