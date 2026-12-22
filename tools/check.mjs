import { execFileSync } from "node:child_process";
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
];
for (const name of scripts) {
  console.log("\n• " + name);
  execFileSync(process.execPath, ["tools/" + name + ".mjs"], {
    stdio: "inherit",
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
