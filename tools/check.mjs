import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { desktop } from "./face.mjs";
const scripts = [
  "live",
  "ensemble",
  "smoke",
  "patchbay",
  "garden",
  "motion",
  "roll",
  "layout",
  "touch",
  "hosted",
  "recovery",
  "cut",
  "lessons",
  "mixer",
  "ink",
  "watch",
  "winter",
  "english",
];
for (const name of scripts) {
  // Only the web edition is hosted and speaks English.
  if (desktop && ["hosted", "english"].includes(name)) continue;
  const own = "tools/desktop/" + name + ".mjs";
  const file = desktop && existsSync(own) ? own : "tools/" + name + ".mjs";
  console.log("\n• " + name);
  execFileSync(process.execPath, [file], {
    stdio: "inherit",
    // What is served is the web edition, whoever asks.
    env: { ...process.env, ...(name === "recovery" && { FACE: "" }) },
  });
  if (name === "cut" && process.env.LONG) {
    for (const mode of ["FALLBACK", "DROP"]) {
      execFileSync(process.execPath, ["tools/cut.mjs"], {
        stdio: "inherit",
        env: { ...process.env, [mode]: "1" },
      });
    }
  }
}
