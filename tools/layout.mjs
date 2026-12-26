import { desktop, html, named, dress } from "./face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
try {
  const errors = [];
  const pages = [
    "Bloom en vivo",
    "Jardín",
    "Ritmo",
    ...(desktop ? [] : ["Platos"]),
    "Panel de sonido",
    "Cultivo",
    "Sesión",
  ];
  for (const width of (process.env.WIDTHS || "1280,360,412,768,1024")
    .split(",")
    .map(Number)) {
    const page = await browser.newPage({
      viewport: { width, height: width > 960 ? 920 : 815 },
      hasTouch: width <= 800,
      deviceScaleFactor: 1,
    });
    page.setDefaultTimeout(4200);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("http://localhost/", (r) =>
      r.fulfill({ path: html, contentType: "text/html" }),
    );
    await page.goto("http://localhost/");
    await page.evaluate(() => document.fonts.ready);
    const click = (name) =>
      page.getByRole("button", { name: named(name), exact: true }).click();
    if (width === 412 || width === 1024)
      await dress(page, /^lofisons oscuro/, width === 412 ? "Orchid" : "Frosted");
    await click("Sesión");
    await click("Café al sol");
    for (const [i, label] of pages.entries()) {
      await click(label);
      const report = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
        overflow: [
          ...document.querySelectorAll("article *,header *,nav *,footer *"),
        ]
          .filter(
            (n) =>
              n.getBoundingClientRect().right > innerWidth + 3 &&
              n.clientWidth > 2 &&
              !n.closest(
                ".beatScroll,.chordTape,.sequenceCells,.forecast,.slots,.songRail,.chords-line,.reel,.port,.dress",
              ),
          )
          .map((x) => [x.className, x.textContent.slice(0, 20)])
          .slice(0, 5),
        cuts: [...document.querySelectorAll("button,select,span")]
          .filter(
            (n) =>
              n.clientWidth > 1 &&
              n.scrollWidth > n.clientWidth + 2 &&
              !n.closest(".tapeScroll,.slots,.sequenceCells,.reel,.chords-line,.port"),
          )
          .map((n) => n.innerText?.slice(0, 15))
          .slice(0, 10),
      }));
      console.log(
        width,
        label,
        report.width,
        report.height,
        JSON.stringify(report.overflow),
        JSON.stringify(report.cuts),
      );
      if (report.width > width) errors.push(width + " overflow " + label);
      if (process.env.SHOTS || [1280, 360, 412].includes(width))
        await page.screenshot({
          path: "dist/page-" + width + "-" + i + ".png",
          fullPage: true,
        });
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
