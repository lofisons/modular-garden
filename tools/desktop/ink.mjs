import { html } from "../face.mjs";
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
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  // Colours saved by earlier versions stay where they were.
  await p.addInitScript(() => localStorage.setItem("mg-ink", "earlier"));
  await p.goto("http://localhost/");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const paper = () =>
    p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const pressed = (name) =>
    p.getByRole("button", { name, exact: true }).getAttribute("aria-pressed");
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
  // The audience's side is lofisounds'. No finish of the panel reaches it.
  const film = () =>
    p.evaluate(() => {
      const c = document.querySelector(".printScreen canvas");
      const [r, g, b] = c.getContext("2d").getImageData(3, 3, 1, 1).data;
      return {
        around: getComputedStyle(document.querySelector(".greenhouse"))
          .backgroundColor,
        paper: [r, g, b],
      };
    });
  await click("Paletas");
  const prints = new Set();
  for (const light of ["Claras", "Oscuras"]) {
    await click(light);
    const cards = p.locator(".printCards button");
    assert.ok((await cards.count()) >= 17);
    for (const card of await cards.all()) {
      await card.click();
      assert.equal(await card.getAttribute("aria-pressed"), "true");
      assert.equal(
        await p.locator(".printCards [aria-pressed=true]").count(),
        1,
      );
      prints.add((await film()).around);
    }
  }
  assert.ok(prints.size >= 32, "every scheme has its own paper");
  await click("Mezclar la tuya");
  await p.getByLabel("Papel", { exact: true }).fill("#102030");
  await p.getByLabel("Tinta", { exact: true }).fill("#f0f0f0");
  assert.equal((await film()).around, "rgb(16, 32, 48)");
  await click("lofisons");
  await p.waitForTimeout(400);
  const ultramar = await film();
  assert.equal(ultramar.around, "rgb(33, 25, 196)");
  assert.ok(ultramar.paper[2] > 150, "the canvas prints the chosen paper");
  await p.screenshot({ path: "dist/orchid-film.png" });
  await click("← Volver");
  await p.reload();
  assert.equal(await paper(), orchid);
  assert.equal(await pressed("Orchid"), "true");
  assert.equal(await p.evaluate(() => localStorage["mg-ink"]), "earlier");
  await click("Plata");
  await click("Invernadero");
  assert.equal((await film()).around, ultramar.around);
  await click("← Volver");
  await p.setViewportSize({ width: 320, height: 667 });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  assert.deepEqual(issues, []);
  console.log(
    "Finishes, lofisounds' schemes in films, persistence and 320 px",
    [...seen],
  );
} finally {
  await b.close();
}
