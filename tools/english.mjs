import { html, named, show } from "./face.mjs";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
// The whole instrument in English, at a desk and on a phone. No Spanish may be
// left on screen, nothing may overflow and a change of language never stops
// the music or touches the project.
const words = JSON.parse(readFileSync("src/english.json", "utf8"));
const spanish = new Set(
  Object.entries(words)
    .filter(([es, en]) => es !== en && !Object.values(words).includes(es))
    .map(([es]) => es.toLowerCase()),
);
const names = [
  "Café al sol",
  "Marea baja",
  "Andén 7",
  "La última taza",
  "Luz",
  "Rosé Pine",
  "Español",
];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
const SHOTS = process.env.SHOTS;
async function visit(width, height) {
  const context = await browser.newContext({
    locale: "en-US",
    viewport: { width, height },
  });
  const p = await context.newPage();
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.addInitScript(() => {
    navigator.requestMIDIAccess = async () =>
      Object.assign(new EventTarget(), {
        inputs: new Map(),
        outputs: new Map(),
      });
  });
  await p.route("http://localhost/**", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  // A phone shows one part of a page at a time.
  const parts = async (where) => {
    const tabs = p.locator(".page-tabs [role=radio]");
    const n = width < 760 ? await tabs.count() : 0;
    await read(where);
    for (let i = 1; i < n; i++) {
      await tabs.nth(i).click();
      await read(where + " " + i);
    }
  };
  const button = (name) =>
    p.getByRole("button", { name: named(name), exact: true }).last();
  const click = (name) => button(name).click();
  const left = new Set();
  async function read(where) {
    const texts = await p.evaluate(() => {
      const found = [];
      const walk = document.createTreeWalker(document.body, 4);
      while (walk.nextNode()) {
        const parent = walk.currentNode.parentElement;
        if (!parent.closest("script,style,noscript,[data-slot=select-form-input]"))
          found.push(walk.currentNode.nodeValue);
      }
      for (const el of document.querySelectorAll("body *"))
        for (const name of ["aria-label", "title", "label", "placeholder"])
          if (el.hasAttribute(name)) found.push(el.getAttribute(name));
      return found.map((s) => s.trim()).filter(Boolean);
    });
    for (let text of texts) {
      for (const name of names) text = text.replace(name, "");
      text = text.trim();
      if (
        spanish.has(text.toLowerCase()) ||
        /[áéíóúñ¿¡]/i.test(text) ||
        /\b(de|del|el|la|las|los|para|pulsa|que|una?|con|por|toca|compases|pista|bajo|nota)\b/i.test(
          text,
        )
      )
        left.add(where + ": " + text);
    }
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth <= 1,
      ),
      true,
      where + " overflows at " + width,
    );
    if (SHOTS)
      await p.screenshot({
        path: `${SHOTS}/${width}-${where.replace(/\W+/g, "-")}.png`,
        fullPage: true,
      });
  }
  await p.goto("http://localhost/");
  assert.equal(await p.locator("html").getAttribute("lang"), "en");
  await show(p, "Ensemble");
  await click("Connect ensemble");
  const dots = button("More controls");
  if (await dots.isVisible()) await dots.click();
  await click("MIDI");
  await click("Map");
  await parts("Live Bloom");
  await click("Garden");
  await show(p, "Track");
  await click("Piano roll");
  await parts("Garden");
  await click("Lock all five tracks");
  await read("Harvested roll");
  await click("Back to the pattern");
  await click("Rhythm");
  await parts("Rhythm");
  await click("Sound panel");
  await parts("Sound panel");
  await click("Growth");
  await show(p, "Modulate");
  await click("＋ Connect");
  await parts("Growth");
  await click("Session");
  await show(p, "Song");
  await click("＋ Save scene");
  await show(p, "Seeds");
  await click("Save copy");
  const more = p.locator("summary").first();
  if (await more.isVisible()) await more.click();
  await parts("Session");
  await click("Manual");
  while (await button("Previous topic").isEnabled())
    await click("Previous topic");
  const topics = await p.getByLabel("Guide topic").locator("option").count();
  assert.equal(topics, 14);
  for (let i = 1; i <= topics; i++) {
    await read("Guide " + i);
    if (i < topics) await click("Next topic");
  }
  for (let i = topics; i > 2; i--) await click("Previous topic");
  await click("Go to Live Bloom");
  await read("Exercise");
  await click("Close exercise");
  await click("Colours");
  await read("Colours");
  await click("Done");
  await p.getByRole("dialog").waitFor({ state: "detached" });
  await click("Greenhouse");
  await click("Palettes");
  await read("Greenhouse");
  await click("← Back");
  // The same music and the same file, in the other language.
  const kept = () =>
    p.evaluate(() =>
      Object.fromEntries(
        Object.entries(localStorage).filter(([k]) => k !== "mg-language"),
      ),
    );
  await click("▶ Play");
  await p.waitForTimeout(700);
  const before = await kept();
  const count = () => p.locator("output.count").textContent();
  const start = await count();
  await click("Español");
  await button("■ Detener").waitFor();
  await p.waitForTimeout(700);
  assert.notEqual(await count(), start);
  assert.deepEqual(await kept(), before);
  await button("Jardín").waitFor();
  await p.reload();
  await button("Jardín").waitFor();
  assert.equal(await p.locator("html").getAttribute("lang"), "es");
  // A link can ask for a language. It leaves the address as it was.
  await p.goto("http://localhost/?lang=en#seed=navidad");
  await button("Play carols").waitFor();
  await read("Christmas link");
  assert.equal(new URL(p.url()).search, "");
  assert.equal(new URL(p.url()).hash.startsWith("#seed="), true);
  await click("Play carols");
  await p.waitForTimeout(400);
  await p.getByRole("dialog", { name: "Greenhouse" }).waitFor();
  assert.match(
    await p.locator("footer [role=status]").textContent(),
    /^Christmas mode · ./,
  );
  await read("Christmas mode");
  await click("Stop song");
  await click("← Back");
  assert.deepEqual([...left], []);
  assert.deepEqual(errors, []);
  await context.close();
}
try {
  await Promise.all([visit(1368, 900), visit(320, 780)]);
  console.log("English / every panel / guide / switch while playing / links");
} finally {
  await browser.close();
}
