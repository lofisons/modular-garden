import { writeNotices } from "./tools/notices.mjs";
import { readFileSync, writeFileSync } from "node:fs";
const out = "dist/";
const read = (path) => readFileSync(out + path, "utf8");
const html = read("index.html")
  .replace(
    /href="(\.\/assets\/garden-[^"]+\.svg)"/,
    (_, src) =>
      'href="data:image/svg+xml;base64,' +
      Buffer.from(read(src)).toString("base64") +
      '"',
  )
  .replace(
    /<script [^>]*src="([^"]+)"[^>]*><\/script>/,
    (_, src) =>
      '<script type="module">' +
      read(src).replaceAll("</script", "<\\/script") +
      "</script>",
  )
  .replace(
    /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/,
    (_, css) => "<style>" + read(css) + "</style>",
  );
if (html.includes("./assets/")) throw Error("External asset in offline build");
// The single-file edition also carries the sounds, fonts, styles and icon, and its texts
// and guide in two languages.
const limit = 5_550_000;
const bytes = Buffer.byteLength(html);
if (bytes > limit)
  throw Error(`Offline instrument exceeds ${limit / 1e6} MB (${bytes} bytes)`);
writeFileSync(out + "Modular-Garden.html", html);

writeNotices(out);
