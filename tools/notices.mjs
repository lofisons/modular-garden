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
  // Both faces carry lofisounds: the web is drawn with it, and so are films.
  const sources = [
    ["React", "node_modules/react/LICENSE"],
    ["React DOM", "node_modules/react-dom/LICENSE"],
    ["Scheduler", join(scheduler, "LICENSE")],
    ["Dela Gothic One", "node_modules/@fontsource/dela-gothic-one/LICENSE"],
    ...(desktop
      ? [
          ["Kinu", "vendor/LICENSE-kinu.txt"],
          ["Geist, Geist Mono and Geist Pixel", "vendor/LICENSE-geist.txt"],
        ]
      : [
          [
            "Remix Icon 4.8.0 by Remix Design (https://remixicon.com)\nSVG paths grouped and named for the lofisounds controls.",
            "src/components/lofisounds/core/LICENSE-remixicon.txt",
          ],
          ["Geist", "node_modules/@fontsource-variable/geist/LICENSE"],
          [
            "Geist Mono",
            "node_modules/@fontsource-variable/geist-mono/LICENSE",
          ],
          ["Geist Pixel", "src/styles/fonts/LICENSE-geist.txt"],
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
