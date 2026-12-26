// node native/compare.mjs · the same garden bounced by the browser and by Rust.
// It fails when the level of a second or the balance of a band drifts apart.
import { createServer } from "vite";
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const server = await createServer({
  root: at(".."),
  configFile: false,
  logLevel: "error",
  server: { host: "127.0.0.1", port: 5197, hmr: false },
  optimizeDeps: { noDiscovery: true },
  plugins: [
    {
      name: "blank",
      configureServer: (s) =>
        void s.middlewares.use("/blank", (_, res) => {
          res.setHeader("Content-Type", "text/html");
          res.end("<!doctype html><title>.</title>");
        }),
    },
  ],
});
await server.listen();
const dir = mkdtempSync(join(tmpdir(), "garden-"));
const bars = 4;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const page = await browser.newPage();
await page.goto("http://127.0.0.1:5197/blank");
const jobs = await page.evaluate(async (bars) => {
  const { bounce } = await import("/src/engine.ts");
  // Chromium starts an oscillator on the default 440 Hz for part of a block when
  // its pitch is only written as an event. Say it twice and the kick is clean.
  const make = OfflineAudioContext.prototype.createOscillator;
  OfflineAudioContext.prototype.createOscillator = function () {
    const osc = make.call(this), f = osc.frequency, set = f.setValueAtTime.bind(f);
    f.setValueAtTime = (v, t) => ((f.value = v), set(v, t));
    return osc;
  };
  const { presets } = await import("/src/music.ts");
  const { examples } = await import("/src/examples.ts");
  const { encode } = await import("/src/project.ts");
  const { sounds } = await import("/src/instruments.ts");
  const { kitFrom, strike } = await import("/src/rhythm.ts");
  const { empty } = await import("/src/roots.ts");
  const { loadBank } = await import("/src/bank.ts");
  const { side, factoryDisc } = await import("/src/decks.ts");
  await loadBank();
  const base = presets[0].patch;
  const list = [
    ...presets.map((x) => [x.title ?? x.name, x.patch]),
    ...examples.map((b) => [b.title, b.patch]),
    // One voice at a time, dry, so nothing hides behind the mix.
    ...sounds.map((s) => [
      "solo " + s,
      { ...base, evolve: false, timbres: Array(5).fill(s), levels: [80, 0, 0, 0, 0], routes: [3, -1, -1, -1], echo: 0, room: 0 },
    ]),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const kit = kitFrom([0, 0, 0]);
      kit.rows[i].steps = { 0: strike(0.9), 6: strike(0.6), 11: strike(0.9) };
      const garden = empty();
      return ["golpe " + kit.rows[i].name, { ...base, evolve: false, garden, kit, levels: [0, 0, 0, 80, 0], routes: [-1, -1, -1, 3], echo: 0, room: 0 }];
    }),
    // The turntables alone: in time, out of time, filtered, with echo.
    ...[
      [{ on: true, clip: factoryDisc("Tunel") }, {}, -100],
      [{ on: true, clip: factoryDisc("Lamina"), sync: false, speed: 83, tone: -60, echo: 70 }, {}, -40],
      [{ on: true, clip: { ...factoryDisc("Cafetera"), from: 0.5, to: 2.7, beats: 3 }, tone: 45 }, { on: true, clip: factoryDisc("Neon") }, 20],
    ].map(([a, b, cross], i) => ["platos " + (i + 1), { ...base, evolve: false, levels: [0, 0, 0, 0, 0], room: 0, decks: { cross, sides: [{ ...side(), ...a }, { ...side(), ...b }] } }]),
  ];
  const out = [];
  for (const [name, patch] of list) {
    const b = await bounce(patch, bars);
    const pcm = new Float32Array(b.length * 2);
    for (let i = 0; i < b.length; i++) for (const c of [0, 1]) pcm[2 * i + c] = b.getChannelData(c)[i];
    let s = "";
    const u = new Uint8Array(pcm.buffer);
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    out.push([name, encode({ title: "x", patch, scenes: [], repeat: false }), btoa(s)]);
  }
  return out;
}, bars);
await browser.close();
await server.close();
execFileSync("cargo", ["build", "--release", "-q", "-p", "garden-engine", "--example", "bounce"], { cwd: at("."), stdio: "inherit" });
const read = (buf) => new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const db = (x) => 10 * Math.log10(Math.max(1e-12, x));
const rate = 44100;
// Energy in five bands, by one-pole splits. Enough to hear a missing colour.
function bands(x) {
  const edges = [150, 600, 2400, 7000], out = [];
  let rest = Float64Array.from({ length: x.length / 2 }, (_, i) => (x[2 * i] + x[2 * i + 1]) / 2);
  for (const f of edges) {
    const k = 1 - Math.exp((-2 * Math.PI * f) / rate);
    let y = 0, sum = 0;
    rest = rest.map((v) => { y += (v - y) * k; sum += y * y; return v - y; });
    out.push(db(sum / rest.length));
  }
  out.push(db(rest.reduce((s, v) => s + v * v, 0) / rest.length));
  return out;
}
let bad = 0;
if (process.env.ONLY) jobs.splice(0, jobs.length, ...jobs.filter(([n]) => n.includes(process.env.ONLY)));
for (const [name, seed, base64] of jobs) {
  writeFileSync(join(dir, "in"), seed);
  execFileSync(at("target/release/examples/bounce"), [join(dir, "in"), join(dir, "out"), String(bars)], { stdio: process.env.LOUD ? "inherit" : "ignore" });
  const web = read(Buffer.from(base64, "base64")), own = read(readFileSync(join(dir, "out")));
  let drift = 0, cross = 0, a2 = 0, b2 = 0;
  for (let from = 0; from + rate * 2 <= web.length; from += rate * 2) {
    let a = 0, b = 0;
    for (let i = from; i < from + rate * 2; i++) {
      a += web[i] ** 2; b += own[i] ** 2; cross += web[i] * own[i];
    }
    a2 += a; b2 += b;
    if (db(a / rate / 2) > -60) drift = Math.max(drift, Math.abs(db(a) - db(b)));
  }
  const w = bands(web), o = bands(own), top = Math.max(...w);
  const color = Math.max(...w.map((v, i) => (v > top - 25 ? Math.abs(v - o[i]) : 0)));
  const like = cross / Math.sqrt(a2 * b2);
  if (process.env.KEEP) writeFileSync(process.env.KEEP, web), writeFileSync(process.env.KEEP + ".own", own);
  const ok = web.length === own.length && drift < 0.3 && color < 0.3;
  bad += !ok;
  console.log(`${ok ? "ok " : "BAD"} ${name.padEnd(20)} level ±${drift.toFixed(2)} dB  colour ±${color.toFixed(2)} dB  correlation ${like.toFixed(4)}`);
}
process.exitCode = bad ? 1 : 0;
