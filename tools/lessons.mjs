import { webBook } from "./book.mjs";
import { html, named } from "./face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const lessons = webBook();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 880 } });
  p.setDefaultTimeout(5300);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("http://localhost/", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  await p.goto("http://localhost/");
  const click = (name) =>
    p.getByRole("button", { name: named(name), exact: true }).first().click();
  for (const width of [1280, 320]) {
    await p.setViewportSize({ width, height: 794 });
    for (const [i, lesson] of lessons.entries()) {
      await click("Manual");
      if (width > 760) await p.locator(".guideMenu button").nth(i).click();
      else await p.getByLabel("Tema del manual").selectOption(String(i));
      const text = await p.locator(".guidePage").textContent();
      assert.ok(!text.includes("**"));
      assert.ok(text.includes(lesson.title));
      assert.ok(
        await p
          .locator(".guidePage .try li")
          .evaluateAll((all) => all.every((e) => e.scrollHeight <= e.clientHeight + 1)),
        "the steps of " + lesson.title + " overlap",
      );
      await click("Ir a " + lesson.panel);
      if (lesson.panel === "Invernadero") {
        await click("← Volver");
        continue;
      }
      const strip = p.locator(".exercise");
      await strip.waitFor();
      assert.equal(
        await p
          .locator(".pages-of [aria-pressed=true]")
          .evaluate((e) => e.ariaLabel ?? e.textContent),
        lesson.panel,
      );
      for (const [k, step] of lesson.steps.entries()) {
        const expected = step.replaceAll("**", "");
        assert.ok((await strip.textContent()).includes(expected), expected);
        assert.equal(
          await strip.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          true,
        );
        if (i === 1 && k === 1) {
          await p.screenshot({ path: "dist/exercise-" + width + ".png" });
          await strip.locator(".exerciseTitle").click();
          assert.equal(
            await p.locator(".guidePage h2").textContent(),
            lesson.title,
          );
          await click("Cerrar");
          assert.ok((await strip.textContent()).includes(expected));
        }
        await click(
          k === lesson.steps.length - 1
            ? "Completar ejercicio"
            : "Paso siguiente",
        );
      }
      await strip.waitFor({ state: "detached" });
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "Illustrated lessons, exercise strip and return to panel · " +
      lessons.length +
      " topics at both widths",
  );
} finally {
  await browser.close();
}
