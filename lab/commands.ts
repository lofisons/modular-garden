/* The musical orders an agent may give. Each one is a pure step from a patch to
   the next. Nothing here knows about the network, React or Web Audio. */
import wardrobe from "../src/looks.json";
import carols from "../src/carols.json";
import { kitClips, kits, loops } from "../src/bank";
import {
  decks,
  factoryDisc,
  toPad,
  toPads,
  work,
  type Disc,
  type Side,
} from "../src/decks";
import { sounds, type Timbre } from "../src/instruments";
import { modesFor } from "../src/harmony";
import {
  growth,
  notes as pitchNames,
  type Growth,
  type Patch,
} from "../src/music";
import { readPatch } from "../src/project";
import { euclid, kitFrom, strike, type Kit } from "../src/rhythm";
import {
  build,
  empty,
  type Chord,
  type Garden,
  type Hit,
  type Kind,
} from "../src/roots";
import { roll } from "../src/score";

export const trackIds = ["lead", "pad", "bass", "drums", "air"] as const;
export const rowIds = [
  "kick",
  "snare",
  "hat",
  "open",
  "rim",
  "clap",
  "tom",
  "shaker",
] as const;
const modeNames = {
  manual: "Manual",
  loop: "Loop",
  follow: "Follow",
  grow: "Grow",
  arp: "Arp",
} as const;
const scaleNames = {
  minor: "Menor",
  major: "Mayor",
  dorian: "Dórica",
  pentatonic: "Pentatónica",
} as const;
const kinds = {
  maj: "Maj",
  min: "Min",
  dim: "Dim",
  aug: "Aug",
  sus2: "Sus2",
  sus4: "Sus4",
  "5": "5",
} as const satisfies Record<string, Kind>;
const colors = ["triad", "6", "7", "maj7", "9", "maj9", "11", "13"] as const;
/** An agent stops here. The last push of a fader belongs to a person. */
export const topLevel = 85;
export const longestGlide = 64;

const has = <T extends object>(o: T, k: PropertyKey): k is keyof T =>
  Object.hasOwn(o, k);
export const keyOf = <T extends Record<string, unknown>>(
  o: T,
  value: unknown,
) => Object.keys(o).find((k) => o[k] === value) ?? String(value);
export const scaleId = (p: Patch) => keyOf(scaleNames, p.scale);
export const modeId = (mode: string) => keyOf(modeNames, mode);

/* ---- Fields. Each one reads a value or says what it wanted. ---- */
type Field<T> = { text: string; read: (v: unknown, at: string) => T };
const no = (at: string, wanted: string): never => {
  throw Error(`${at}: expected ${wanted}`);
};
const num = (min: number, max: number, whole = false): Field<number> => {
  const text = `${min}..${max}${whole ? " whole" : ""}`;
  return {
    text,
    read: (v, at) =>
      typeof v === "number" &&
      v >= min &&
      v <= max &&
      (!whole || Number.isInteger(v))
        ? v
        : no(at, text),
  };
};
const one = <const T extends readonly string[]>(list: T): Field<T[number]> => ({
  text: list.join("|"),
  read: (v, at) =>
    list.includes(v as string) ? (v as T[number]) : no(at, list.join(" | ")),
});
const word = (max: number): Field<string> => ({
  text: `text up to ${max}`,
  read: (v, at) => {
    // It is drawn on air. Control characters and line breaks never get there.
    const s =
      typeof v === "string" ? v.replace(/[\p{C}\s]+/gu, " ").trim() : "";
    return s && s.length <= max ? s : no(at, `text of 1 to ${max} characters`);
  },
});
const list = <T>(f: Field<T>, min: number, max: number): Field<T[]> => ({
  text: `[${f.text}] ×${min}..${max}`,
  read: (v, at) =>
    Array.isArray(v) && v.length >= min && v.length <= max
      ? v.map((x, i) => f.read(x, `${at}[${i}]`))
      : no(at, `a list of ${min} to ${max}`),
});
const maybe = <T>(f: Field<T>): Field<T | undefined> => ({
  text: f.text + "?",
  read: (v, at) => (v == null ? undefined : f.read(v, at)),
});
type Shape = Record<string, Field<unknown>>;
type Values<S extends Shape> = {
  [K in keyof S]: S[K] extends Field<infer T> ? T : never;
};
const words = (shape: Shape) =>
  Object.entries(shape)
    .map(([k, f]) => `${k}: ${f.text}`)
    .join(", ");
