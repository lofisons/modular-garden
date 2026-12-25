// Finding a sound among many: every word that is typed has to be in it, in
// any order, with or without its accents.
export type Sound = {
  id: string;
  name: string;
  /** Under its name: its genre, its key. */
  aside?: string;
  /** Which of the channels' colours it wears. */
  hue?: number;
  bars?: number;
  /** What it plays: where, how long and how high, each from 0 to 1. */
  dots?: readonly (readonly [at: number, long: number, high: number])[];
  /** Or its wave, from 0 to 1. */
  peaks?: readonly number[];
  /** Other words it is found by. */
  words?: string;
};
const plain = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[-_]/g, " ");
export function found<T extends Pick<Sound, "name" | "aside" | "words">>(all: readonly T[], query: string): T[] {
  const want = plain(query).split(/\s+/).filter(Boolean);
  return want.length ? all.filter((s) => { const text = plain(`${s.name} ${s.aside ?? ""} ${s.words ?? ""}`); return want.every((w) => text.includes(w)); }) : [...all];
}
/** The drawing of what notes play: the lowest at the foot, the highest at the head. */
export function dotted(notes: readonly { pitch: number; start: number; length: number }[], total: number): [number, number, number][] {
  const p = notes.map((n) => n.pitch), low = Math.min(...p), span = Math.max(1, Math.max(...p) - low);
  return notes.map((n) => [n.start / total, n.length / total, (n.pitch - low) / span]);
}
