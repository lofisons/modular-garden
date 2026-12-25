import { readFileSync, copyFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
export function writeNotices(dir, desktop = false) {
  const scheduler = dirname(
    require.resolve("scheduler", {
      paths: [dirname(require.resolve("react-dom"))],
    }),
  );
  // Both faces carry Silk: the web is drawn with it, and so are films.
  const sources = [
    ["React", "node_modules/react/LICENSE"],
    ["React DOM", "node_modules/react-dom/LICENSE"],
    ["Scheduler", join(scheduler, "LICENSE")],
    ["Dela Gothic One", "src/components/silk/fonts/dela.txt"],
    ...(desktop
      ? [
          ["Kinu", "vendor/LICENSE-kinu.txt"],
          ["Geist, Geist Mono and Geist Pixel", "vendor/LICENSE-geist.txt"],
        ]
      : [
          ["Geist", "src/components/silk/fonts/geist.txt"],
          ["Geist Mono", "src/components/silk/fonts/geist-mono.txt"],
          ["Geist Pixel", "src/components/silk/fonts/geist-pixel.txt"],
          ["@ui-sdk/core", "node_modules/@ui-sdk/core/LICENSE"],
          ["@ui-sdk/react", "node_modules/@ui-sdk/react/LICENSE"],
          [
            "Audio UI primitives",
            "src/components/lofisounds/primitives/LICENSE-audio-ui.txt",
          ],
        ]),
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
