import { createHash } from "node:crypto";
import {
  copyFileSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { writeNotices } from "./notices.mjs";

const target = "web-dist/";
writeNotices(target);
const template = readFileSync("tools/worker.js", "utf8");
// The site only runs scripts of its own files, so the first one becomes a file.
const page = readFileSync(target + "index.html", "utf8");
const [, first] = page.match(/<script data-first>([\s\S]*?)<\/script>/);
writeFileSync(target + "first.js", first);
const home = page.replace(/<script data-first>[\s\S]*?<\/script>/, '<script src="./first.js"></script>').replace(
  "</head>",
  '<link rel="manifest" href="./manifest.webmanifest"/>\n    <link rel="apple-touch-icon" href="./garden-192.png"/>\n  </head>',
);
writeFileSync(target + "index.html", home);
const files = readdirSync("tools/web");
for (const file of files) copyFileSync("tools/web/" + file, target + file);
const shell = [
  "./",
  "first.js",
  ...files,
  ...readdirSync(target + "assets").map((name) => "assets/" + name),
];
const revision = createHash("sha256").update(template).update(home);
for (const path of shell.slice(1)) revision.update(readFileSync(target + path));
writeFileSync(
  target + "garden-worker.js",
  "const FILES = " +
    JSON.stringify(shell) +
    ", REVISION = " +
    JSON.stringify(revision.digest("hex").slice(0, 16)) +
    ";\n" +
    template,
);
