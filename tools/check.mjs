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
  "plates",
  "breakfast",
  "ink",
  "watch",
  "english",
];
// Say some names to play only those: node tools/check.mjs live roll
const asked = process.argv.slice(2);
for (const name of asked.length ? asked : scripts) {
  console.log("\n• " + name);
  const run = (env) =>
    execFileSync(process.execPath, ["tools/" + name + ".mjs"], {
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
  run();
  if (name === "cut" && process.env.LONG)
    for (const mode of ["FALLBACK", "DROP"]) run({ [mode]: "1" });
}
