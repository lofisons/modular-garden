import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => readFileSync("dist/" + path, "utf8");
const html = read("index.html")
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
