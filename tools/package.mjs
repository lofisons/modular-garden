import { createServer } from "vite";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  copyFileSync,
  writeFileSync,
  renameSync,
  mkdtempSync,
  readdirSync,
  lstatSync,
  statSync,
  utimesSync,
} from "node:fs";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
const job = mkdtempSync("dist/release-");
const files = join(job, "booklet");
const src = join(job, "source");
const name = "Modular-Garden";
const guide = "docs/Manual-Modular-Garden.pdf";
const text = (f) => readFileSync(f, "utf8");
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: "custom",
  configFile: false,
});
const { examples, seedNames } = await vite.ssrLoadModule("/src/examples.ts");
const { encode, decode, release } = await vite.ssrLoadModule("/src/project.ts");
await vite.close();
assert.equal(JSON.parse(text("package.json")).version, release);
assert.ok(
  text("MANUAL.md").includes("web " + release),
  "Run pnpm guide to refresh the manual.",
);
assert.ok(readFileSync(guide).subarray(0, 5).toString() === "%PDF-");
assert.ok(text("dist/" + name + ".html").includes(release));
mkdirSync(files + "/ejemplos", { recursive: true });
for (const f of [name + ".html", "LICENSE.txt", "NOTICES.txt"])
  copyFileSync("dist/" + f, files + "/" + f);
copyFileSync(guide, files + "/Manual-Modular-Garden.pdf");
copyFileSync("tools/LEEME.txt", files + "/LEEME.txt");
for (const [i, book] of examples.entries()) {
  const data = encode(book);
  assert.deepEqual(decode(encode(decode(data))), decode(data));
  writeFileSync(
    files + "/ejemplos/0" + (i + 1) + "-" + seedNames[i] + ".garden",
    data,
  );
}

// Create each zip from a new directory. A removed page, a sample that was
// open during a test or a former filename cannot survive an update.
function zip(dir, out) {
  const list = [];
  const walk = (path) => {
    for (const file of readdirSync(join(dir, path)).sort()) {
      const rel = path ? path + "/" + file : file;
      const full = join(dir, rel);
      const st = lstatSync(full);
      if (st.isDirectory()) walk(rel);
      else {
        assert.ok(st.isFile());
        list.push(rel);
        const time = new Date("2026-01-01T00:00:00Z");
        utimesSync(full, time, time);
      }
    }
  };
  walk("");
  const zipPath = resolve(job, out);
  execFileSync("zip", ["-9Xq", zipPath, "-@"], {
    cwd: dir,
    input: list.join("\n") + "\n",
    env: { ...process.env, TZ: "UTC" },
  });
  execFileSync("unzip", ["-t", zipPath]);
  const entries = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" })
    .trim()
    .split("\n");
  assert.deepEqual(entries, list);
  console.log(out, list.length + " files", statSync(zipPath).size + " bytes");
  renameSync(zipPath, out);
}
zip(files, name + ".zip");
// Copy only the source tree and the reader-facing documentation. No
// repository metadata or local environment files belong in a distribution.
function allow(path) {
  const stat = lstatSync(path);
  if (stat.isDirectory()) {
    mkdirSync(join(src, path), { recursive: true });
    for (const child of readdirSync(path).sort()) {
      if (child.startsWith(".")) continue;
      const next = path + "/" + child;
      if (
        lstatSync(next).isDirectory() ||
        /\.(?:ts|tsx|css|json|js|mjs|svg|woff2|png|md|txt|sh|webmanifest|tgz|webp)$/.test(
          next,
        )
      )
        allow(next);
    }
  } else {
    assert.ok(stat.isFile(), path);
    copyFileSync(path, join(src, path));
  }
}
mkdirSync(src + "/docs", { recursive: true });
for (const f of [
  "README.md",
  "MANUAL.md",
  "CHANGELOG.md",
  guide,
  "docs/cafe.mp3",
  "docs/invernadero.webp",
  name + ".zip",
  ".gitignore",
  "LICENSE",
  "index.html",
  "desktop.html",
  "package.json",
  "pnpm-lock.yaml",
  "vite.config.ts",
  "standalone.mjs",
  "tsconfig.json",
  "src",
  "tests",
  "tools",
  "vendor",
  "docs/kinu.md",
])
  allow(f);
zip(src, name + "-source.zip");
const sha = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
writeFileSync(
  "SHA256SUMS",
  [name + ".zip", name + "-source.zip", guide]
    .map((path) => sha(path) + "  " + path + "\n")
    .join(""),
);
