import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// One instrument, two faces. The web edition and its offline HTML are drawn in
// Silk. --mode desktop draws the same instrument in Kinu.
const face = (mode: string) =>
  fileURLToPath(
    new URL(
      mode === "desktop" ? "src/desktop/face.tsx" : "src/web/face.tsx",
      import.meta.url,
    ),
  );

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: { alias: { "#face": face(mode) } },
  base: "./",
  assetsInclude: ["**/*.bin"],
  build: {
    // Silk names a colour for a light and a dark palette with light-dark().
    ...(mode !== "desktop" && {
      cssTarget: ["chrome123", "safari17.5", "firefox120"],
    }),
    outDir: { web: "web-dist", desktop: "dist-desktop" }[mode] ?? "dist",
    // Portable HTML must inline a single script. On the web keep the runtime
    // stable across patch releases so the browser can reuse it.
    chunkSizeWarningLimit: mode === "web" ? 500 : 700,
    rolldownOptions: {
      input: mode === "desktop" ? "desktop.html" : "index.html",
      output: {
        codeSplitting:
          mode === "web"
            ? {
                groups: [
                  {
                    name: "react",
                    test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                  },
                ],
              }
            : false,
      },
    },
    // The hosted site allows self-hosted fonts. The portable file has no network.
    assetsInlineLimit: mode === "web" ? 0 : 8000000,
  },
}));
