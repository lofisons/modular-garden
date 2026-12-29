import type { Motion } from "./motion";
import { house, type Timbre } from "./instruments";
import { gainFor, type Garden } from "./roots";
import type { Kit } from "./rhythm";
import type { Decks } from "./decks";
export const waves = ["sine", "triangle", "sawtooth", "square"] as const;
export const notes = [
  "C",
  "C♯",
  "D",
  "D♯",
  "E",
  "F",
  "F♯",
  "G",
  "G♯",
  "A",
  "A♯",
  "B",
];
export const note = (pitch: number) =>
  notes[pitch % 12] + (Math.floor(pitch / 12) - 1);
export const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
export const scales = {
  Menor: [0, 2, 3, 5, 7, 8, 10],
  Mayor: [0, 2, 4, 5, 7, 9, 11],
  Dórica: [0, 2, 3, 5, 7, 9, 10],
  Pentatónica: [0, 3, 5, 7, 10],
};
export const sources = ["VCO A", "VCO B", "SUB", "BEAT"];
export const inputs = ["FILTRO", "ECO", "SALA", "DIRECTO"];
export const defaults = {
  bpm: 78,
  root: 2,
  scale: "Menor" as keyof typeof scales,
  seed: 36,
  levels: [65, 41, 55, 44],
  wave: [1, 0],
  tune: 6,
  cutoff: 1600,
  q: 2.2,
  echo: 46,
  room: 52,
  volume: 72,
  env: { attack: 0.09, decay: 0.38, sustain: 0.45, release: 0.42 },
  routes: [0, 2, 3, 1],
  steps: [0, 4, 7, -1, 2, 6, 4, 1],
  evolve: true,
  drums: [0b00010001, 0b01000100, 0b10101010],
};
export type Growth = {
  density: number;
  mutation: number;
  memory: number;
  drift: number;
  tension: number;
  pace: number;
  human: number;
  locks: boolean[];
};
export type Link = {
  source: "Orbit" | "Kick" | "Wind" | "Clock" | "Pitch";
  target: "Corte" | "Eco" | "Probabilidad" | "Velocidad" | "Afinación";
  amount: number;
  period: number;
};
export type Patch = typeof defaults & {
  garden?: Garden;
  motion?: Motion;
  timbres?: Timbre[];
  growth?: Growth;
  links?: Link[];
  kit?: Kit;
  decks?: Decks;
  // Notes printed from a take. Time is measured in sixteenths.
  print?: { bars: number; events: Printed[] };
};
export type Printed = {
  at: number;
  len: number;
  id: number;
  n: number;
  v: number;
  tune?: number;
  decay?: number;
};
export const growth = (): Growth => ({
  density: 100,
  mutation: 28,
  memory: 70,
  drift: 0,
  tension: 0,
  pace: 2,
  human: 0,
  locks: [false, false, false, false, false],
});
export const presets = [
  {
    name: "Piano de jardín",
    patch: {
      ...defaults,
      timbres: house,
      levels: [61, 52, 49, 39],
      env: { attack: 0.055, decay: 0.54, sustain: 0.62, release: 0.54 },
    },
  },
  { name: "Jardín de lluvia", patch: defaults },
  {
    name: "Neón de madrugada",
    patch: {
      ...defaults,
      root: 5,
      bpm: 94,
      scale: "Dórica",
      seed: 129,
      levels: [46, 27, 61, 62],
      wave: [2, 1],
      cutoff: 740,
      q: 4.1,
      steps: [0, 0, 3, 7, 4, -1, 2, 3],
      routes: [0, 1, 2, 3],
      env: { attack: 0.02, decay: 0.21, sustain: 0.3, release: 0.22 },
    },
  },
  {
    name: "Nubes de papel",
    patch: {
      ...defaults,
      bpm: 62,
      root: 0,
      scale: "Mayor",
      seed: 45,
      steps: [7, -1, 2, 6, 4, 9, -1, 3],
      levels: [58, 53, 35, 0],
      routes: [2, 1, 0, 3],
      echo: 70,
      room: 86,
      env: { attack: 0.42, decay: 0.62, sustain: 0.64, release: 0.89 },
    },
  },
  {
    name: "Tren de regreso",
    patch: {
      ...defaults,
      bpm: 85,
      scale: "Pentatónica",
      root: 7,
      seed: 2,
      wave: [0, 1],
      steps: [0, 3, 2, -1, 4, 6, 3, 1],
      levels: [66, 38, 54, 51],
      routes: [1, 0, 2, 3],
    },
  },
] satisfies { name: string; patch: Patch }[];
// One plug per jack. Switching occupied inputs trades the two leads.
export function route(current: number[], source: number, dest: number) {
  const next = current.slice(),
    other = next.indexOf(dest);
  if (other >= 0) next[other] = current[source];
  next[source] = current[source] === dest ? -1 : dest;
  return next;
}
export function random(seed: number) {
  let x = Math.imul(seed ^ 0x45d9f3b, 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
export function phrase(p: Patch, i: number, harmonicBar?: number) {
  const step = i % 8,
    bar = Math.floor(i / 8),
    scale = scales[p.scale],
    degree = p.steps[step];
  const shift = p.evolve
    ? [0, 3, 5, 4, 0, 5, 2, 4][
        Math.floor((harmonicBar ?? bar) / (p.growth?.pace ?? 2)) % 8
      ]
    : 0;
  const pitch = (d: number) =>
    48 +
    p.root +
    scale[(d + shift) % scale.length] +
    12 * Math.floor((d + shift) / scale.length);
  const variation =
    p.evolve && bar > 0 && random(i + p.seed) < (p.growth?.mutation ?? 28) / 100
      ? 2
      : 0;
  return {
    step,
    lead: degree < 0 ? null : pitch(degree + variation),
    bass: pitch(0) - 12,
    chord: [0, 2, 4, 6].map(pitch),
    drums: p.drums.map((mask) => !!(mask & (1 << step))),
  };
}

/** Focus is independent of the saved synth mixer, including its solos and sends. */
export function focused(p: Patch) {
  return p.decks?.mix === "decks" || p.decks?.mix === "pads";
}
export function audible(p: Patch, id: number) {
  if (focused(p)) return id === 3 && p.decks?.mix === "pads";
  return !!(
    (!p.garden || gainFor(p.garden, id)) &&
    (p.levels[id] ?? 46) &&
    (id === 4 || p.routes[id] >= 0)
  );
}