const obj = <S extends Shape>(shape: S): Field<Values<S>> => ({
  text: `{${words(shape)}}`,
  read: (v, at) => {
    if (!v || typeof v !== "object" || Array.isArray(v))
      return no(at, "an object");
    const extra = Object.keys(v).find((k) => !has(shape, k));
    if (extra) no(`${at}.${extra}`, `one of ${Object.keys(shape).join(", ")}`);
    return Object.fromEntries(
      Object.entries(shape).map(([k, f]) => [
        k,
        f.read((v as Record<string, unknown>)[k], `${at}.${k}`),
      ]),
    ) as Values<S>;
  },
});
const letters = "C D E F G A B".split(" ");
const semis = [0, 2, 4, 5, 7, 9, 11];
function pitchClass(s: string) {
  const m = /^([A-G])([#♯b♭]?)$/.exec(s);
  if (!m) return undefined;
  const shift = m[2] === "" ? 0 : "#♯".includes(m[2]) ? 1 : -1;
  return semis[letters.indexOf(m[1])] + shift;
}
const root: Field<number> = {
  text: "note name (C, F#, Bb)",
  read: (v, at) => {
    const n = typeof v === "string" ? pitchClass(v) : undefined;
    return n === undefined ? no(at, "a note name such as F#") : (n + 12) % 12;
  },
};
const pitch: Field<number> = {
  text: "MIDI 24..96 or name (D2, Bb3; C4 = 60)",
  read: (v, at) => {
    let n = typeof v === "number" ? v : NaN;
    if (typeof v === "string") {
      const m = /^(.+?)(-?\d)$/.exec(v);
      const pc = m && pitchClass(m[1]);
      if (m && typeof pc === "number") n = pc + 12 * (+m[2] + 1);
    }
    return Number.isInteger(n) && n >= 24 && n <= 96
      ? n
      : no(at, "a pitch from C1 to C7");
  },
};
const track = one(trackIds);
const bars = maybe(num(0, longestGlide, true));
const percent = num(0, 100);

/** "F#m7" as chords.set wants it. */
function chordNamed(name: string) {
  const [, root, minor, color] = /^([A-G][#b]?)(m(?!aj))?(.*)$/.exec(name)!;
  return { root, kind: minor ? "min" : "maj", color: color || "triad" };
}

/* ---- Orders ---- */
export type Glide = { key: string; to: number; bars: number };
type Step = {
  patch?: Patch;
  glides?: Glide[];
  /** What only the deck can do. */
  palette?: string;
  title?: string;
  keep?: string;
  recall?: { name: string; parts: Part[] };
  seed?: string;
  /** A disc of the person's crate, by its name, for this side. */
  disc?: { side: number; name: string };
  say: string;
};
type Part = "melody" | "harmony" | "drums" | "bass";
type Order<S extends Shape = Shape> = {
  about: string;
  shape: S;
  /** The tracks it changes. A person who fixes one of them stops the order. */
  touches: (a: Values<S>) => number[];
  /** bar is where it lands, counted from 0. A new cycle starts there. */
  run: (p: Patch, a: Values<S>, bar: number) => Step;
};
const order = <S extends Shape>(o: Order<S>) => o as unknown as Order;
const id = (t: string) => trackIds.indexOf(t as (typeof trackIds)[number]);
const spanish = ["lead", "pad", "bajo", "batería", "aire"];
const kitOf = (p: Patch): Kit => p.kit ?? kitFrom(p.drums);
const gardenOf = (p: Patch): Garden => p.garden ?? empty();
function withTrack(
  p: Patch,
  i: number,
  fields: Partial<Garden["tracks"][number]>,
): Patch {
  const g = gardenOf(p);
  return {
    ...p,
    garden: {
      ...g,
      tracks: g.tracks.map((t, j) => (j === i ? { ...t, ...fields } : t)),
    },
  };
}
const sides = ["a", "b"] as const;
const side = one(sides);
const sideOf = (a: { side: string }) => sides.indexOf(a.side as "a" | "b");
const plate = (i: number) => "plato " + "AB"[i];
export function withSide(p: Patch, i: number, fields: Partial<Side>): Patch {
  const d = p.decks ?? decks();
  return {
    ...p,
    decks: {
      ...d,
      sides: d.sides.map((s, j) => (j === i ? { ...s, ...fields } : s)),
    },
  };
}
const discOn = (p: Patch, i: number, at: string): Disc =>
  p.decks?.sides[i].clip ?? no(at, "a disc on that side, use disc.load first");
/** Longer than this, the work would be heard. */
const longestWork = 30;
const jobs = { loud: "más fuerte", reverse: "al revés", soft: "bordes suaves" };
/** Drums only sound from the kit outside Manual and Loop. */
function withKit(p: Patch, kit: Kit): Patch {
  const mode = gardenOf(p).tracks[3].mode;
  const next = { ...p, kit, print: undefined };
  return mode === "Manual" || mode === "Loop"
    ? withTrack(next, 3, { mode: "Follow", cells: {} })
    : next;
}
/** The progression repeats over the absolute count of bars. Place its first
    chord on `bar`, whatever its length. A negative bar undoes it. */
export const turn = <T>(list: T[], bar: number) =>
  list.map(
    (_, i) => list[(((i - bar) % list.length) + list.length) % list.length],
  );
const over = (n = 0) => (n ? ` en ${n} ${n === 1 ? "compás" : "compases"}` : "");
const symbols: Record<string, number> = { x: 0.78, X: 1, o: 0.42 };
const beat: Field<string> = {
  text: "string of 4..32 steps, X loud, x normal, o soft, . rest",
  read: (v, at) =>
    typeof v === "string" && /^[xXo.]{4,32}$/.test(v)
      ? v
      : no(at, 'a string of 4 to 32 steps such as "X..x..o."'),
};

export const orders: Record<string, Order> = {
  "tempo.set": order({
    about: "Change the tempo, at once or gliding.",
    shape: { bpm: num(48, 180), bars },
    touches: () => [],
    run: (p, a) => ({
      patch: p,
      glides: [{ key: "bpm", to: a.bpm, bars: a.bars ?? 0 }],
      say: `tempo a ${a.bpm} BPM${over(a.bars)}`,
    }),
  }),
  "key.set": order({
    about:
      "Set root and scale for generated notes. A chord progression keeps its own chords.",
    shape: {
      root,
      scale: one(Object.keys(scaleNames) as (keyof typeof scaleNames)[]),
    },
    touches: () => [0, 1],
    run: (p, a) => ({
      patch: { ...p, root: a.root, scale: scaleNames[a.scale] },
      say: `tonalidad ${pitchNames[a.root]} ${scaleNames[a.scale].toLowerCase()}`,
    }),
  }),
  "chords.set": order({
    about:
      "Replace the progression. One chord per bar. Voices move as little as possible.",
    shape: {
      chords: list(
        obj({
          root,
          kind: one(Object.keys(kinds) as (keyof typeof kinds)[]),
          color: maybe(one(colors)),
        }),
        1,
        16,
      ),
    },
    touches: () => [1],
    run: (p, a, bar) => {
      const chords: Chord[] = [];
      for (const { root, kind, color = "triad" } of a.chords)
        chords.push(
          build(
            root,
            kinds[kind],
            color === "triad" ? "Triada" : color === "maj9" ? "9" : color,
            chords.at(-1)?.notes ?? gardenOf(p).chords.at(-1)?.notes ?? [],
            92,
            0,
            0.021,
            color === "maj9",
          ),
        );
      return {
        patch: {
          ...p,
          print: undefined,
          garden: {
            ...gardenOf(p),
            chords: turn(chords, bar),
            useTake: false,
          },
        },
        say: "acordes " + chords.map((c) => c.name).join(" · "),
      };
    },
  }),
  "melody.set": order({
    about:
      "Write the eight-step lead motif as scale degrees. 0 is the root, 7 the octave, -1 a rest.",
    shape: { steps: list(num(-1, 9, true), 8, 8) },
    touches: () => [0],
    run: (p, a) => ({
      patch: { ...p, steps: a.steps, print: undefined },
      say: "motivo nuevo en el lead",
    }),
  }),
  "pattern.vary": order({
    about:
      "Vary what is already there and keep its identity. amount 0.1 is a detail, 0.5 is another phrase. Kick on one and the backbeat stay. Bass needs notes from track.notes.",
    shape: { track: one(["lead", "bass", "drums"]), amount: num(0.02, 1) },
    touches: (a) => [id(a.track)],
    run: (p, a) => vary(p, id(a.track), a.amount),
  }),
  "drums.set": order({
    about:
      "Write one row of the drums. Its length sets the size of the kit, so keep every row equal.",
    shape: { row: one(rowIds), steps: beat, swing: maybe(num(0, 50)) },
    touches: () => [3],
    run: (p, a) => {
      const kit = kitOf(p);
      const steps = Object.fromEntries(
        [...a.steps].flatMap((c, i) =>
          symbols[c] ? [[i, strike(symbols[c])]] : [],
        ),
      );
      return {
        patch: withKit(p, {
          size: a.steps.length,
          swing: a.swing ?? kit.swing,
          rows: kit.rows.map((r, i) =>
            i === rowIds.indexOf(a.row) ? { ...r, steps, mute: false } : r,
          ),
        }),
        say: `${a.row} ${a.steps}`,
      };
    },
  }),
  "drums.euclid": order({
    about: "Spread a number of hits evenly over a row.",
    shape: {
      row: one(rowIds),
      hits: num(0, 16, true),
      turn: maybe(num(0, 15, true)),
    },
    touches: () => [3],
    run: (p, a) => {
      const kit = kitOf(p);
      return {
        patch: withKit(p, {
          ...kit,
          rows: kit.rows.map((r, i) =>
            i === rowIds.indexOf(a.row)
              ? {
                  ...r,
                  mute: false,
                  steps: euclid(
                    kit.size,
                    Math.min(a.hits, kit.size),
                    a.turn ?? 0,
                  ),
                }
              : r,
          ),
        }),
        say: `${a.row} ${a.hits} golpes de ${kit.size}`,
      };
    },
  }),
  "drums.row": order({
    about: "Silence or bring back one row of the drums, or set its volume.",
    shape: {
      row: one(rowIds),
      on: maybe(one(["yes", "no"])),
      volume: maybe(percent),
    },
    touches: () => [3],
    run: (p, a) => {
      if (!a.on && a.volume === undefined) no("drums.row", "on or volume");
      const kit = kitOf(p);
      return {
        patch: withKit(p, {
          ...kit,
          rows: kit.rows.map((r, i) =>
            i === rowIds.indexOf(a.row)
              ? {
                  ...r,
                  mute: a.on ? a.on === "no" : r.mute,
                  volume: a.volume ?? r.volume,
                }
              : r,
          ),
        }),
        say: `${a.row} ${a.on === "no" ? "calla" : a.on ? "vuelve" : a.volume + "%"}`,
      };
    },
  }),
  "track.notes": order({
    about:
      "Write a loop for a pitched track. at and len count sixteenths. It repeats as written and does not follow new chords.",
    shape: {
      track: one(["lead", "pad", "bass", "air"]),
      steps: num(4, 64, true),
      notes: list(
        obj({
          at: num(0, 63, true),
          pitch,
          len: num(0.25, 64),
          vel: maybe(num(0.05, 1)),
        }),
        1,
        64,
      ),
    },
    touches: (a) => [id(a.track)],
    run: (p, a, bar) => {
      const cells: Record<number, Hit[]> = {};
      for (const n of a.notes) {
        if (n.at >= a.steps) no("notes.at", `less than steps (${a.steps})`);
        const cell = (cells[n.at] ??= []);
        if (cell.length >= 8) no("notes", "at most 8 notes on one step");
        cell.push({
          n: n.pitch,
          v: n.vel ?? 0.8,
          len: Math.min(n.len, a.steps),
        });
      }
      const i = id(a.track);
      return {
        patch: withTrack({ ...p, print: undefined }, i, {
          mode: "Loop",
          size: a.steps,
          division: 1,
          offset: (a.steps - ((bar * 16) % a.steps)) % a.steps,
          direction: "→",
          cells,
        }),
        say: `${spanish[i]} con ${a.notes.length} notas escritas`,
      };
    },
  }),
  "carol.set": order({
    about: `Four bars of a carol from the songbook: its title, key and chords, and its melody written on the lead. Part 0 is the entrance with the upbeat. Then one part every four bars, up to the last: ${carols.map((c) => `${c.name} ${c.parts.length - 1}`).join(", ")}.`,
    shape: {
      name: one(carols.map((c) => c.name)),
      part: num(0, Math.max(...carols.map((c) => c.parts.length)) - 1, true),
    },
    touches: () => [0, 1],
    run: (p, a, bar) => {
      const c = carols.find((c) => c.name === a.name)!,
        last = c.parts.length - 1,
        phrase = c.parts[a.part] ?? no("part", `0..${last} in ${c.name}`);
      const patch = [
        { op: "key.set", root: c.root, scale: c.scale },
        { op: "chords.set", chords: phrase.chords.map(chordNamed) },
        {
          op: "track.notes",
          track: "lead",
          steps: 64,
          notes: phrase.lead.map(([at, pitch, len]) => ({
            at,
            pitch,
            len,
            vel: at % 16 === 0 ? 0.86 : at % 8 === 0 ? 0.76 : 0.68,
          })),
        },
      ].reduce(
        (now, order) => perform(now, readAction(order, "carol"), bar).patch!,
        p,
      );
      return {
        patch,
        title: c.title,
        say: a.part
          ? `«${c.title}» ${a.part} de ${last}`
          : `«${c.title}» se acerca`,
      };
    },
  }),
  "track.mode": order({
    about:
      "follow plays the chords, grow varies them, arp (lead only) runs through them, loop repeats written notes, manual stays silent.",
    shape: { track, mode: one(["manual", "loop", "follow", "grow", "arp"]) },
    touches: (a) => [id(a.track)],
    run: (p, a) => {
      const i = id(a.track),
        mode = modeNames[a.mode];
      if (!modesFor(i).includes(mode)) no("mode", "arp only on lead");
      const t = gardenOf(p).tracks[i];
      return {
        patch: withTrack({ ...p, print: undefined }, i, {
          mode,
          // Written notes would keep covering what the mode generates.
          ...(mode !== "Loop" && { cells: {} }),
          ...(mode !== "Loop" &&
            t.mode === "Loop" && { division: 2, size: 8, offset: 0 }),
        }),
        say: `${spanish[i]} en ${mode}`,
      };
    },
  }),
  "track.sound": order({
    about:
      "Junco electric piano, Cristal bell, Bruma pad, Cinta tape, Madera plucked, VCO raw oscillator. The warm ones: Fieltro felt piano, Cajita music box, Lana soft strings, Fuelle harmonium. Recorded ones. Basses: Hondo, Riel, Turbina, Espina, Rizoma. Keys: Casete, Herrumbre, Gamuza, Brasa, Vibra. Plucks and bells: Acero, Panal, Alambre, Astro. Pads: Ocaso, Velo, Alba, Resina, Capilla, Fosa, Neblina, Escarcha. Synths and strings: Latido, Farol, Muro, Filamento, Carrete, Trole, Linterna.",
    shape: { track: one(["lead", "pad", "bass", "air"]), sound: one(sounds) },
    touches: (a) => [id(a.track)],
    run: (p, a) => {
      const i = id(a.track);
      return {
        patch: {
          ...p,
          timbres: Array.from({ length: 5 }, (_, j) =>
            j === i ? a.sound : (p.timbres?.[j] ?? "VCO"),
          ),
        },
        say: `${spanish[i]} suena a ${a.sound}`,
      };
    },
  }),
  "sound.dress": order({
    about:
      "Dress the whole sound in one of the warm looks: voices, contour, filter, space, levels of what is already heard, and sleigh bells on the shaker. The notes stay. chimenea felt piano and strings, cajita music box, chocolate electric piano and harmonium for a slow beat, posada harmonium sings, nevada far and still, cobija the softest.",
    shape: { name: one(wardrobe.looks.map((l) => l.name)), bars },
    touches: () => [0, 1, 2, 3, 4],
    run: (p, a) => {
      const l = wardrobe.looks.find((l) => l.name === a.name)!,
        kit = structuredClone(p.kit ?? kitFrom(p.drums)),
        levels = Array.from({ length: 5 }, (_, j) => p.levels[j] ?? 46),
        glide = (key: string, to: number) => ({ key, to, bars: a.bars ?? 0 });
      // A sample of somebody's stays. A voice that is silent stays silent.
      kit.rows[7].clip ??= wardrobe.bell;
      return {
        patch: {
          ...p,
          kit,
          levels,
          timbres: l.timbres as Timbre[],
          env: l.env,
          q: l.q,
        },
        glides: [
          glide("cutoff", l.cutoff),
          glide("echo", l.echo),
          glide("room", l.room),
          ...levels.flatMap((now, i) =>
            i === 3 || !now ? [] : [glide("levels." + i, l.levels[i])],
          ),
        ],
        say: `sonido ${l.title}${over(a.bars)}`,
      };
    },
  }),
  "mix.set": order({
    about: `Level of a track, 0..${topLevel}, at once or gliding. 0 retires it.`,
    shape: { track, level: num(0, topLevel), bars },
    touches: (a) => [id(a.track)],
    run: (p, a) => {
      const i = id(a.track),
        t = gardenOf(p).tracks[i],
        before = p.levels[i] ?? 46;
      const levels = Array.from({ length: 5 }, (_, j) =>
        // A muted track enters from silence, not from its old level.
        j === i && t.mute ? 0 : (p.levels[j] ?? 46),
      );
      const now = t.mute ? 0 : before;
      return {
        patch: {
          ...(t.mute ? withTrack(p, i, { mute: false }) : p),
          levels,
        },
        glides: [{ key: "levels." + i, to: a.level, bars: a.bars ?? 0 }],
        say: `${spanish[i]} ${!a.level ? "se retira" : !now ? "entra" : a.level < now ? "baja" : "sube"}${over(a.bars)}`,
      };
    },
  }),
  "mix.pan": order({
    about: "Place a track, -100 left to 100 right.",
    shape: { track, pan: num(-100, 100) },
    touches: (a) => [id(a.track)],
    run: (p, a) => ({
      patch: withTrack(p, id(a.track), { pan: a.pan }),
      say: `${spanish[id(a.track)]} ${a.pan < 0 ? "a la izquierda" : a.pan ? "a la derecha" : "al centro"}`,
    }),
  }),
  "filter.set": order({
    about: "Open or close the filter in Hz, at once or gliding.",
    shape: { cutoff: num(150, 10000), q: maybe(num(0.1, 8)), bars },
    touches: () => [],
    run: (p, a) => ({
      patch: a.q ? { ...p, q: a.q } : p,
      glides: [{ key: "cutoff", to: a.cutoff, bars: a.bars ?? 0 }],
      say: `filtro ${a.cutoff < p.cutoff ? "cierra" : "abre"} a ${Math.round(a.cutoff)} Hz${over(a.bars)}`,
    }),
  }),
  "space.set": order({
    about: "Amount of echo and room, at once or gliding.",
    shape: { echo: maybe(num(0, 85)), room: maybe(num(0, 95)), bars },
    touches: () => [],
    run: (p, a) => {
      const glides = (["echo", "room"] as const).flatMap((key) =>
        a[key] === undefined ? [] : [{ key, to: a[key], bars: a.bars ?? 0 }],
      );
      if (!glides.length) no("space.set", "echo, room or both");
      return {
        patch: p,
        glides,
        say:
          glides
            .map((g) => `${g.key === "echo" ? "eco" : "sala"} ${g.to}`)
            .join(" · ") + over(a.bars),
      };
    },
  }),
  "envelope.set": order({
    about: "Shape of the notes, each value 0..1.",
    shape: {
      attack: num(0, 1),
      decay: num(0, 1),
      sustain: num(0, 1),
      release: num(0, 1),
    },
    touches: () => [0, 1, 2],
    run: (p, a) => ({ patch: { ...p, env: a }, say: "contorno nuevo" }),
  }),
  "growth.set": order({
    about:
      "How tracks in grow evolve. density: how many notes. mutation: chance of a change. memory: return to the motif at the end of a phrase. drift: slow filter. tension: high last notes. human: loose timing. pace: bars per harmonic step.",
    shape: {
      density: maybe(percent),
      mutation: maybe(percent),
      memory: maybe(percent),
      drift: maybe(percent),
      tension: maybe(percent),
      human: maybe(percent),
      pace: maybe(num(1, 16, true)),
    },
    touches: () => [],
    run: (p, a) => {
      const set = Object.entries(a).filter(([, v]) => v !== undefined);
      if (!set.length) no("growth.set", "at least one value");
      const es: Record<string, string> = {
        density: "densidad",
        mutation: "cambio",
        memory: "memoria",
        drift: "deriva",
        tension: "tensión",
        human: "pulso",
        pace: "ciclo",
      };
      return {
        patch: {
          ...p,
          evolve: true,
          growth: {
            ...(p.growth ?? growth()),
            ...(Object.fromEntries(set) as Partial<Growth>),
          },
        },
        say: set.map(([k, v]) => `${es[k]} ${v}`).join(" · "),
      };
    },
  }),
  "kit.set": order({
    about:
      "Dress the eight rows with a recorded kit. The rhythm stays. Synth goes back to the synthesized drums.",
    shape: { name: one(["Synth", ...kits.map((k) => k.name)]) },
    touches: () => [3],
    run: (p, a) => {
      const clips = kitClips(a.name),
        kit = kitOf(p);
      return {
        patch: withKit(p, {
          ...kit,
          rows: kit.rows.map(({ clip: _, ...r }, i) =>
            clips[i] ? { ...r, clip: clips[i] } : r,
          ),
        }),
        say: clips.length ? `batería ${a.name}` : "batería de síntesis",
      };
    },
  }),
  "disc.load": order({
    about: `Put a disc on turntable a or b. It comes in on the beat, in time with the garden. name is a factory loop (${loops.map((l) => `${l.name} ${l.bpm} BPM${l.key ? " " + l.key : ""}`).join(", ")}) or one of the person's audios listed in crate. play no leaves it ready and still.`,
    shape: { side, name: word(80), play: maybe(one(["yes", "no"])) },
    touches: () => [],
    run: (p, a) => {
      const i = sideOf(a),
        low = a.name.toLowerCase(),
        own = loops.find((l) => l.name.toLowerCase() === low);
      return {
        patch: withSide(p, i, {
          clip: own && factoryDisc(own.name),
          on: a.play !== "no",
          sync: true,
          speed: 100,
        }),
        disc: own ? undefined : { side: i, name: a.name },
        say: `${plate(i)} con ${own?.name ?? a.name}`,
      };
    },
  }),
  "disc.play": order({
    about:
      "Start a loaded disc on the beat, or let it brake like a turntable that is switched off.",
    shape: { side, on: one(["yes", "no"]) },
    touches: () => [],
    run: (p, a) => {
      const i = sideOf(a);
      discOn(p, i, "disc.play");
      return {
        patch: withSide(p, i, { on: a.on === "yes" }),
        say: `${plate(i)} ${a.on === "yes" ? "gira" : "frena"}`,
      };
    },
  }),
  "disc.cross": order({
    about:
      "Move the crossfader, at once or gliding: -100 only a, 0 both, 100 only b. This is how one disc gives way to the other.",
    shape: { to: num(-100, 100), bars },
    touches: () => [],
    run: (p, a) => ({
      patch: withSide(p, 0, {}),
      glides: [{ key: "cross", to: a.to, bars: a.bars ?? 0 }],
      say: `crossfader ${a.to === 0 ? "al centro" : a.to < 0 ? "hacia A" : "hacia B"}${over(a.bars)}`,
    }),
  }),
  "disc.set": order({
    about:
      "Level, tone and echo of a turntable, at once or gliding. tone below 0 takes the highs away, above 0 the lows: take the lows from one disc while the other keeps them.",
    shape: {
      side,
      level: maybe(num(0, topLevel)),
      tone: maybe(num(-100, 100)),
      echo: maybe(num(0, 85)),
      bars,
    },
    touches: () => [],
    run: (p, a) => {
      const i = sideOf(a),
        es = { level: "nivel", tone: "filtro", echo: "eco" },
        glides = (["level", "tone", "echo"] as const).flatMap((k) =>
          a[k] === undefined
            ? []
            : [{ key: `disc.${i}.${k}`, to: a[k], bars: a.bars ?? 0, es: es[k] }],
        );
      if (!glides.length) no("disc.set", "level, tone or echo");
      return {
        patch: withSide(p, i, {}),
        glides: glides.map(({ key, to, bars }) => ({ key, to, bars })),
        say: `${plate(i)} ${glides.map((g) => `${g.es} ${g.to}`).join(" · ")}${over(a.bars)}`,
      };
    },
  }),
  "disc.speed": order({
    about:
      "sync yes follows the tempo of the garden and stays on its bars. A speed in percent, 100 as recorded, leaves the disc free and changes its pitch.",
    shape: {
      side,
      sync: maybe(one(["yes", "no"])),
      speed: maybe(num(25, 200)),
    },
    touches: () => [],
    run: (p, a) => {
      const i = sideOf(a);
      if (!a.sync && a.speed === undefined) no("disc.speed", "sync or speed");
      const speed = a.speed ?? p.decks?.sides[i].speed ?? 100,
        sync = a.sync ? a.sync === "yes" : false;
      return {
        patch: withSide(p, i, { sync, speed }),
        say: `${plate(i)} ${sync ? "a tiempo" : `libre al ${speed}%`}`,
      };
    },
  }),
  "disc.edit": order({
    about: `Edit the disc on a side. from and to mark in seconds the part that turns; beats says how many beats that part lasts, and that sets its tempo. do works on the marked part, up to ${longestWork} seconds, and keeps only it: loud raises it to full level, reverse turns it around, soft fades its edges.`,
    shape: {
      side,
      from: maybe(num(0, 90)),
      to: maybe(num(0, 90)),
      beats: maybe(num(1, 512, true)),
      do: maybe(list(one(["loud", "reverse", "soft"]), 1, 3)),
    },
    touches: () => [],
    run: (p, a) => {
      const i = sideOf(a),
        d = discOn(p, i, "disc.edit"),
        end = d.n / d.rate,
        from = a.from ?? d.from,
        to = Math.min(a.to ?? d.to, end);
      if (to < from + 0.05)
        no("disc.edit.to", `more than from, up to ${Math.floor(end * 100) / 100}`);
      const long = to - from;
      if (a.do && long > longestWork)
        no("disc.edit", `a mark of ${longestWork} seconds at most to work on it`);
      const beats =
        a.beats ??
        Math.max(1, Math.min(512, Math.round((d.beats * long) / (d.to - d.from))));
      let clip: Disc = { ...d, from, to, beats };
      if (a.do) clip = work(clip, "trim");
      for (const job of a.do ?? []) clip = work(clip, job);
      const said = (x: number) => Math.round(x * 100) / 100;
      return {
        patch: withSide(p, i, { clip }),
        say: [
          `${plate(i)} de ${said(from)} a ${said(to)} s en ${beats} pulsos`,
          ...(a.do ?? []).map((job) => jobs[job]),
        ].join(" · "),
      };
    },
  }),
  "disc.slice": order({
    about:
      "Sample the disc on a side into the drums: its marked part in eight equal pieces on the eight rows, or whole on one row. The rhythm stays, so write one with drums.set. Mark a bar or two first.",
    shape: { side, row: maybe(one(rowIds)) },
    touches: () => [3],
    run: (p, a) => {
      const i = sideOf(a),
        d = discOn(p, i, "disc.slice"),
        kit = kitOf(p),
        row = a.row ? rowIds.indexOf(a.row) : -1,
        clips = a.row ? [toPad(d)] : toPads(d);
      return {
        patch: withKit(p, {
          ...kit,
          rows: kit.rows.map((r, j) =>
            row < 0 || j === row
              ? { ...r, mute: false, clip: clips[row < 0 ? j : 0] }
              : r,
          ),
        }),
        say: `${plate(i)} ${a.row ? `en ${a.row}` : "en los ocho pads"}`,
      };
    },
  }),
  "seed.load": order({
    about:
      "Start from a whole garden: cafe, marea, anden or the title of a saved one.",
    shape: { name: word(64) },
    touches: () => [0, 1, 2, 3, 4],
    run: (p, a) => ({ patch: p, seed: a.name, say: `semilla ${a.name}` }),
  }),
  "motif.keep": order({
    about: "Remember the melody, chords, drums and bass of now under a name.",
    shape: { name: word(32) },
    touches: () => [],
    run: (p, a) => ({ patch: p, keep: a.name, say: `guarda «${a.name}»` }),
  }),
  "motif.recall": order({
    about: "Bring back a remembered idea. By default melody and harmony.",
    shape: {
      name: word(32),
      parts: maybe(list(one(["melody", "harmony", "drums", "bass"]), 1, 4)),
    },
    touches: (a) =>
      (a.parts ?? ["melody", "harmony"]).map(
        (x) => ({ melody: 0, harmony: 1, bass: 2, drums: 3 })[x],
      ),
    run: (p, a) => ({
      patch: p,
      recall: { name: a.name, parts: a.parts ?? ["melody", "harmony"] },
      say: `vuelve «${a.name}»`,
    }),
  }),
  "palette.set": order({
    about:
      "Colours of the picture on air: plata (neutral black, the first), lofisons, softpaper, monochrome, catppuccin, dracula, tokyonight, osakajade, everforest, gruvbox, atom, onedark, ayu, nord, solarized, rosepine, kanagawa, softcarbon, orchid, frosted, ume, pino, navidad (snow, lights and a poinsettia; dark is Christmas Eve).",
    shape: { name: word(24), mode: maybe(one(["light", "dark"])) },
    touches: () => [],
    run: (p, a) => ({
      patch: p,
      palette: a.name.toLowerCase() + (a.mode ? ":" + a.mode : ""),
      say: `tinta ${a.name}`,
    }),
  }),
  "title.set": order({
    about: "The title on air. Name the piece, not yourself.",
    shape: { title: word(40) },
    touches: () => [],
    run: (p, a) => ({ patch: p, title: a.title, say: `«${a.title}»` }),
  }),
};

export type Action = { op: string; args: Record<string, unknown> };
export function readAction(raw: unknown, at = "action"): Action {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return no(at, "an object with op");
  const { op, ...rest } = raw as Record<string, unknown>;
  if (typeof op !== "string" || !has(orders, op))
    return no(at + ".op", Object.keys(orders).join(" | "));
  return {
    op,
    args: obj(orders[op].shape).read(rest, op) as Record<string, unknown>,
  };
}
export const touches = (a: Action) => orders[a.op].touches(a.args);
/** Apply one order. Whatever comes out has passed the reader of .garden files. */
export function perform(p: Patch, a: Action, bar: number): Step {
  const step = orders[a.op].run(p, a.args, bar);
  if (step.patch && step.patch !== p) check(step.patch);
  return step;
}
export function check(p: Patch) {
  // Samples never change here, and the reader would look for them in a file.
  readPatch({
    ...p,
    kit: p.kit && {
      ...p.kit,
      rows: p.kit.rows.map(({ clip: _, ...row }) => row),
    },
    decks: p.decks && {
      ...p.decks,
      sides: p.decks.sides.map(({ clip: _, ...side }) => side),
    },
  });
}
/** Every order in one text, for the description of the tool. */
export const manual = Object.entries(orders)
  .map(([op, o]) => `- ${op} {${words(o.shape)}} ${o.about}`)
  .join("\n");

function vary(p: Patch, i: number, amount: number): Step {
  const seed = (p.seed + 1) % 2147483648;
  const say = `${spanish[i]} varía ${Math.round(amount * 100)}%`;
  if (i === 0) {
    const steps = p.steps.map((d, k) => {
      if (k === 0 || roll(seed, 0, k, 71) >= amount) return d;
      if (d < 0) return Math.floor(roll(seed, 0, k, 72) * 5);
      if (roll(seed, 0, k, 73) < 0.2) return -1;
      return Math.min(
        9,
        Math.max(0, d + (roll(seed, 0, k, 74) < 0.5 ? -2 : 2)),
      );
    });
    // A small amount can miss every step. An order that ran must be heard.
    if (steps.every((d, k) => d === p.steps[k]))
      steps[3] = steps[3] < 0 ? 2 : (steps[3] + 2) % 10;
    return { patch: { ...p, steps, seed, print: undefined }, say };
  }
  if (i === 2) {
    const t = gardenOf(p).tracks[2];
    const written = Object.entries(t.cells);
    if (!written.length)
      no(
        "pattern.vary",
        "a bass with written notes. It follows the chords now: use chords.set, growth.set or track.notes",
      );
    const cells = Object.fromEntries(
      written.map(([at, hits], k) => [
        at,
        hits.map((h) =>
          k && roll(seed, 2, k, 75) < amount
            ? {
                ...h,
                n: h.n + (h.n < 48 ? 12 : -12),
                v: Math.max(0.3, h.v * 0.86),
              }
            : h,
        ),
      ]),
    );
    return { patch: { ...withTrack(p, 2, { cells }), seed }, say };
  }
  const kit = kitOf(p);
  const rows = kit.rows.map((row, r) => {
    if (row.mute || (!Object.keys(row.steps).length && r !== 4 && r !== 7))
      return row;
    const steps = { ...row.steps };
    for (let s = 0; s < kit.size; s++) {
      const anchor = (r === 0 && s % 8 === 0) || (r === 1 && s % 8 === 4);
      if (anchor || roll(seed, 3, s, 80 + r) >= amount * (r < 2 ? 0.25 : 0.5))
        continue;
      if (steps[s]) delete steps[s];
      else steps[s] = strike(0.36 + 0.24 * roll(seed, 3, s, 90 + r));
    }
    return { ...row, steps };
  });
  return { patch: withKit({ ...p, seed }, { ...kit, rows }), say };
}

export type Motif = Pick<Patch, "steps" | "seed" | "root" | "scale"> & {
  chords: Chord[];
  kit?: Kit;
  drums: number[];
  bass: Garden["tracks"][number];
};
export function keepMotif(p: Patch, start: number): Motif {
  const g = gardenOf(p);
  return {
    steps: p.steps,
    seed: p.seed,
    root: p.root,
    scale: p.scale,
    chords: turn(g.chords, -start),
    kit: p.kit,
    drums: p.drums,
    bass: g.tracks[2],
  };
}
export function recallMotif(
  p: Patch,
  m: Motif,
  parts: Part[],
  bar: number,
): Patch {
  let next: Patch = { ...p, print: undefined };
  if (parts.includes("melody"))
    next = { ...next, steps: m.steps, seed: m.seed };
  if (parts.includes("harmony"))
    next = {
      ...next,
      root: m.root,
      scale: m.scale,
      garden: {
        ...gardenOf(next),
        chords: turn(m.chords, bar),
        useTake: false,
      },
    };
  if (parts.includes("drums"))
    next = withKit({ ...next, drums: m.drums }, m.kit ?? kitFrom(m.drums));
  if (parts.includes("bass")) {
    // The mix stays where the set has it. Only the idea comes back.
    const { pan, mute, solo } = gardenOf(next).tracks[2];
    next = withTrack(next, 2, { ...m.bass, pan, mute, solo });
  }
  return next;
}
