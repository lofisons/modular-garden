// The patch bay in both faces. HTML=<file> compares another build and
// SHOTS=<dir> keeps the screenshots.
import {
  by,
  desktop as kinu,
  html as built,
  jack as socket,
  patch,
  show,
  unplug,
} from "./face.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

const html = process.env.HTML ?? built;
const shots = process.env.SHOTS ?? "dist/patchbay";
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});

async function open(options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  // Everything but the document itself is refused, like opening it offline.
  await page.route("**/*", (r) =>
    r.request().url() === "http://localhost/"
      ? r.fulfill({ path: html, contentType: "text/html" })
      : /^(data|blob):/.test(r.request().url())
        ? r.continue()
        : r.abort(),
  );
  await page.goto("http://localhost/");
  await page.evaluate(() => document.fonts.ready);
  page.setDefaultTimeout(4000);
  await patch(page, "Jardín de lluvia");
  // On a phone they leave the panel its room.
  const dots = page.getByRole("button", { name: "Más controles" });
  if (!kinu && (await dots.isVisible())) await dots.click();
  await page
    .getByRole("button", { name: /Panel de sonido/ })
    .first()
    .click();
  await show(page, "Patch");
  const jack = (i) => page.locator(socket(i));
  await jack(0).scrollIntoViewIfNeeded();
  const labels = () =>
    page
      .locator("[data-jack]")
      .evaluateAll((all) => all.map((n) => n.getAttribute("aria-label")));
  // Kinu paints every lead on one canvas, Silk draws one group for each.
  // In both, a lead has two plugs.
  const leads = async (held = 0) => {
    const routed = (await labels()).slice(0, 4).filter((s) => !/libre/.test(s));
    if (!kinu) {
      // One in the hand is a cable more, and one let go falls out of sight.
      const cables = routed.length + held;
      await page.waitForFunction(
        (n) =>
          document.querySelectorAll(".cords .wire").length === n &&
          document.querySelectorAll(".cords .plug").length === n * 2,
        cables,
      );
      const targets = routed.map((s) => s.split("con cable a").pop());
      assert.equal(new Set(targets).size, routed.length);
      return;
    }
    const painted = await page.locator(".jacks canvas").evaluate((c) =>
          c
            .getContext("2d")
            .getImageData(0, 0, c.width, c.height)
            .data.some((v) => v),
        );
    assert.equal(painted, routed.length > 0);
    const ends = await page
      .locator('.kh-socket[data-connected="true"]')
      .count();
    const targets = new Set(
      routed.map((s) => s.split(/conectado a|·|→/).pop()),
    );
    assert.equal(ends, routed.length + targets.size);
  };
  const shot = (name) =>
    page.locator(".bay").screenshot({ path: `${shots}/${name}.png` });
  return { page, jack, labels, leads, shot, errors, context };
}
const centre = async (jack) => {
  const b = await jack.boundingBox();
  return [b.x + b.width / 2, b.y + by(b.height - 22, 45)];
};

