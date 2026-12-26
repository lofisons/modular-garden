import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// The laboratory builds on its own. Nothing in the public builds knows it.
export default defineConfig({
  root: at("."),
  assetsInclude: ["**/*.bin"],
  plugins: [react()],
  resolve: { alias: { "#face": at("./face.tsx") } },
  logLevel: "warn",
  build: {
    // Silk names a colour for a light and a dark palette with light-dark().
    cssTarget: ["chrome123", "safari17.5", "firefox120"],
    outDir: at("dist/app"),
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
  },
});
