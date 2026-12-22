import { readFileSync, copyFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
export function writeNotices(dir) {
  const scheduler = dirname(
    require.resolve("scheduler", {
      paths: [dirname(require.resolve("react-dom"))],
    }),
  );
  const sources = [
    ["React", "node_modules/react/LICENSE"],
    ["React DOM", "node_modules/react-dom/LICENSE"],
    ["Scheduler", join(scheduler, "LICENSE")],
    ["Kinu", "vendor/LICENSE-kinu.txt"],
    ["Geist and Geist Mono", "vendor/LICENSE-geist.txt"],
    ["Dela Gothic One", "node_modules/@fontsource/dela-gothic-one/LICENSE"],
  ];
  const notices = sources.map(
    ([library, file]) =>
      library +
      "\n" +
      "=".repeat(42) +
      "\n" +
      readFileSync(file, "utf8").trim() +
      "\n",
  );
  writeFileSync(join(dir, "NOTICES.txt"), notices.join("\n"));
  copyFileSync("LICENSE", join(dir, "LICENSE.txt"));
}
