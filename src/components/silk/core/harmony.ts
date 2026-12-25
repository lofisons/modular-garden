// Chords as a hand asks for them, without a DOM: Orchidea's eight types and how
// they combine, how each note is written, and Chordination's ways to finger
// them on any strings. Pitches are MIDI: 60 is the middle C.

export const KINDS = ["dim", "min", "maj", "sus", "6", "7", "M7", "9"] as const;
export type Kind = (typeof KINDS)[number];
export type Chord = { root: number; /** How it is written: "Cm7". */ name: string; /** From the root up, in semitones. */ shape: number[]; notes: number[] };
export type Tonality = { root: number; minor: boolean };

const NAMES = "C C♯ D E♭ E F F♯ G A♭ A B♭ B".split(" "), LETTERS = "CDEFGAB", NATURAL = [0, 2, 4, 5, 7, 9, 11];
export const pc = (n: number) => ((n % 12) + 12) % 12;
export const pitchName = (n: number) => NAMES[pc(n)];
export const octaveOf = (n: number) => Math.floor(n / 12) - 1;

const isBase = (k: Kind) => KINDS.indexOf(k) < 4;
const BASE: Record<string, [number[], string]> = {
  dim: [[0, 3, 6], "dim"], min: [[0, 3, 7], "m"], maj: [[0, 4, 7], ""], sus: [[0, 5, 7], "sus4"],
  // two held together
  "dim+sus": [[0, 7], "5"], "maj+sus": [[0, 4, 8], "+"], "min+sus": [[0, 3, 5, 7], "m(add4)"], "dim+min": [[0, 3, 7, 8], "m(♭6)"], "dim+maj": [[0, 4, 6], "(♭5)"], "min+maj": [[0, 4, 7, 15], "(add♯9)"],
};
const MORE: Record<string, number> = { "6": 9, "7": 10, M7: 11, "9": 14 };

/** What a triad's name becomes with what is added to it. */
function written(base: string, more: string[]): string {
  const has = (k: string) => more.includes(k), nine = has("9"), rest = (s: string) => s + (has("6") && !s.endsWith("6") ? "(add6)" : "");
  if (!more.length) return base;
  if (base === "dim") { if (has("7") && !has("M7")) return rest(nine ? "m9♭5" : "m7♭5"); if (has("6") && more.length === 1) return "dim7"; }
  if (base === "(add♯9)" && has("7") && more.length === 1) return "7♯9";
  const [front, back] = base === "sus4" ? ["", "sus4"] : base === "(♭5)" ? ["", "♭5"] : base === "(add♯9)" ? ["", "(♯9)"] : base === "m(add4)" ? ["m", "(add4)"] : base === "m(♭6)" ? ["m", "(♭6)"] : base === "+" ? ["", "♯5"] : [base, ""];
  if (has("7") && has("M7")) return rest(front + "7(add M7)" + back);
  if (has("M7")) return rest(front + (nine ? "M9" : "M7") + back);
  if (has("7")) return rest(front + (nine ? "9" : "7") + back);
  if (has("6")) return front + (nine ? "6/9" : "6") + back;
  return front + "add9" + back;
}

export type Voice = { /** What a key alone plays: the chord of the scale on it. */ tonality?: Tonality | null; /** How many of its notes go up (or, under 0, down) an octave. */ inversion?: number };
const DEGREE: Kind[] = ["maj", "dim", "min", "dim", "min", "maj", "dim", "maj", "dim", "min", "dim", "dim"];
export const inverted = (notes: readonly number[], by: number) => {
  const a = [...notes];
  for (let i = 0; i < Math.abs(by); i++) { by > 0 ? a.push(a.shift()! + 12) : a.unshift(a.pop()! - 12); a.sort((x, y) => x - y); }
  return a;
};
/** The type the scale gives the chord on a note. */
export const degree = (root: number, t: Tonality): Kind => DEGREE[pc(root - t.root - (t.minor ? 3 : 0))];
/** The inversion that moves the hand least from the chord before. */
export function near(notes: readonly number[], before: readonly number[] | null): number[] {
  if (!before?.length) return [...notes];
  const middle = (a: readonly number[]) => a.reduce((x, y) => x + y, 0) / a.length, m = middle(before);
  return [-3, -2, -1, 0, 1, 2, 3].map((i) => inverted(notes, i)).sort((a, b) => Math.abs(middle(a) - m) - Math.abs(middle(b) - m))[0];
}
/** The chord on `root` with these types held. With none it is the scale's own, or the note alone. */
export function chord(root: number, kinds: readonly Kind[], { tonality, inversion = 0 }: Voice = {}): Chord {
  let base = kinds.filter(isBase);
  const more = KINDS.filter((k) => !isBase(k) && kinds.includes(k));
  if (!base.length && tonality) base = [degree(root, tonality)];
  if (!base.length && more.length) base = ["maj"];
  if (!base.length) return { root, name: pitchName(root), shape: [0], notes: [root] };
  const two = KINDS.filter((k) => base.includes(k)).slice(0, 2).join("+"), [shape, name] = BASE[two];
  const all = [...new Set([...shape, ...more.map((k) => MORE[k])])].sort((a, b) => a - b);
  return { root, name: pitchName(root) + written(name, more), shape: all, notes: inverted(all.map((i) => root + i), inversion) };
}

