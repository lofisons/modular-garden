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
    r.fulfill({ path: "dist/Modular-Garden.html", contentType: "text/html" }),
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
    await p.locator("[data-slot=scheme-summary]").click();
    await p.locator(".inkPicker").waitFor();
  };
  const check = async () =>
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector(".inkPicker").scrollWidth <=
            document.querySelector(".inkPicker").clientWidth + 1,
      ),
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
  assert.equal(await p.getByLabel("Paleta de pantalla").inputValue(), "Tema");
  await p.waitForTimeout(540);
  await p.screenshot({ path: "dist/nord-film.png" });
  await click("← Volver");
  await open();
  await check();
  await p.screenshot({ path: "dist/ink.png" });
  await p.setViewportSize({ width: 320, height: 667 });
  await check();
  await p.screenshot({ path: "dist/ink-mobile.png" });
  await p.locator("[data-scheme-action=custom]").click();
  await check();
  await p.screenshot({ path: "dist/custom.png" });
  await p.locator("[title=paper]").click();
  const hex = p.getByLabel("paper · hex");
  await p.waitForTimeout(180);
  await p.screenshot({ path: "dist/swatch.png" });
  await hex.fill("#ffffff");
  await hex.press("Enter");
  await p.locator(".inkPicker p").first().click();
  await p.getByText("#ffffff", { exact: false }).first().waitFor();
  await click("Usar en el jardín");
  await p.waitForFunction(
    () =>
      document.body &&
      getComputedStyle(document.body).backgroundColor === "rgb(255, 255, 255)",
  );
  await p.reload();
  await p.locator("[data-slot=scheme-summary]").waitFor();
  assert.equal(await paper(), "rgb(255, 255, 255)");
  assert.equal(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem("lofisons-scheme")).scheme,
    ),
    "nord",
  );
  await open();
  await click("Seguir a lofisons");
  assert.equal(await paper(), evening);
  assert.deepEqual(issues, []);
  console.log(
    "Site theme, system mode, recording palette, custom paper and independent override",
    morning,
    evening,
  );
} finally {
  await b.close();
}
