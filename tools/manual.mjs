import { webBook } from "./book.mjs";
import { named } from "./face.mjs";
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const read = (path) => readFileSync(path, "utf8");
const lessons = webBook();
const version = JSON.parse(read("package.json")).version;
const pad = (n) => String(n).padStart(2, "0");
const markdown = [
  "# Modular Garden · Manual para tocar",
  "Empieza con **Sesión → Café al sol → Tocar canción**. Si prefieres tocar desde cero, abre **Bloom en vivo** y mantén **E + 1**. Pulsa **?** para abrir el manual. **Ir a** deja el ejercicio junto a los controles. Avanza con las flechas a tu ritmo.",
  "[Manual ilustrado en PDF](docs/Manual-Modular-Garden.pdf) · [Volver al proyecto](README.md)",
  "## Encuentra un ejercicio",
  lessons
    .map((l, i) => "- [" + pad(i + 1) + " · " + l.title + "](#" + l.key + ")")
    .join("\n"),
  ...lessons.flatMap((l, i) => [
    '<a id="' + l.key + '"></a>',
    "## " + pad(i + 1) + " · " + l.title,
    "*" + l.panel + "* · " + l.intro,
    ...l.items.map(([k, v]) => "**" + k + "**  \n" + v),
    "### Pruébalo",
    l.steps.map((s, i) => i + 1 + ". " + s).join("\n"),
    "> " + l.tip,
  ]),
  "## Si no suena",
  "Toca la pantalla para activar el audio. Revisa el volumen del dispositivo y el Máster. Si falta una sola pista, mira su nivel, M, S, el modo y su cable. Si las letras no disparan notas, sal de los campos de texto y selectores. Elige una pista y vuelve a tocar. Guarda una copia .garden antes de cambiar de equipo o borrar datos del navegador.",
  "lofisons · Modular Garden web " + version + "\n",
]
  .join("\n\n")
  .replaceAll("  \n", "\n\n");
writeFileSync("MANUAL.md", markdown);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1240, height: 942 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.setDefaultTimeout(5000);
  await p.route("http://localhost/", (r) =>
    r.fulfill({ path: "dist/Modular-Garden.html", contentType: "text/html" }),
  );
  await p.goto("http://localhost/");
  const watching = p.getByRole("dialog", { name: "Invernadero" });
  const click = async (name) =>
    ((await watching.count()) ? watching : p)
      .getByRole("button", { name: named(name), exact: true })
      .last()
      .click();
  await click("Manual");
  const all = [];
  for (let i = 0; i < lessons.length; i++) {
    await p.locator(".guideMenu button").nth(i).click();
    const el = p.locator(".guidePage .lesson");
    assert.equal(await el.locator("h2").textContent(), lessons[i].title);
    if (i === 1) await p.screenshot({ path: "dist/manual-app.png" });
    all.push(await el.evaluate((el) => el.outerHTML));
  }
  await click("Cerrar");
  await click("Sesión");
  await click("Café al sol");
  await click("Invernadero");
  await click("Tocar");
  await p.waitForTimeout(410);
  const art = await p
    .locator(".printScreen canvas")
    .evaluate((c) => c.toDataURL("image/jpeg", 0.94));
  await click("Detener");
  await click("← Volver");
  await p.setViewportSize({ width: 360, height: 740 });
  await p.keyboard.press("?");
  await p.getByLabel("Tema del manual").selectOption("6");
  await p.screenshot({ path: "dist/manual-mobile.png" });
  await click("Ir a Ritmo");
  await p.locator('[data-page="rhythm"]').waitFor();
  assert.deepEqual(errors, []);
  const folio = (n) =>
    '<div class="folio"><a href="#index">Modular Garden / índice</a><span>' +
    pad(n) +
    " / " +
    (lessons.length + 2) +
    "</span></div>";
  const toc = lessons
    .map(
      (l, i) =>
        '<a href="#' +
        l.key +
        '"><span>' +
        pad(i + 1) +
        "</span>" +
        l.title +
        "<span>" +
        l.panel +
        "</span><span>" +
        pad(i + 3) +
        "</span></a>",
    )
    .join("");
  const html = [
    '<div class="leaf cover"><div class="cover-head"><span>lofisons</span><span>Instrumento web / ' +
      version +
      '</span></div><div><h1>Modular<br>Garden</h1><div class="kana" lang="ja">モジュラーガーデン</div></div><div class="cover-art"><img src="' +
      art +
      '" alt="Tornamesa, osciloscopio y sintetizador"></div><div><h2>Manual para tocar</h2><p>Catorce ejercicios para pasar de una tecla a una canción. Empieza donde quieras. Cada página tiene algo que puedes probar con las manos.</p></div></div>',
    '<div class="leaf" id="index"><div class="sheet-content"><div class="chapter">Guía de bolsillo / Índice</div><h2>Abre el jardín</h2><p>Abre la web o extrae el ZIP y abre <strong>Modular-Garden.html</strong>. Pulsa <strong>?</strong> y elige <strong>Ir a</strong> para practicar junto a los controles.</p><div class="toc">' +
      toc +
      "</div><h3>Si no suena</h3><p>Toca la pantalla y revisa el volumen y el Máster. Si falta una pista, comprueba M, S, el modo y su cable. Si las letras no tocan, sal del campo de texto o del selector.</p></div>" +
      folio(2) +
      "</div>",
    ...all.map(
      (body, i) =>
        '<div class="leaf guidePage" id="' +
        lessons[i].key +
        '">' +
        body +
        folio(i + 3) +
        "</div>",
    ),
  ].join("");
  // Separate printing document. Keep only the app's bundled font faces and page styles.
  const styles = await p.locator("style").allTextContents();
  const colours = await p.locator("html").getAttribute("style");
  const print = await browser.newPage();
  await print.emulateMedia({ media: "print" });
  await print.setContent(
    '<!doctype html><html lang="es" style=\'' +
      (colours ?? "").replaceAll("'", '"') +
      '\'><head><meta charset="utf-8"><title>Modular Garden · Manual para tocar</title><style>' +
      styles.join("\n") +
      read("tools/manual.css") +
      '</style></head><body class="silk">' +
      html +
      "</body></html>",
  );
  const over = await print.evaluate(async () => {
    await document.fonts.ready;
    const pages = [...document.querySelectorAll(".leaf")];
    for (const el of pages)
      if (
        el.lastElementChild.getBoundingClientRect().bottom >
        el.getBoundingClientRect().bottom - 25
      )
        el.classList.add("compact");
    return pages
      .map((el) => [
        el.id,
        Math.round(
          el.getBoundingClientRect().bottom -
            el.lastElementChild.getBoundingClientRect().bottom,
        ),
        el.scrollWidth - el.clientWidth,
      ])
      .filter(([, space, width]) => space < 18 || width > 2);
  });
  console.log("Pages needing more room", over);
  await print.pdf({
    path: "docs/Manual-Modular-Garden.pdf",
    printBackground: true,
    preferCSSPageSize: true,
    tagged: true,
    outline: true,
  });
  assert.deepEqual(over, []);
} finally {
  await browser.close();
}