/** What a press makes of the types that were on. `held` are the ones other fingers hold: together, they combine. */
export function pressed(on: readonly Kind[], kind: Kind, held: readonly Kind[] = []): Kind[] {
  const mate = (k: Kind) => isBase(k) === isBase(kind), with_ = held.filter((k) => mate(k) && k !== kind), rest = on.filter((k) => !mate(k));
  if (!with_.length && on.includes(kind)) return on.filter((k) => k !== kind);
  return KINDS.filter((k) => rest.includes(k) || k === kind || (with_.includes(k) && (!isBase(kind) || k === with_.at(-1))));
}

const STAIRS = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
/** A note as its chord writes it: the third of E is G♯, not A♭. */
export function spell(n: number, c: Pick<Chord, "root" | "shape">): string {
  const i = pc(n - c.root); let step = STAIRS[i];
  if (i === 8 && c.shape.includes(4)) step = 4;
  if (i === 3 && c.shape.includes(15)) step = 1;
  const at = (LETTERS.indexOf(pitchName(c.root)[0]) + step) % 7, off = ((pc(n) - NATURAL[at] + 18) % 12) - 6;
  return LETTERS[at] + (off < 0 ? "♭" : "♯").repeat(Math.abs(off));
}

const ROMAN = ["I", "♭II", "II", "♭III", "III", "IV", "♯IV", "V", "♭VI", "VI", "♭VII", "VII"];
/** Its place in the scale: "vi", "V", "vii°". In a minor one III, VI and VII are the scale's own. */
export function numeral(c: Pick<Chord, "root" | "shape">, t: Tonality): string {
  const i = pc(c.root - t.root), own = t.minor ? ({ 3: "III", 8: "VI", 10: "VII", 4: "♯III", 9: "♯VI", 11: "♯VII" } as Record<number, string>)[i] ?? ROMAN[i] : ROMAN[i];
  const small = c.shape.includes(3), flat = c.shape.includes(6) && !c.shape.includes(7);
  return (small ? own.toLowerCase() : own) + (small && flat ? "°" : !small && c.shape.includes(8) ? "+" : "");
}

// ---- strings

