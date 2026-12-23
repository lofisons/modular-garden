import { build } from "vite";
import { fileURLToPath } from "node:url";
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const configFile = at("vite.config.ts");
await build({ configFile });
await build({
  configFile,
  build: { ssr: at("door.ts"), outDir: at("dist/door") },
});
