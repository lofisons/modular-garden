import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const face = fileURLToPath(new URL("src/web/face.tsx", import.meta.url));

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: { alias: { "#face": face } },
  base: "./",
  assetsInclude: ["**/*.bin"],
  build: {
    // Silk names a colour for a light and a dark palette with light-dark().
    cssTarget: ["chrome123", "safari17.5", "firefox120"],
    outDir: mode === "web" ? "web-dist" : "dist",
    // Portable HTML must inline a single script. On the web keep the runtime
    // stable across patch releases so the browser can reuse it.
    chunkSizeWarningLimit: mode === "web" ? 500 : 700,
    rolldownOptions: {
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
