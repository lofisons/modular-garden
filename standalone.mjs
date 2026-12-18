import { writeNotices } from "./tools/notices.mjs";
import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => readFileSync("dist/" + path, "utf8");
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
writeFileSync("dist/Modular-Garden.html", html);

writeNotices("dist");