export const GUITAR = [40, 45, 50, 55, 59, 64];
export type Fingering = { /** One a string, the lowest first; null is muted, 0 open. */ frets: (number | null)[]; /** The first fret the hand is on. */ position: number; barre: { fret: number; from: number; to: number } | null };
const REACH = 4, HIGH = 15;
const MOVED: Record<string, [(number | null)[], (number | null)[]]> = { "0,4,7": [[0, 2, 2, 1, 0, 0], [null, 0, 2, 2, 2, 0]], "0,3,7": [[0, 2, 2, 0, 0, 0], [null, 0, 2, 2, 1, 0]], "0,4,7,10": [[0, 2, 0, 1, 0, 0], [null, 0, 2, 0, 2, 0]], "0,3,7,10": [[0, 2, 0, 0, 0, 0], [null, 0, 2, 0, 1, 0]], "0,4,7,11": [[0, null, 1, 1, 0, null], [null, 0, 2, 1, 2, 0]] };
const OPEN: Record<string, number[]> = { "0,4,7": [0, 3, 5, 8, 10], "0,3,7": [0, 5, 10], "0,4,7,10": [0, 3, 5, 7, 8, 10], "0,3,7,10": [0, 5, 10], "0,4,7,11": [0, 1, 3, 5, 8, 10] };
/** The barre everybody reaches for first, where no open shape is better known. */
function familiar(root: number, shape: readonly number[], strings: readonly number[]): Fingering | null {
  const key = shape.join();
  if (!MOVED[key] || strings.slice(1).map((n, i) => n - strings[i]).join() !== "5,5,5,4,5" || OPEN[key].includes(pc(root - strings[0]))) return null;
  const low = pc(root - strings[0]) || 12, next = pc(root - strings[1]) || 12, [fret, form] = low <= next ? [low, MOVED[key][0]] : [next, MOVED[key][1]], under = form.flatMap((o, i) => (o === 0 ? [i] : []));
  return { frets: form.map((o) => (o == null ? null : o + fret)), position: fret, barre: under.length > 1 ? { fret, from: under[0], to: under.at(-1)! } : null };
}
/** Every practical way to finger a chord on these strings, the easiest first. */
export function fingerings({ root, shape }: Pick<Chord, "root" | "shape">, strings: readonly number[] = GUITAR, most = 8): Fingering[] {
  const n = strings.length, tones = [...new Set(shape.map((i) => pc(root + i)))], fifth = pc(root + 7), bass = pc(root);
  let must = tones.length >= 4 || tones.length > n ? tones.filter((t) => t !== fifth) : tones;
  if (must.length > n) must = must.filter((t) => t !== bass);
  must = must.slice(0, n);
  const found = new Map<string, { v: Fingering; cost: number }>(), frets: (number | null)[] = Array(n).fill(null), few = Math.min(n, tones.length < 3 ? 2 : n >= 6 ? 4 : 3);
  const weigh = () => {
    const on = frets.flatMap((f, i) => (f == null ? [] : [{ i, f, note: strings[i] + f }]));
    if (on.length < few || on.length !== on.at(-1)!.i - on[0].i + 1 || n - 1 - on.at(-1)!.i > (tones.length < 3 ? 3 : 1)) return;
    const has = new Set(on.map((p) => pc(p.note)));
    if (must.some((t) => !has.has(t)) || pc(on.reduce((a, b) => (b.note < a.note ? b : a)).note) !== bass) return;
    const down = on.filter((p) => p.f > 0), lo = down.length ? Math.min(...down.map((p) => p.f)) : 0, hi = down.length ? Math.max(...down.map((p) => p.f)) : 0, open = on.length - down.length;
    if (hi - lo >= REACH || (open && lo > 5)) return;
    let fingers = down.length, barre: Fingering["barre"] = null;
    const at = down.filter((p) => p.f === lo);
    if (at.length > 1) { const from = at[0].i, to = at.at(-1)!.i; if (!on.some((p) => p.i > from && p.i < to && !p.f) && (down.length > 4 || (!open && to - from >= 2))) { barre = { fret: lo, from, to }; fingers -= at.length - 1; } }
    if (fingers > 4) return;
    const short = tones.filter((t) => !has.has(t)).length;
    const cost = lo + (hi - lo) * 0.6 + fingers * 0.5 + (barre ? 0.8 : 0) + (n - on.length) * 0.9 + (n - 1 - on.at(-1)!.i) * 2.5 + short * (short === 1 && !has.has(fifth) ? 1.2 : 2.5) - open * 0.3, key = frets.join();
    if (!found.has(key) || found.get(key)!.cost > cost) found.set(key, { cost, v: { frets: [...frets], position: Math.max(1, lo), barre } });
  };
  for (let base = 1; base <= HIGH - REACH + 1; base++) {
    const ways = strings.map((s) => [null, ...(tones.includes(pc(s)) ? [0] : []), ...Array.from({ length: REACH }, (_, k) => base + k).filter((f) => tones.includes(pc(s + f)))]);
    const walk = (s: number) => { if (s === n) return weigh(); for (const f of ways[s]) { frets[s] = f; walk(s + 1); } };
    walk(0);
  }
  const first = familiar(root, shape, strings), out: Fingering[] = first ? [first] : [];
  // a shape that is another with strings muted is not another
  for (const { v } of [...found.values()].sort((a, b) => a.cost - b.cost)) { if (out.length >= most) break; if (!out.some((k) => k.frets.every((f, i) => v.frets[i] == null || v.frets[i] === f))) out.push(v); }
  return out;
}
/** "x32010" */
export const fretted = (f: Fingering) => { const p = f.frets.map((x) => (x == null ? "x" : String(x))); return p.join(p.some((x) => x.length > 1) ? "-" : ""); };
