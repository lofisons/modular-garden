import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// The laboratory builds on its own. Nothing in the public builds knows it.
export default defineConfig({
  root: at("."),
  plugins: [react()],
  resolve: { alias: { "#face": at("../src/desktop/face.tsx") } },
  logLevel: "warn",
  build: {
    outDir: at("dist/app"),
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
  },
});
