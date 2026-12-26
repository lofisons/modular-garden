// node native/agents/parity.mjs · what lab/ answers, for the Rust deck to match.
import { createServer } from "vite";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const server = await createServer({
  root: at("../.."),
  configFile: false,
  logLevel: "error",
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
});
const load = (name) => server.ssrLoadModule(name);
const { readAction, perform, touches, orders } = await load("/lab/commands.ts");
const { Deck } = await load("/lab/deck.ts");
const { tools, instructions } = await load("/lab/tools.ts");
const { examples } = await load("/src/examples.ts");
const { presets, random } = await load("/src/music.ts");
const bank = await load("/src/bank.ts");
const { factoryDisc, press } = await load("/src/decks.ts");
const { sounds } = await load("/src/instruments.ts");
bank.fillBank(new Uint8Array(readFileSync(at("../../src/bank/sounds.bin"))));
// The sound of a disc is long: what comes from the factory goes by its name,
// and what comes out is compared by its mark.
const own = new Map(bank.loops.map((l) => [factoryDisc(l.name).hash, "@" + l.name]));
const mine = press({ rate: 8000, sides: [0, 1].map((c) => Float32Array.from({ length: 24000 }, (_, i) => Math.sin(i * (c + 1) / 9) * 0.4)) }, { name: "Mi voz", beats: 4 });
own.set(mine.hash, "@mine");
const short = (v) => JSON.parse(JSON.stringify(v, (k, x) => (x && typeof x === "object" && x.rate && x.pcm ? { ...x, pcm: own.get(x.hash) ?? "" } : x)));
const mute = (v) => JSON.parse(JSON.stringify(v, (k, x) => (k === "pcm" ? "" : x)));
const { encode, decode, initial } = await load("/src/project.ts");

