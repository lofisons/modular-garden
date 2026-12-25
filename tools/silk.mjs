// Copies Silk (lofisons/lofisounds, its silk/ folder) into the app: core, film,
// react, its sheet and its fonts, into src/components/silk. It stands on
// lofisounds' core and primitives, so those are copied beside it.
// The copy is ours; look at the difference with `git diff src/components/silk`.
//   node tools/silk.mjs ../lofisounds
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const from = resolve(process.argv[2] ?? "../lofisounds"), silk = join(from, "silk"), here = resolve(import.meta.dirname, "..", "src", "components"), to = join(here, "silk");
if (!existsSync(join(silk, "core", "film.ts"))) throw new Error(`no Silk in ${from}`);
rmSync(to, { recursive: true, force: true });
mkdirSync(join(to, "fonts"), { recursive: true });
const wanted = (f) => !/\.test\.[cm]?js$/.test(f);
for (const part of ["core", "film", "react"]) cpSync(join(silk, part), join(to, part), { recursive: true, filter: wanted });
cpSync(join(silk, "silk.css"), join(to, "silk.css"));

// its fonts, with the ranges its own pages use
const build = readFileSync(join(silk, "demo", "build.mjs"), "utf8"), faces = [];
for (const [, name, file, weight, rest] of build.matchAll(/font\("([^"]+)", "([^"]+\.woff2)", ("[^"]+"|\d+)\)(?:\.replace\(" }", "([^"]+)"\))?/g)) {
  cpSync(join(silk, "demo", "assets", file), join(to, "fonts", file));
  faces.push(`@font-face { font-family: "${name}"; src: url("./${basename(file)}") format("woff2"); font-weight: ${weight.replaceAll('"', "")}; font-display: swap;${rest ?? " }"}`);
}
if (faces.length < 6) throw new Error("Silk's fonts were not found in demo/build.mjs");
for (const f of ["dela.txt", "geist.txt", "geist-mono.txt", "geist-pixel.txt"]) cpSync(join(silk, "demo", "assets", f), join(to, "fonts", f));
writeFileSync(join(to, "fonts", "fonts.css"), faces.join("\n") + "\n");
console.log(`Silk copied from ${silk} into ${to}`);
