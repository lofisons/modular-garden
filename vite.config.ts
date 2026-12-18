import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: "./",
  build: {
    outDir: mode === "web" ? "web-dist" : "dist",
    // Portable HTML must inline a single script. On the web keep the runtime
    // stable across patch releases so the browser can reuse it.
    chunkSizeWarningLimit: mode === "web" ? 500 : 600,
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
    assetsInlineLimit: mode === "web" ? 0 : 2000000,
  },
}));