let serial = 3;
const r = () => random(serial++ * 17);
const int = (a, b) => a + Math.floor(r() * (b - a + 1));
const pick = (list) => list[int(0, list.length - 1)];
const some = (f) => (r() < 0.5 ? f() : undefined);
const carols = JSON.parse(readFileSync(at("../../src/carols.json")));
const tracks = ["lead", "pad", "bass", "drums", "air"];
const pitched = ["lead", "pad", "bass", "air"];
const rows = ["kick", "snare", "hat", "open", "rim", "clap", "tom", "shaker"];
const root = () => pick(["C", "F#", "Bb", "E", "A♯", "Cb"]);
const samples = {
  "tempo.set": () => ({ bpm: int(480, 1800) / 10, bars: some(() => int(0, 9)) }),
  "key.set": () => ({ root: root(), scale: pick(["minor", "major", "dorian", "pentatonic"]) }),
  "chords.set": () => ({ chords: Array.from({ length: int(1, 6) }, () => ({ root: root(), kind: pick(["maj", "min", "dim", "aug", "sus2", "sus4", "5"]), color: some(() => pick(["triad", "6", "7", "maj7", "9", "maj9", "11", "13"])) })) }),
  "melody.set": () => ({ steps: Array.from({ length: 8 }, () => int(-1, 9)) }),
  "pattern.vary": () => ({ track: pick(["lead", "bass", "drums"]), amount: int(2, 100) / 100 }),
  "drums.set": () => ({ row: pick(rows), steps: Array.from({ length: int(4, 32) }, () => pick("xXo.")).join(""), swing: some(() => int(0, 50)) }),
  "drums.euclid": () => ({ row: pick(rows), hits: int(0, 16), turn: some(() => int(0, 15)) }),
  "drums.row": () => ({ row: pick(rows), on: some(() => pick(["yes", "no"])), volume: some(() => int(0, 100)) }),
  "track.notes": () => ({ track: pick(pitched), steps: int(4, 64), notes: Array.from({ length: int(1, 9) }, () => ({ at: int(0, 30), pitch: pick([38, "D2", "Bb3", "C-1", "G#4"]), len: int(1, 40) / 4, vel: some(() => int(5, 100) / 100) })) }),
  "carol.set": () => ({ name: pick(carols).name, part: int(0, 8) }),
  "track.mode": () => ({ track: pick(tracks), mode: pick(["manual", "loop", "follow", "grow", "arp"]) }),
  "track.sound": () => ({ track: pick(pitched), sound: pick(sounds) }),
  "sound.dress": () => ({ name: pick(["chimenea", "cajita", "chocolate", "posada", "nevada", "cobija"]), bars: some(() => int(0, 9)) }),
  "mix.set": () => ({ track: pick(tracks), level: int(0, 95), bars: some(() => int(0, 9)) }),
  "mix.pan": () => ({ track: pick(tracks), pan: int(-100, 100) }),
  "filter.set": () => ({ cutoff: int(150, 10000), q: some(() => int(1, 80) / 10), bars: some(() => int(0, 9)) }),
  "space.set": () => ({ echo: some(() => int(0, 85)), room: some(() => int(0, 95)), bars: some(() => int(0, 9)) }),
  "envelope.set": () => ({ attack: r(), decay: r(), sustain: r(), release: r() }),
  "growth.set": () => ({ density: some(() => int(0, 100)), mutation: some(() => int(0, 100)), tension: some(() => int(0, 100)), human: some(() => int(0, 100)), pace: some(() => int(1, 16)) }),
  "kit.set": () => ({ name: pick(["Synth", ...bank.kits.map((k) => k.name)]) }),
  "disc.load": () => ({ side: pick(["a", "b"]), name: pick(["neon", "Tunel", "Cafetera", "Mi  voz"]), play: some(() => pick(["yes", "no"])) }),
  "disc.play": () => ({ side: pick(["a", "a", "b"]), on: pick(["yes", "no"]) }),
  "disc.cross": () => ({ to: int(-100, 100), bars: some(() => int(0, 9)) }),
  "disc.set": () => ({ side: pick(["a", "b"]), level: some(() => int(0, 85)), tone: some(() => int(-100, 100)), echo: some(() => int(0, 85)), bars: some(() => int(0, 9)) }),
  "disc.speed": () => ({ side: "a", sync: some(() => pick(["yes", "no"])), speed: some(() => int(25, 200)) }),
  "disc.edit": () => ({ side: "a", from: some(() => int(0, 250) / 100), to: some(() => int(100, 700) / 100), beats: some(() => int(1, 16)), do: some(() => ["reverse", "loud", "soft"].slice(int(0, 2))) }),
  "disc.slice": () => ({ side: pick(["a", "a", "a", "b"]), row: some(() => pick(rows)) }),
  "seed.load": () => ({ name: "marea" }),
  "motif.keep": () => ({ name: "a\u202eb  c" }),
  "motif.recall": () => ({ name: "a", parts: some(() => ["bass", "drums"]) }),
  "palette.set": () => ({ name: "Nord", mode: some(() => "dark") }),
  "title.set": () => ({ title: "Llu\nvia\u200b hoy" }),
};
const wrong = [
  5, {}, { op: "constructor" }, { op: "mix.set", trak: "bass" }, { op: "mix.set", track: "bass", level: 100 },
  { op: "mix.set", track: "tuba", level: 1 }, { op: "drums.set", row: "hat", steps: "x-x-" }, { op: "melody.set", steps: [1, 2] },
  { op: "melody.set", steps: [1, 2, 3, 4, 5, 6, 7, 1.5] }, { op: "title.set", title: " \n " }, { op: "key.set", root: "H", scale: "minor" },
  { op: "track.notes", track: "bass", steps: 8, notes: [{ at: 0, pitch: "D9", len: 1 }] }, { op: "chords.set", chords: [3] },
];
const gardens = [
  ...presets.map((x) => x.patch),
  ...examples.map((b) => b.patch),
  ...JSON.parse(readFileSync(at("../core/tests/parity.json"))).cases.map((c) => c.patch),
];
const plain = (patch) => decode(encode({ title: "x", patch, scenes: [], repeat: false })).patch;
const cases = [];
function put(patch, action, bar) {
  let out;
  try {
    const a = readAction(action);
    const { patch: next, glides = [], say, palette, title, keep, recall, disc } = perform(patch, a, bar);
    out = { patch: mute(plain(next)), glides, disc, say, palette, title, keep, recall, touches: touches(a) };
  } catch (e) {
    out = { error: e.message };
  }
  cases.push({ patch: short(plain(patch)), action, bar, out });
}
for (const w of wrong) put(gardens[0], w, 0);
for (const [op, make] of Object.entries(samples))
  for (let i = 0; i < 9; i++) {
    let from = pick(gardens);
    if (/^disc\.(?!load)/.test(op)) from = perform(from, readAction({ op: "disc.load", side: "a", name: pick(["Neon", "Lamina", "Sotano"]) }), 0).patch;
    put(from, { op, ...make() }, int(0, 40));
  }

