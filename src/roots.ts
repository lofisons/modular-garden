// One clock tick is a sixteenth. Harmony stores realized pitches as well as the root.
export type Chord = {
  name: string;
  root: number;
  notes: number[];
  strum: number;
  bass?: number;
  velocity?: number;
};
export type Hit = { n: number; v: number; len: number };
export type Track = {
  mode: "Manual" | "Loop" | "Follow" | "Grow" | "Arp";
  size: number;
  swing?: number;
  direction?: "→" | "←" | "↔";
  offset?: number;
  division: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  cells: Record<number, Hit[]>;
};
export type Change = { at: number; len: number; chord: Chord };
export type Take = { bars: number; events: Change[] };
export const rest: Chord = { root: 0, notes: [], name: "—", strum: 0 };
export type Garden = {
  take?: Take;
  useTake?: boolean;
  ensemble?: boolean;
  arp?: "↑" | "↓" | "↕";
  chords: Chord[];
  tracks: Track[];
};
export const names = ["Lead", "Pad", "Bajo", "Drums", "Aire"];
export const pitches = [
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
export const qualities = {
  Maj: [0, 4, 7],
  Min: [0, 3, 7],
  Dim: [0, 3, 6],
  Aug: [0, 4, 8],
  Sus2: [0, 2, 7],
  Sus4: [0, 5, 7],
  "5": [0, 7],
};
export type Kind = keyof typeof qualities;
export function empty(): Garden {
  return {
    chords: [],
    tracks: names.map((_, i) => ({
      mode: i === 4 ? "Manual" : i === 3 || i === 0 ? "Grow" : "Follow",
      size: 8,
      division: 2,
      pan: 0,
      mute: false,
      solo: false,
      cells: {},
    })),
  };
}
export function guide(scale: number[], degree: number) {
  const interval = (offset: number) =>
    scale[(degree + offset) % 7] +
    12 * Math.floor((degree + offset) / 7) -
    scale[degree];
  const kind: Kind =
    interval(4) === 6 ? "Dim" : interval(2) === 3 ? "Min" : "Maj";
  return { kind, maj7: interval(6) === 11 };
}
export function build(
  root: number,
  kind: Kind,
  color: string,
  prev: number[],
  movement: number,
  spread: number,
  strum: number,
  maj7 = false,
): Chord {
  const base = 48 + root;
  const seventh = maj7 || color === "maj7" ? 11 : 10;
  const intervals = [...qualities[kind]];
  if (color === "6") intervals.push(9);
  else if (color !== "Triada") {
    intervals.push(seventh);
    if (["9", "11", "13"].includes(color)) intervals.push(14);
    if (["11", "13"].includes(color)) intervals.push(17);
    if (color === "13") intervals.push(21);
  }
  const suffix =
    kind === "Maj"
      ? ""
      : kind === "Min"
        ? "m"
        : kind === "Dim" && color !== "Triada" && color !== "6"
          ? "ø"
          : kind.toLowerCase();
  const name =
    pitches[root] +
    suffix +
    (color === "Triada"
      ? ""
      : maj7 && color !== "6" && color !== "maj7"
        ? "maj" + color
        : color);
  let notes = intervals.map((n) => base + n);
  // Search inversions in a two-octave window, balancing register and common tones.
  if (prev.length && movement) {
    let best = Infinity;
    const sorted = prev.slice().sort((a, b) => a - b);
    for (let k = 0; k < intervals.length; k++)
      for (const shift of [-12, 0, 12]) {
        const candidate = intervals
          .map(
            (_, i) =>
              base +
              intervals[(i + k) % intervals.length] +
              shift +
              (i + k >= intervals.length ? 12 : 0),
          )
          .sort((a, b) => a - b);
        if (
          candidate[0] < 40 ||
          candidate.at(-1)! > 88 ||
          new Set(candidate).size !== candidate.length
        )
          continue;
        const cost = candidate.reduce(
          (sum, n, i) =>
            sum +
            Math.abs(
              n -
                sorted[
                  Math.round((i * (sorted.length - 1)) / (candidate.length - 1))
                ],
            ) *
              movement +
            Math.abs(n - base - intervals[i]) * (100 - movement),
          0,
        );
        if (cost < best) {
          best = cost;
          notes = candidate;
        }
      }
  }
  for (let k = 0; k < spread && k < notes.length - 1; k++) {
    const i = notes.length - 1 - k;
    if (!notes.includes(notes[i] + 12) && notes[i] <= 83) notes[i] += 12;
  }
  notes.sort((a, b) => a - b);
  return { root, name, notes, strum };
}
export function write(t: Track, cell: number, hit: Hit): Track {
  const prior = t.cells[cell] ?? [];
  return {
    ...t,
    mode: t.mode === "Manual" ? "Loop" : t.mode,
    cells: {
      ...t.cells,
      [cell]: [...prior.filter((x) => x.n !== hit.n).slice(-31), hit],
    },
  };
}
export function gainFor(g: Garden, id: number) {
  const tr = g.tracks[id];
  return tr.mute || (!tr.solo && g.tracks.some((t) => t.solo)) ? 0 : 1;
}
export function chordAt(g: Garden, tick: number) {
  if (g.useTake && g.take) {
    const pos = tick % (16 * g.take.bars);
    const event = g.take.events.findLast((e) => e.at <= pos);
    return event && pos < event.at + event.len ? event.chord : rest;
  }
  return g.chords[Math.floor(tick / 16) % g.chords.length];
}

export function capture(g: Garden, chord: Chord): Garden {
  if (g.chords.length >= 16) return g;
  const tracks = g.tracks.map((t, i): Track =>
    i === 0 && !g.ensemble && !g.chords.length && t.mode === "Grow"
      ? { ...t, mode: "Follow" }
      : t,
  );
  return { ...g, useTake: false, tracks, chords: [...g.chords, chord] };
}
