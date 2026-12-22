import { house } from "./instruments";
import { defaults, growth, presets, type Patch } from "./music";
import { empty, build, type Chord } from "./roots";
import { initial, type Book } from "./project";
import { kitFrom, euclid, strike } from "./rhythm";
function scene(title: string, patch: Patch, bars = 4) {
  return { title, patch, bars, repeats: 1 };
}
function turn(changes: [number, "Maj" | "Min", string][]): Chord[] {
  const chords: Chord[] = [];
  for (const [root, type, color] of changes)
    chords.push(
      build(root, type, color, chords.at(-1)?.notes ?? [], 92, 0, 0.021),
    );
  return chords;
}
function cafe(): Book {
  const garden = empty();
  garden.ensemble = true;
  garden.arp = "↕";
  garden.tracks[0].mode = "Arp";
  garden.chords = turn([
    [5, "Maj", "maj7"],
    [4, "Min", "7"],
    [2, "Min", "9"],
    [7, "Maj", "7"],
  ]);
  const kit = kitFrom([0x11, 0x44, 0xaa]);
  kit.swing = 16;
  kit.rows[1].steps[15] = { ...strike(0.42), every: 4, repeat: 2 };
  kit.rows[4].steps[9] = strike(0.37);
  const patch: Patch = {
    ...defaults,
    timbres: house,
    bpm: 76,
    root: 0,
    scale: "Mayor",
    levels: [26, 48, 44, 30, 28],
    garden,
    kit,
    cutoff: 1300,
    env: { attack: 0.17, decay: 0.46, sustain: 0.42, release: 0.45 },
    links: [{ source: "Orbit", target: "Corte", amount: 23, period: 64 }],
    growth: { ...growth(), human: 16 },
  };
  const intro = { ...patch, levels: [0, 50, 0, 0, 0] };
  const last = {
    ...patch,
    levels: [18, 44, 27, 0, 0],
    garden: {
      ...garden,
      chords: turn([
        [5, "Maj", "maj7"],
        [0, "Maj", "maj7"],
      ]),
    },
  };
  return {
    ...initial(patch),
    title: "Café al sol",
    scenes: [
      scene("Luz", intro, 2),
      scene("Mesas", patch),
      scene("La última taza", last, 2),
    ],
  };
}
function tide(): Book {
  const garden = empty();
  garden.ensemble = true;
  garden.tracks[4].mode = "Grow";
  garden.tracks[0].size = 15;
  garden.tracks[1].mode = "Follow";
  garden.take = {
    bars: 2,
    events: [
      { at: 0, len: 5.6, chord: build(2, "Min", "9", [], 0, 0, 0.01) },
      {
        at: 6,
        len: 8,
        chord: build(10, "Maj", "maj7", [50, 53, 57, 60], 87, 0, 0.02),
      },
      {
        at: 16,
        len: 13.8,
        chord: build(5, "Maj", "maj7", [50, 53, 57, 60], 87, 0, 0.02),
      },
    ],
  };
  garden.useTake = true;
  const patch: Patch = {
    ...presets[3].patch,
    timbres: ["Cristal", "Bruma", "Madera", "VCO", "Cinta"],
    garden,
    scale: "Menor",
    root: 2,
    levels: [26, 38, 44, 0, 34],
    growth: { ...growth(), human: 28, memory: 88, drift: 28, density: 72 },
    links: [{ source: "Wind", target: "Eco", amount: 30, period: 16 }],
  };
  return { ...initial(patch), title: "Marea baja" };
}
function rain(): Book {
  const kit = kitFrom([0x29, 0x44, 0xff]);
  kit.rows[2].steps = euclid(16, 11, 1);
  kit.rows[5].steps[12] = strike(0.45);
  kit.rows[6].steps[14] = { ...strike(0.64), every: 4, repeat: 3, pitch: -4 };
  kit.rows[4].steps = euclid(16, 3, 3);
  kit.swing = 22;
  const garden = empty();
  garden.tracks[0].size = 7;
  garden.tracks[2].mode = "Loop";
  garden.tracks[2].cells = {
    0: [{ n: 41, v: 0.79, len: 2 }],
    3: [{ n: 48, v: 0.7, len: 1 }],
    5: [{ n: 39, v: 0.83, len: 2 }],
  };
  const patch: Patch = {
    ...presets[2].patch,
    timbres: ["Cinta", "Junco", "Madera", "VCO", "Bruma"],
    garden,
    kit,
    levels: [28, 24, 58, 54, 24],
    routes: [1, 0, 3, 2],
    cutoff: 970,
    room: 32,
    links: [{ source: "Kick", target: "Corte", amount: -58, period: 16 }],
  };
  return { ...initial(patch), title: "Andén 7" };
}
export const examples = [cafe(), tide(), rain()];

// Stable URLs for the instrument page. Existing projects are only replaced on confirmation.
export const seedNames = ["cafe", "marea", "anden"];
export function seedByName(name: string) {
  return examples[seedNames.indexOf(name)];
}
