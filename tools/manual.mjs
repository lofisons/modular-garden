import { webBook } from "./book.mjs";
import { named } from "./face.mjs";
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const read = (path) => readFileSync(path, "utf8");
const version = JSON.parse(read("package.json")).version;
const pad = (n) => String(n).padStart(2, "0");
const english = JSON.parse(read("src/english.json"));
/** The book in each language, and what is around its lessons. */
const books = [
  {
    language: "es",
    file: "MANUAL.md",
    pdf: "docs/Manual-Modular-Garden.pdf",
    title: "Manual para tocar",
    start:
      "Empieza con **Sesión → Café al sol → Tocar canción**. Si prefieres tocar desde cero, abre **Bloom en vivo** y mantén **E + 1**. Pulsa **?** para abrir el manual. **Ir a** deja el ejercicio junto a los controles. Avanza con las flechas a tu ritmo.",
    links:
      "[Manual ilustrado en PDF](docs/Manual-Modular-Garden.pdf) · [Volver al proyecto](README.md) · [English](MANUAL.en.md)",
    find: "Encuentra un ejercicio",
    tryIt: "Pruébalo",
    silent: "Si no suena",
    help: "Toca la pantalla para activar el audio. Revisa el volumen del dispositivo y el Máster. Si falta una sola pista, mira su nivel, M, S, el modo y su cable. Si las letras no disparan notas, sal de los campos de texto y selectores. Elige una pista y vuelve a tocar. Guarda una copia .garden antes de cambiar de equipo o borrar datos del navegador.",
    index: "índice",
    web: "Instrumento web",
    art: "Tornamesa, osciloscopio y sintetizador",
    cover:
      "Quince ejercicios para pasar de una tecla a una canción. Empieza donde quieras. Cada página tiene algo que puedes probar con las manos.",
    guide: "Guía de bolsillo / Índice",
    open: "Abre el jardín",
    how: "Abre la web o extrae el ZIP y abre <strong>Modular-Garden.html</strong>. Pulsa <strong>?</strong> y elige <strong>Ir a</strong> para practicar junto a los controles.",
    brief:
      "Toca la pantalla y revisa el volumen y el Máster. Si falta una pista, comprueba M, S, el modo y su cable. Si las letras no tocan, sal del campo de texto o del selector.",
  },
  {
    language: "en",
    file: "MANUAL.en.md",
    pdf: "docs/Modular-Garden-Guide.pdf",
    title: "A guide for playing",
    start:
      "Start with **Session → Café al sol → Play song**. To play from scratch, open **Live Bloom** and hold **E + 1**. Press **?** to open the manual. **Go to** leaves the exercise beside the controls. Move on with the arrows at your own pace.",
    links:
      "[Illustrated guide in PDF](docs/Modular-Garden-Guide.pdf) · [Back to the project](README.en.md) · [Español](MANUAL.md)",
    find: "Find an exercise",
    tryIt: "Try it",
    silent: "If there is no sound",
    help: "Tap the screen to wake the audio. Check the volume of your device and the Master. If only one track is missing, look at its level, M, S, its mode and its cable. If the letters do not play notes, leave the text fields and the lists. Choose a track and play again. Save a .garden copy before you change computers or clear the browser's data.",
    index: "index",
    web: "Web instrument",
    art: "Turntable, oscilloscope and synthesizer",
    cover:
      "Fifteen exercises to go from one key to a song. Start wherever you like. Every page has something to try with your hands.",
    guide: "Pocket guide / Index",
    open: "Open the garden",
    how: "Open the web, or extract the ZIP and open <strong>Modular-Garden.html</strong>. Press <strong>?</strong> and choose <strong>Go to</strong> to practice beside the controls.",
    brief:
      "Tap the screen and check the volume and the Master. If a track is missing, check M, S, its mode and its cable. If the letters do not play, leave the text field or the list.",
  },
];
for (const book of books) {
  const lessons = webBook(book.language);
  /** What a control or a panel is called in this book. */
  const tr = (text) => (book.language === "en" && english[text]) || text;
  const markdown = [
    "# Modular Garden · " + book.title,
    book.start,
    book.links,
    "## " + book.find,
    lessons
      .map((l, i) => "- [" + pad(i + 1) + " · " + l.title + "](#" + l.key + ")")
      .join("\n"),
    ...lessons.flatMap((l, i) => [
      '<a id="' + l.key + '"></a>',
      "## " + pad(i + 1) + " · " + l.title,
      "*" + tr(l.panel) + "* · " + l.intro,
      ...l.items.map(([k, v]) => "**" + k + "**  \n" + v),
      "### " + book.tryIt,
      l.steps.map((s, i) => i + 1 + ". " + s).join("\n"),
      "> " + l.tip,
    ]),
    "## " + book.silent,
    book.help,
    "lofisons · Modular Garden web " + version + "\n",
  ]
    .join("\n\n")
    .replaceAll("  \n", "\n\n");
  writeFileSync(book.file, markdown);
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--no-sandbox"],
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 1240, height: 942 },
      locale: book.language,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    p.setDefaultTimeout(5000);
    await p.route("http://localhost/", (r) =>
      r.fulfill({ path: "dist/Modular-Garden.html", contentType: "text/html" }),
    );
    await p.goto("http://localhost/");
    const watching = p.getByRole("dialog", { name: tr("Invernadero") });
    const click = async (name) =>
      ((await watching.count()) ? watching : p)
        .getByRole("button", { name: named(tr(name)), exact: true })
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
    await p.getByLabel(tr("Tema del manual")).selectOption("6");
    await p.screenshot({ path: "dist/manual-mobile.png" });
    await click(book.language === "en" ? "Go to Rhythm" : "Ir a Ritmo");
    await p.locator('[data-page="rhythm"]').waitFor();
    assert.deepEqual(errors, []);
    const folio = (n) =>
      '<div class="folio"><a href="#index">Modular Garden / ' +
      book.index +
      "</a><span>" +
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
          tr(l.panel) +
          "</span><span>" +
          pad(i + 3) +
          "</span></a>",
      )
      .join("");
    const html = [
      '<div class="leaf cover"><div class="cover-head"><span>lofisons</span><span>' +
        book.web +
        " / " +
        version +
        '</span></div><div><h1>Modular<br>Garden</h1><div class="kana" lang="ja">モジュラーガーデン</div></div><div class="cover-art"><img src="' +
        art +
        '" alt="' +
        book.art +
        '"></div><div><h2>' +
        book.title +
        "</h2><p>" +
        book.cover +
        "</p></div></div>",
      '<div class="leaf" id="index"><div class="sheet-content"><div class="chapter">' +
        book.guide +
        "</div><h2>" +
        book.open +
        "</h2><p>" +
        book.how +
        '</p><div class="toc">' +
        toc +
        "</div><h3>" +
        book.silent +
        "</h3><p>" +
        book.brief +
        "</p></div>" +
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
      '<!doctype html><html lang="' +
        book.language +
        "\" style='" +
        (colours ?? "").replaceAll("'", '"') +
        '\'><head><meta charset="utf-8"><title>Modular Garden · ' +
        book.title +
        "</title><style>" +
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
      path: book.pdf,
      printBackground: true,
      preferCSSPageSize: true,
      tagged: true,
      outline: true,
    });
    assert.deepEqual(over, []);
  } finally {
    await browser.close();
  }
}
