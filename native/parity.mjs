// node native/parity.mjs · what the TypeScript plan plays, for the Rust one to match.
import { createServer } from "vite";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const server = await createServer({
  root: at(".."),
  configFile: false,
  logLevel: "error",
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
});
const load = (name) => server.ssrLoadModule("/src/" + name);
const { plan, modulation, variation } = await load("score.ts");
const { presets, random, growth } = await load("music.ts");
const { examples } = await load("examples.ts");
const { empty, build, qualities, guide } = await load("roots.ts");
const { sounds } = await load("instruments.ts");
const { kitFrom, euclid } = await load("rhythm.ts");
const { encode, decode } = await load("project.ts");
const { sustained } = await load("harmony.ts");
const { center } = await load("motion.ts");

let serial = 7;
const r = () => random(serial++ * 31);
const int = (a, b) => a + Math.floor(r() * (b - a + 1));
const pick = (list) => list[int(0, list.length - 1)];
const kinds = Object.keys(qualities);
const colors = ["Triada", "6", "7", "maj7", "9", "11", "13"];
const chords = [];
function chord(prev = []) {
  const args = [int(0, 11), pick(kinds), pick(colors), prev, int(0, 100), int(0, 3), int(0, 40) / 1000, r() < 0.3];
  const out = build(...args);
  chords.push({ args, out });
  return out;
}
// A patch that uses a bit of everything, drawn from a fixed series.
function wild() {
  const p = structuredClone(pick(presets).patch);
  Object.assign(p, {
    seed: int(0, 2147483647),
    root: int(0, 11),
    scale: pick(["Menor", "Mayor", "Dórica", "Pentatónica"]),
    steps: p.steps.map(() => int(-1, 9)),
    evolve: r() < 0.8,
    levels: [50, 40, 60, 40, 30],
    timbres: Array.from({ length: 5 }, () => pick(sounds)),
  });
  const g = (p.garden = empty());
  g.ensemble = r() < 0.5;
  g.arp = pick(["↑", "↓", "↕"]);
  const n = int(0, 4);
  for (let i = 0; i < n; i++) g.chords.push(chord(g.chords.at(-1)?.notes));
  g.tracks.forEach((t, id) => {
    t.mode = pick(["Manual", "Loop", "Follow", "Grow", "Grow", ...(id ? [] : ["Arp"])]);
    t.size = int(1, 24);
    t.division = pick([1, 2, 2, 4]);
    t.swing = pick([0, 0, 25]);
    t.offset = int(-5, 5);
    t.direction = pick(["→", "→", "←", "↔"]);
    if (r() < 0.4) t.cells[int(0, t.size - 1)] = [{ n: int(36, 80), v: 0.7, len: 1.5 }];
  });
  if (r() < 0.6) {
    p.kit = kitFrom(p.drums);
    p.kit.swing = 18;
    p.kit.rows[5].steps = euclid(16, int(1, 9), int(0, 5));
    p.kit.rows[2].steps[3] = { level: 0.5, chance: 60, repeat: 3, nudge: -12, every: 2, pitch: 3, tail: 80 };
  }
  if (r() < 0.8) {
    p.growth = growth();
    for (const k of ["density", "mutation", "memory", "drift", "tension", "human"]) p.growth[k] = int(0, 100);
    p.growth.pace = int(1, 4);
    p.growth.locks = p.growth.locks.map(() => r() < 0.25);
  }
  if (r() < 0.7)
    p.links = Array.from({ length: int(1, 4) }, () => ({
      source: pick(["Orbit", "Wind", "Clock", "Kick", "Pitch"]),
      target: pick(["Corte", "Eco", "Afinación", "Probabilidad", "Velocidad"]),
      amount: int(-100, 100),
      period: int(1, 64),
    }));
  if (r() < 0.3)
    p.motion = {
      enabled: true,
      bars: 1,
      path: Array.from({ length: 64 }, () => ({ x: int(0, 1000) / 1000, y: int(0, 1000) / 1000 })),
    };
  if (r() < 0.25) {
    g.take = { bars: 1, events: [{ at: 0.3, len: 6.2, chord: { ...chord(), velocity: 0.6 } }, { at: 6.5, len: 9, chord: { ...chord(), bass: 38 } }] };
    g.useTake = true;
  }
  return p;
}
const round = (x) => (x == null ? null : Math.round(x * 1e9) / 1e9);
const events = (list) =>
  list.map((e) => [e.id, e.n, e.v, e.at, e.len, e.tune, e.decay].map(round));
const patches = [
  ...presets.map((x) => x.patch),
  ...examples.flatMap((b) => [b.patch, ...b.scenes.map((s) => s.patch)]),
  ...Array.from({ length: +(process.env.CASES ?? 26) }, wild),
];
const cases = patches.map((patch, i) => {
  // Two bars from the start, then a bar far into the set. A held chord on some.
  const active = i % 3 === 2 ? chord() : undefined;
  const parts = active && sustained(patch.garden ?? empty(), active, 40);
  const ticks = [...Array.from({ length: 32 }, (_, k) => k), ...Array.from({ length: 16 }, (_, k) => 944 + k)];
  return {
    patch: decode(encode({ title: "x", patch, scenes: [], repeat: false })).patch,
    active,
    ticks: ticks.map((tick) => {
      const list = plan(patch, tick, { active, parts, velocity: 0.7, resume: new Set(active && tick % 16 === 0 ? [1, 4] : []) });
      const m = modulation(patch, tick, list, active);
      return [tick, events(list), [m.cutoff, m.echo, m.tune].map(round)];
    }),
    vary: variation(patch, i, 991 + i).steps,
  };
});
// The recorded bank and the two turntables.
const bank = await load("bank.ts"), D = await load("decks.ts");
bank.fillBank(new Uint8Array(readFileSync(at("../src/bank/sounds.bin"))));
const discs = bank.loops.map((l) => {
  const d = D.factoryDisc(l.name), part = { ...d, from: 0.5, to: 1.75, beats: 3 };
  return {
    name: l.name, hash: d.hash, bpm: D.bpmOf(d),
    places: [0, 5, 17, 40].map((t) => D.placeOf(part, t)),
    tools: ["trim", "loud", "reverse", "soft"].map((t) => D.work(part, t).hash),
    pads: D.toPads(part).map((c) => c.hash),
  };
});
const sides = Array.from({ length: 12 }, () => {
  const side = { ...D.side(), clip: D.factoryDisc(pick(bank.loops).name), sync: r() < 0.5, speed: int(25, 200), tone: int(-100, 100), level: int(0, 100) };
  const bpm = int(48, 180), decks = { cross: int(-100, 100), sides: [side, D.side()] }, tone = D.toneOf(side.tone);
  return { bpm, decks: { ...decks, sides: [{ ...side, clip: { ...side.clip, pcm: "" } }, decks.sides[1]] }, want: [D.paceOf(side, bpm), ...D.gainsOf(decks), tone.high, tone.low] };
});
const tables = { discs, sides, kits: bank.kits.map((k) => ({ name: k.name, hashes: bank.kitClips(k.name).map((c) => c.hash) })) };
writeFileSync(
  at("core/tests/parity.json"),
  JSON.stringify({
    cases,
    chords,
    tables,
    random: [0, 1, 36, -5, 2147483647, 4294967311].map((n) => [n, random(n)]),
    guides: [0, 1, 2, 3, 4, 5, 6].map((d) => guide([0, 2, 3, 5, 7, 9, 10], d)),
    seeds: examples.map(encode),
  }),
);
await server.close();
console.log(cases.length, "gardens,", chords.length, "chords");
