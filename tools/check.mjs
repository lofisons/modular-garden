import { execFileSync } from "node:child_process";
const scripts = [
  "live",
  "ensemble",
  "smoke",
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
}
