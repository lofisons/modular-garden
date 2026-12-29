// The turntables: a loop of the house, an audio of one's own, the hand on a
// disc, the editor, the pads, and all of it in the WAV.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { html } from "./face.mjs";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
const errors = [];
/** Two seconds at 44.1 kHz: a tone that leaves room between four beats. */
function wav() {
  const n = 88200,
    b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(44100, 24);
  b.writeUInt32LE(88200, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++)
    b.writeInt16LE(
      Math.round(
        Math.sin(i * 0.06) * 14000 * Math.exp(-(i % 22050) / 4000),
      ),
      44 + i * 2,
    );
  return b;
}
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("http://localhost/", (r) =>
    r.fulfill({ path: html, contentType: "text/html" }),
  );
  await p.goto("http://localhost/");
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  await button("Platos").click();
  const sound = (name) => p.locator(".sound-of", { hasText: name }).first();
  await sound("Tostador").click();
  await button("Al plato A").click();
  await p.getByRole("img", { name: "Tostador, Plato A" }).waitFor();
  await p.locator('input[type="file"][accept="audio/*"]').first().setInputFiles({
    name: "Mi toque 120bpm.wav",
    mimeType: "audio/wav",
    buffer: wav(),
  });
  await p.getByRole("img", { name: "Mi toque 120bpm, Plato B" }).waitFor();
  await sound("Mi toque 120bpm").waitFor();

  await button("Lanzar Plato A").click();
  await button("Lanzar Plato B").click();
  await p.waitForFunction(
    () => document.querySelectorAll("[data-turning]").length === 2,
  );
  const turn = () =>
    p.locator(".cd-turns").nth(1).evaluate((n) => n.style.transform);
  // It comes in on the beat.
  await p.waitForTimeout(1500);
  const first = await turn();
  await p.waitForTimeout(400);
  assert.notEqual(await turn(), first, "the disc turns");
  // A hand takes it and lets it go on.
  const box = await p.locator(".cd-of").nth(1).boundingBox(),
    c = [box.x + box.width / 2, box.y + box.height / 2],
    r = box.width * 0.35;
  await p.mouse.move(c[0], c[1] - r);
  await p.mouse.down();
  for (let i = 1; i <= 8; i++)
    await p.mouse.move(
      c[0] + r * Math.sin(i / 6),
      c[1] - r * Math.cos(i / 6),
    );
  await p.mouse.up();
  const after = await turn();
  await p.waitForTimeout(400);
  assert.notEqual(await turn(), after, "it goes on after the hand");
  await button("Frenar Plato A").click();
  await p.waitForTimeout(700);
  assert.equal(await p.locator("[data-turning]").count(), 1);

  // The plate that was touched last is the one in the editor.
  await p.locator(".plate-says").nth(1).click();
  await button("Al revés").click();
  await button("½").click();
  assert.match(await p.locator(".plate-says").nth(1).textContent(), /2 pulsos/);
  await p.keyboard.press("Control+z");
  assert.match(await p.locator(".plate-says").nth(1).textContent(), /4 pulsos/);
  await button("Cortar en 8 pads").click();
  await button("Platos").click();
  await p.locator(".plate-says").nth(1).click();
  await button("A la caja").click();
  await p.waitForTimeout(300);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(500);

  // What is on the turntables is in the file and in the mix.
  await button("Sesión").click();
  const [seed] = await Promise.all([
    p.waitForEvent("download"),
    p.getByRole("button", { name: /\.garden$/ }).first().click(),
  ]);
  const book = JSON.parse(readFileSync(await seed.path(), "utf8"));
  assert.deepEqual(
    book.patch.decks.sides.map((s) => [s.clip.name, s.on]),
    [
      ["Tostador", false],
      ["Mi toque 120bpm", false],
    ],
  );
  assert.ok(book.patch.kit.rows.every((r) => r.clip));
  // The crate is still there tomorrow.
  await p.reload();
  await button("Platos").click();
  await sound("Mi toque 120bpm").waitFor();
  await p.getByRole("img", { name: "Mi toque 120bpm, Plato B" }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Turntables: crate, own audio, hand, brake, editor, pads, seed");
} finally {
  await browser.close();
}