// A set of forty bars, two DJs and a person. Only the clock is ours.
const book0 = initial(presets[1].patch);
let book = book0, playing = false, position = 0, song = false;
const kept = [];
const deck = new Deck({
  book: () => book, adopt: (b) => void (book = b), playing: () => playing, song: () => song, position: () => position,
  start: () => void (playing = true), audio: () => "running", level: () => -20, palettes: () => ["nord", "ume"], palette: (n) => void kept.push(n),
  seed: async (n) => { if (n !== "marea") throw Error("No garden called " + n); return examples[1]; },
  crate: () => ["Mi voz"], disc: async (n) => { if (n !== "Mi voz") throw Error("No disc called " + n); return mine; },
  save: async (b) => void kept.push(b.title), back: async (b) => void kept.push(b.title), changed: () => {},
});
const show = [];
async function call(name, args) {
  let out;
  try { out = await deck.call(name, args); } catch (e) { out = { error: e.message }; }
  show.push({ call: name, args, out: JSON.parse(JSON.stringify(out)) });
}
async function play(from, to) {
  for (let step = from * 16; step < to * 16; step += 4) { position = step; deck.beat(step); }
  show.push({ play: [from, to], patch: mute(plain(book.patch)), state: JSON.parse(JSON.stringify(deck.state("AME"))) });
}
function person(edit) {
  book = { ...book, patch: { ...book.patch, ...edit } };
  show.push({ person: edit });
}
const order = (op, more = {}) => ({ op, ...samples[op](), ...more });
await call("plan", { dj: "AME", actions: [order("tempo.set")] });
await call("take_decks", {});
await call("take_decks", { dj: "AME" });
await call("plan", { dj: "AME", actions: [order("title.set")] });
await call("start_music", { dj: "AME" });
await play(0, 2);
await call("plan", { dj: "AME", actions: [order("chords.set"), order("filter.set", { bars: 6 }), order("motif.keep")] });
await call("plan", { dj: "AME", atBar: 5, actions: [order("mix.pan")] });
await call("plan", { dj: "AME", atBar: 1, actions: [order("mix.pan")] });
await call("take_decks", { dj: "YORU" });
await play(2, 7);
person({ cutoff: 777 });
await play(7, 9);
await call("plan", { dj: "AME", expectedRevision: 0, actions: [order("mix.pan")] });
await call("plan", { dj: "AME", atBar: 11, id: "uno", actions: [order("mix.set", { track: "bass", level: 3, bars: 4 }), order("palette.set")] });
await call("plan", { dj: "AME", atBar: 12, actions: [order("motif.recall", { name: "nadie" })] });
await call("plan", { dj: "AME", atBar: 13, actions: [order("motif.recall", { name: "ab c" }), order("motif.recall", { name: "a b c", parts: ["harmony", "bass"] })] });
await call("plan", { dj: "AME", atBar: 14, actions: [order("motif.recall", { name: "a b c", parts: ["harmony", "bass"] })] });
await play(9, 18);
await call("plan", { dj: "AME", actions: [order("palette.set", { name: "rojo" })] });
await call("plan", { dj: "AME", atBar: 20, actions: [{ op: "seed.load", name: "nada" }] });
await call("plan", { dj: "AME", atBar: 20, actions: [{ op: "seed.load", name: "marea" }, order("pattern.vary", { track: "drums" })] });
await call("harvest", { dj: "AME", title: "Lluvia" });
await call("hand_over", { dj: "AME", to: "KIRI" });
await call("hand_over", { dj: "AME" });
await play(18, 24);
await call("plan", { dj: "YORU", actions: [{ op: "disc.load", side: "b", name: "Nada" }] });
await call("plan", { dj: "YORU", actions: [{ op: "disc.slice", side: "b" }] });
await call("plan", { dj: "YORU", atBar: 27, actions: [{ op: "disc.load", side: "a", name: "neon" }, { op: "disc.load", side: "b", name: "Mi voz", play: "no" }, { op: "disc.edit", side: "b", from: 0.5, to: 1.7, do: ["reverse"] }, { op: "disc.cross", to: 60, bars: 3 }, { op: "disc.set", side: "a", tone: -40, bars: 8 }, { op: "disc.slice", side: "b" }] });
await play(24, 29);
await call("cancel_plan", { dj: "YORU" });
await call("plan", { dj: "YORU", atBar: 30, actions: [order("track.notes", { track: "bass", steps: 32 })] });
await call("cancel_plan", { dj: "YORU" });
await play(29, 32);
writeFileSync(at("tests/parity.json"), JSON.stringify({ cases, show, mine, start: plain(book0.patch), title: book0.title, seed: encode(examples[1]), kept, tools, instructions, orders: Object.keys(orders) }));
await server.close();
console.log(cases.length, "orders,", show.length, "moments");
