// node lab/run.mjs · build the laboratory and open the door for agents.
import { build } from "vite";
import { fileURLToPath } from "node:url";
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const configFile = at("vite.config.ts");
await build({ configFile });
await build({
  configFile,
  build: { ssr: at("door.ts"), outDir: at("dist/door") },
});
const { openDoor } = await import("./dist/door/door.js");
const { url, page } = await openDoor(
  at("dist/app"),
  +(process.env.PORT ?? 47822),
);
console.log(`
Modular Garden con agentes

  Abre el jardín     ${page}
  Vista al aire      ${page}#aire
  Puerta MCP         ${url}

Ctrl C cierra la puerta. La música vive en la ventana del navegador.`);
