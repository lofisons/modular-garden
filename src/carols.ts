/* The songbook: carols that belong to everybody, by phrases of four bars, and
   the warm looks they wear. */
import { tr } from "./language";
import songbook from "./carols.json";
import wardrobe from "./looks.json";
import { examples } from "./examples";
import type { Timbre } from "./instruments";
import { notes, type Patch, scales as modes } from "./music";
import type { Book, Scene } from "./project";
import { kitFrom, strike, type Row } from "./rhythm";
import { build, empty, type Chord, type Garden } from "./roots";

export type Look = (typeof wardrobe.looks)[number];
export type Carol = (typeof songbook)[number];
export const looks: Look[] = wardrobe.looks;
export const carols: Carol[] = songbook;
const shaker = 7;

/** Another sound for the same notes. A voice that is silent stays silent, and
    a sample of somebody's stays on its row. */
export function wear(p: Patch, look: Look): Patch {
  const kit = structuredClone(p.kit ?? kitFrom(p.drums));
  kit.rows[shaker].clip ??= wardrobe.bell;
  return {
    ...p,
    kit,
    timbres: look.timbres as Timbre[],
    env: look.env,
    q: look.q,
    cutoff: look.cutoff,
    echo: look.echo,
    room: look.room,
    levels: look.levels.map((to, i) => {
      const now = p.levels[i] ?? 46;
      return i === 3 || !now ? now : to;
    }),
  };
}
export const worn = (p: Patch) =>
  looks.find(
    (l) =>
      JSON.stringify(l.timbres) === JSON.stringify(p.timbres) &&
      (Object.keys(l.env) as (keyof typeof l.env)[]).every(
        (k) => l.env[k] === p.env[k],
      ),
  );

const naturals: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};
function pitch(name: string) {
  const bend = name[1] === "#" ? 1 : name[1] === "b" ? -1 : 0;
  return (naturals[name[0]] + bend + notes.length) % notes.length;
}
const scales: Record<string, keyof typeof modes> = {
  minor: "Menor",
  major: "Mayor",
  dorian: "Dórica",
  pentatonic: "Pentatónica",
};
function follow(name: string, before: Chord[]): Chord {
  const [, root, minor, color] = /^([A-G][#b]?)(m(?!aj))?(.*)$/.exec(name)!;
  return build(
    pitch(root),
    minor ? "Min" : "Maj",
    color === "maj9" ? "9" : color || "Triada",
    before.at(-1)?.notes ?? [],
    92,
    0,
    0.021,
    color === "maj9",
  );
}
const force: Record<string, number> = { x: 0.78, X: 1, o: 0.42 };
function beat(text: string): Row["steps"] {
  return Object.fromEntries(
    [...text].flatMap((c, i) => (force[c] ? [[i, strike(force[c])]] : [])),
  );
}
function sing(p: Patch, carol: Carol, part: number): Patch {
  const g: Garden = p.garden ?? empty(),
    phrase = carol.parts[part];
  const chords: Chord[] = [];
  for (const name of phrase.chords)
    chords.push(follow(name, chords.length ? chords : g.chords));
  const cells: Garden["tracks"][number]["cells"] = {};
  for (const [at, n, len] of phrase.lead)
    (cells[at] ??= []).push({
      n,
      v: at % 16 === 0 ? 0.86 : at % 8 === 0 ? 0.76 : 0.68,
      len,
    });
  const lead = {
    ...g.tracks[0],
    mode: "Loop" as const,
    size: 64,
    division: 1,
    offset: 0,
    direction: "→" as const,
    cells,
  };
  return {
    ...p,
    print: undefined,
    root: pitch(carol.root),
    scale: scales[carol.scale],
    garden: {
      ...g,
      chords,
      useTake: false,
      tracks: [lead, ...g.tracks.slice(1)],
    },
  };
}
/** A carol as a song: a scene for every phrase, to edit it, film it or export it. */
export function carolBook(carol: Carol): Book {
  const look = looks[carols.indexOf(carol) % looks.length],
    last = carol.parts.length - 1;
  // A short one is sung twice.
  const sung = last * (last < 6 ? 2 : 1);
  const { second, swing, level, drums } = look.carol;
  let p = wear(sing(examples[0].patch, carol, 0), look);
  const mix = (levels: (number | undefined)[]) =>
    (p = { ...p, levels: p.levels.map((now, i) => levels[i] ?? now) });
  const kit = p.kit!;
  p = {
    ...p,
    bpm: carol.bpm,
    kit: {
      ...kit,
      size: 16,
      swing,
      rows: kit.rows.map((r, i) => {
        const text = drums[[0, 1, 2, shaker].indexOf(i)];
        return text ? { ...r, steps: beat(text), mute: false } : r;
      }),
    },
    garden: {
      ...p.garden!,
      tracks: p.garden!.tracks.map((t, i) =>
        i === 1 || i === 2
          ? { ...t, mode: "Follow", cells: {} }
          : i === 4
            ? { ...t, mode: "Grow", cells: {} }
            : t,
      ),
    },
  };
  mix(look.levels.slice(0, 3));
  const scenes: Scene[] = [
    { title: tr("Entrada"), patch: p, bars: 4, repeats: 1 },
  ];
  for (let i = 0; i < sung; i++) {
    p = sing(p, carol, (i % last) + 1);
    if (i === 1) mix([, , , level]);
    if (i === Math.floor(sung / 2)) {
      p = { ...p, timbres: [second as Timbre, ...p.timbres!.slice(1)] };
      mix([, , , , look.levels[4]]);
    }
    if (i === sung - 1) mix([, , , 0, 0]);
    scenes.push({
      title: tr("Frase ") + ((i % last) + 1),
      patch: p,
      bars: 4,
      repeats: 1,
    });
  }
  return { title: tr(carol.title), patch: scenes[1].patch, scenes, repeat: false };
}
/** Every carol once, and the one of the new year at the end. */
export function round(random = Math.random): Carol[] {
  const list = carols.slice(0, -1);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return [...list, carols.at(-1)!];
}