const taken = by(".bay[data-carrying]", '.jacks [aria-pressed="true"]');
async function desktop() {
  const t = await open({
    viewport: { width: 1320, height: 960 },
    deviceScaleFactor: 2,
  });
  const { page, jack, labels, leads, shot } = t;
  const start = await labels();
  assert.match(start[0], /FILTRO|VCF/);
  await leads();
  await shot("reposo");

  // Pick one end, then the other. Occupied jacks trade leads. Kinu begins at
  // either. In Silk an occupied destination gives its cable to the hand.
  const [one, other] = by([0, 6], [6, 0]);
  await jack(one).click();
  assert.equal(await page.locator(taken).count(), 1);
  await shot("eleccion");
  await jack(other).click();
  assert.match((await labels())[0], /SALA/);
  assert.match((await labels())[1], /con cable a|conectado/);
  assert.equal(new Set((await labels()).slice(0, 4)).size, 4);
  await leads();
  await shot("intercambio");
  const undo = page.getByRole("button", { name: /Deshacer/ }).first();
  await undo.click();
  assert.deepEqual(await labels(), start);
  await leads();

  // Keyboard only.
  await jack(0).focus();
  await page.keyboard.press("Enter");
  assert.match(await page.locator(by(".bay-word", ".bay [aria-live]")).innerText(), /elige/i);
  await jack(5).focus();
  await shot("foco");
  await page.keyboard.press("Space");
  assert.match((await labels())[0], /ECO/);
  await leads();
  await undo.click();
  assert.deepEqual(await labels(), start);

  // A canceled drag and a drop outside leave the lead where it was.
  const [x, y] = await centre(jack(0));
  const [u, v] = await centre(jack(5));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(u, v + 20, { steps: 6 });
  await leads(1);
  await shot("arrastre");
  await jack(0).dispatchEvent("pointercancel", { pointerId: 1, bubbles: true });
  await page.mouse.up();
  assert.deepEqual(await labels(), start);
  assert.equal(await page.locator(taken).count(), 0);
  await leads();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(u, v + 260, { steps: 6 });
  await page.mouse.up();
  assert.deepEqual(await labels(), start);
  await leads();

  // Unplugged, then back.
  await unplug(page, 0, 4);
  assert.match((await labels())[0], /libre/);
  await leads();
  await shot("libre");
  await undo.click();
  assert.deepEqual(await labels(), start);

  if (kinu) {
    // The painted lead reaches the centre of both sockets.
    const ends = await page.evaluate(() => {
      const c = document.querySelector(".jacks canvas");
      const r = c.getBoundingClientRect();
      const g = c.getContext("2d");
      return [...document.querySelectorAll(".jacks .kh-socket")]
        .filter((n) => n.dataset.connected === "true")
        .map((n) => {
          const b = n.getBoundingClientRect();
          const k = c.width / r.width;
          return g.getImageData(
            (b.x + b.width / 2 - r.x) * k,
            (b.y + b.height / 2 - r.y) * k + 2,
            1,
            1,
          ).data[3];
        });
    });
    assert(ends.length >= 2);
    assert(
      ends.every((a) => a > 0),
      "lead misses a socket: " + ends,
    );
    // Kinu's art is inside the document.
    assert.match(
      await page
        .locator(".jacks .kh-socket")
        .first()
        .evaluate((n) => getComputedStyle(n).backgroundImage),
      /^url\("data:image\/webp/,
    );
  }

  // Replug in the middle of the performance.
  await page.getByRole("button", { name: /Tocar$/ }).first().click();
  await page.waitForTimeout(700);
  const flower = page.locator(by(".monitor-of canvas", ".display canvas"));
  const picture = () =>
    flower.evaluate((c) => {
      const d = c.getContext("2d").getImageData(0, 0, 900, 540).data;
      let h = 0;
      for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i + 3]) | 0;
      return h;
    });
  const frames = page.evaluate(
    () =>
      new Promise((done) => {
        const times = [];
        const end = performance.now() + 6000;
        let last = performance.now();
        requestAnimationFrame(function tick(now) {
          times.push(now - last);
          last = now;
          if (now < end) return requestAnimationFrame(tick);
          times.sort((a, b) => a - b);
          const at = (q) =>
            +times[Math.floor(q * (times.length - 1))].toFixed(1);
          done({ n: times.length, p50: at(0.5), p95: at(0.95), max: at(1) });
        });
      }),
  );
  const seen = new Set([await picture()]);
  for (let i = 0; i < 8; i++) {
    const a = await centre(jack(0));
    const b = await centre(jack(4 + ((i + 1) % 4)));
    await page.mouse.move(...a);
    await page.mouse.down();
    await page.mouse.move(b[0], b[1] + 15, { steps: 12 });
    await page.mouse.move(...b);
    await page.mouse.up();
    seen.add(await picture());
    await leads();
  }
  console.log("frames", JSON.stringify(await frames));
  assert(seen.size > 4, "the flower stopped");
  assert.match(
    await page.locator(by('[data-part="visor"]', ".display")).innerText(),
    by(/PLAY/i, /Sonando/),
  );
  await page.getByRole("button", { name: /Detener$/ }).first().click();
  assert.deepEqual(t.errors, []);
}

async function phone() {
  for (const width of [390, 360, 340, 320]) {
    const t = await open({
      viewport: { width, height: 800 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    });
    const { page, jack, labels, leads, shot } = t;
    await shot("movil-" + width);
    const rest = await centre(jack(0));
    await jack(0).tap();
    await jack(5).tap();
    assert.match((await labels())[0], /ECO/);
    await leads();
    // One finger.
    const cdp = await t.context.newCDPSession(page);
    const touch = (type, points) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: points.map(([x, y]) => ({ x, y })),
      });
    const a = await centre(jack(0));
    const b = await centre(jack(6));
    const drag = async () => {
      await touch("touchStart", [a]);
      for (let i = 1; i <= 6; i++)
        await touch("touchMove", [[a[0] + ((b[0] - a[0]) * i) / 6, b[1]]]);
    };
    await drag();
    // The hint gets shorter during the gesture. The target must stay put.
    // In 0.9.0 it moved up and one finger missed it.
    assert.deepEqual(await centre(jack(0)), rest);
    await touch("touchCancel", []);
    assert.match((await labels())[0], /ECO/);
    await leads();
    await drag();
    await touch("touchEnd", []);
    assert.match((await labels())[0], /SALA/);
    await leads();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    assert.deepEqual(t.errors, []);
  }
}

try {
  await Promise.all([desktop(), phone()]);
  console.log("patch bay ok", shots);
} finally {
  await browser.close();
}
