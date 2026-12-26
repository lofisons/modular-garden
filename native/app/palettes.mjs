// node native/app/palettes.mjs · the palettes born in the garden, from src/palettes.ts, as Silk keeps its own.
import { createServer } from "vite";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const server = await createServer({
  root: at("../.."),
  configFile: false,
  logLevel: "error",
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
});
const { own } = await server.ssrLoadModule("/src/palettes.ts");
const n = (c) => "0x" + c.slice(1).toLowerCase();
const all = (list) => `[${list.map(n).join(", ")}]`;
const accent = (a) =>
  `Accent { id: ${JSON.stringify(a.id)}, name: ${JSON.stringify(a.name)}, tone: ${n(a.tone)}, live: ${n(a.live)}, drift: ${n(a.drift)} }`;
const tokens = ["ground", "plate", "well", "cap", "ink", "soft", "side", "edge", "hair", "stop"];
const lines = own.map(
  (p) =>
    `    Palette { id: ${JSON.stringify(p.id)}, name: ${JSON.stringify(p.name)}, dark: ${p.dark}, ${tokens
      .map((t) => `${t}: ${n(p.tokens[t])}`)
      .join(", ")}, channels: ${all(p.channels)}, bands: &${all(p.bands)}, accents: &[${p.accents.map(accent).join(", ")}] },`,
);
writeFileSync(
  at("src/born.rs"),
  `// SPDX-License-Identifier: GPL-3.0-only
//! The palettes that were born in the garden. Printed by palettes.mjs from src/palettes.ts: do not edit.
use silk::{Accent, Palette};

#[rustfmt::skip]
pub static BORN: [Palette; ${own.length}] = [
${lines.join("\n")}
];
`,
);
await server.close();
