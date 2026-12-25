// A song's words with its chords, as anybody types it: a line of chords over
// its words, or [Am] inside them. The text is the song; what is read from it
// goes back into it, and a chord keeps the letter it is sung on.
import { pc, type Chord } from "./harmony.ts";

// ---- a chord's name

const SHAPES: Record<string, number[]> = {
  "": [0, 4, 7], m: [0, 3, 7], "7": [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], "6": [0, 4, 7, 9], m6: [0, 3, 7, 9], "69": [0, 4, 7, 9, 14], "9": [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14],
  "11": [0, 7, 10, 14, 17], m11: [0, 3, 7, 10, 14, 17], "13": [0, 4, 7, 10, 14, 21], sus2: [0, 2, 7], sus4: [0, 5, 7], sus: [0, 5, 7], "7sus4": [0, 5, 7, 10], "7sus": [0, 5, 7, 10], "9sus4": [0, 5, 7, 10, 14], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], "7#5": [0, 4, 8, 10], "7b5": [0, 4, 6, 10], "7b9": [0, 4, 7, 10, 13], "7#9": [0, 4, 7, 10, 15], "5": [0, 7], mmaj7: [0, 3, 7, 11],
};
const SAME: [RegExp, string][] = [[/♯/g, "#"], [/♭/g, "b"], [/[()\s]/g, ""], [/6\/9/, "69"], [/^(min|-)/, "m"], [/M(?=\d|$)|Maj|MA|Δ7?/, "maj"], [/^maj$/, "maj7"], [/°7/, "dim7"], [/[°o](?!\w)/, "dim"], [/ø7?/, "m7b5"], [/^\+$/, "aug"], [/^(\+7|aug7)$/, "7#5"], [/^mM/, "mmaj"]];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as Record<string, number>;
/** What a name says: "F♯m7/C♯". Null when it is no chord. */
export function named(name: string): (Pick<Chord, "root" | "shape" | "name"> & { bass?: number }) | null {
  const m = /^([A-G])([#♯b♭]?)([^/]*(?:6\/9)?[^/]*)(?:\/([A-G])([#♯b♭]?))?$/.exec(name.trim());
  if (!m) return null;
  let kind = m[3];
  if (kind.startsWith("mM")) kind = kind.replace("mM", "mmaj");
  else for (const [a, b] of SAME) kind = kind.replace(a, b);
  const shape = SHAPES[kind], off = (s: string) => (s === "#" || s === "♯" ? 1 : s ? -1 : 0);
  if (!shape) return null;
  return { name: name.trim(), root: pc(LETTER[m[1]] + off(m[2])), shape, ...(m[4] && { bass: pc(LETTER[m[4]] + off(m[5])) }) };
}
const SHARPS = "C C# D D# E F F# G G# A A# B".split(" "), FLATS = "C Db D Eb E F Gb G Ab A Bb B".split(" ");
/** The same chord, so many semitones up. */
export const raised = (name: string, by: number, flats: boolean) => name.replace(/^([A-G])([#♯b♭]?)|\/([A-G])([#♯b♭]?)$/g, (_, a, s, b, z) => { const l = a ?? b, o = a ? s : z; return (a ? "" : "/") + (flats ? FLATS : SHARPS)[pc(LETTER[l] + (o ? (/[#♯]/.test(o) ? 1 : -1) : 0) + by)]; });

// ---- the song

export type ChordAt = { /** The letter of the words it is sung on. */ at: number; name: string };
export type Row = { /** Its first line in the text, and how many it takes. */ line: number; lines: number } & (
  | { kind: "empty" } | { kind: "part"; name: string }
  | { kind: "sung"; words: string; chords: ChordAt[]; /** Its chords are written inside the words. */ inside?: true });

const FILL = /^(\||\|\||-+|–|%|x\d+|\(x\d+\)|N\.?C\.?|\|:|:\|)$/i, PART = /^(intro|verso|estrofa|coro|estribillo|pre-?coro|puente|final|solo|interludio|verse|chorus|bridge|outro|hook)\b/i;
function chordsOf(line: string): ChordAt[] | null {
  const out: ChordAt[] = [];
  for (const m of line.matchAll(/\S+/g)) { if (FILL.test(m[0])) continue; const w = m[0].replace(/^[(|]+|[)|,.]+$/g, ""); if (!named(w)) return null; out.push({ at: m.index + m[0].indexOf(w), name: w }); }
  return out.length ? out : null;
}
function partOf(line: string): string | null {
  const t = line.trim(), m = /^#{1,6}\s+(.+)$/.exec(t) ?? /^\[([^\]]+)\]$/.exec(t);
  if (m && !named(m[1])) return m[1].trim();
  const bare = t.replace(/:$/, "");
  return PART.test(bare) && (t.endsWith(":") || /^[\p{L}-]+(\s+\d+)?$/u.test(bare)) ? bare : null;
}
export function rowsOf(text: string): Row[] {
  const all = text.split(/\r?\n/), out: Row[] = [];
  for (let i = 0; i < all.length; i++) {
    const t = all[i], part = partOf(t);
    if (!t.trim()) { out.push({ kind: "empty", line: i, lines: 1 }); continue; }
    if (part) { out.push({ kind: "part", name: part, line: i, lines: 1 }); continue; }
    const over = chordsOf(t), next = all[i + 1];
    if (over) {
      const under = next?.trim() && !partOf(next) && !chordsOf(next) && !/\[[^\]\s]+\]/.test(next);
      out.push({ kind: "sung", words: under ? next : "", chords: over, line: i, lines: under ? 2 : 1 });
      if (under) i++;
      continue;
    }
    let words = "", from = 0;
    const chords: ChordAt[] = [];
    for (const m of t.matchAll(/\[([^\]\s]+)\]/g)) { if (!named(m[1])) continue; words += t.slice(from, m.index); chords.push({ at: words.length, name: m[1] }); from = m.index + m[0].length; }
    out.push({ kind: "sung", words: words + t.slice(from), chords, line: i, lines: 1, ...(chords.length && { inside: true as const }) });
  }
  return out;
}
/** A row as it is typed. Names that would touch push the next one on. */
export function typedRow(r: Row & { kind: "sung" }): string[] {
  const chords = [...r.chords].sort((a, b) => a.at - b.at);
  if (r.inside) return [chords.reduceRight((w, c) => w.slice(0, c.at) + `[${c.name}]` + w.slice(c.at), r.words)];
  let over = "";
  for (const c of chords) over = over.padEnd(over ? Math.max(c.at, over.length + 1) : c.at) + c.name;
  return [...(chords.length ? [over] : []), ...(r.words || !chords.length ? [r.words] : [])];
}
/** The text with the chords of one row changed. */
export function rechorded(text: string, row: Row, chords: ChordAt[]): string {
  if (row.kind !== "sung") return text;
  const all = text.split(/\r?\n/), sorted = [...chords].sort((a, b) => a.at - b.at);
  all.splice(row.line, row.lines, ...typedRow({ ...row, chords: sorted.filter((c, i) => sorted[i + 1]?.at !== c.at) }));
  return all.join(text.includes("\r\n") ? "\r\n" : "\n");
}
/** Whether a song so many semitones up is written with flats: the key that holds most of its chords says so. */
export function flatted(text: string, by = 0): boolean {
  const all = rowsOf(text).flatMap((r) => (r.kind === "sung" ? r.chords : [])).map((c) => named(c.name)).filter((c) => c != null);
  const fits = (key: number) => all.reduce((n, c, i) => n + ((c.shape.includes(3) ? [2, 4, 9] : [0, 5, 7]).includes(pc(c.root + by - key)) ? (i ? 1 : 1.5) : 0), 0);
  return [5, 10, 3, 8, 1].includes(Array.from({ length: 12 }, (_, k) => k).reduce((a, b) => (fits(b) > fits(a) ? b : a)));
}
/** As it is printed: A♯m, not A#m. */
export const printed = (name: string) => name.replace(/#/g, "♯").replace(/([A-G])b/g, "$1♭");
/** The whole song, so many semitones up. Words are not touched. */
export function transposed(text: string, by: number, flats = flatted(text, by)): string {
  if (!pc(by)) return text;
  // from the end, so that the lines still to come keep their numbers
  return rowsOf(text).reduceRight((t, r) => (r.kind === "sung" && r.chords.length ? rechorded(t, r, r.chords.map((c) => ({ ...c, name: raised(c.name, by, flats) }))) : t), text);
}

/** The words of a row by their words, each cut where a chord falls: a line can wrap, and no chord leaves its letter. */
export type Bit = { at: number; text: string; chord?: number };
export function wordsOf({ words, chords }: { words: string; chords: readonly ChordAt[] }): Bit[][] {
  // a chord on the space before a word is that word's
  const on = chords.map((c, i) => { let at = c.at; while (at < words.length && !words[at].trim()) at++; return { i, at: at < words.length ? at : c.at }; }).sort((a, b) => a.at - b.at || a.i - b.i);
  const full = words.padEnd(Math.max(words.length, ...on.map((c) => c.at + 1))), out: Bit[][] = [];
  for (const m of full.matchAll(/^\s+\S+\s*|\S+\s*|\s+/g)) {
    const end = m.index + m[0].length, own = on.filter((c) => c.at >= m.index && c.at < end), cuts = [...new Set([m.index, ...own.map((c) => c.at)])];
    out.push(cuts.flatMap((a, k): Bit[] => { const text = full.slice(a, cuts[k + 1] ?? end), here = own.filter((c) => c.at === a); return here.length ? here.map((c, j) => ({ at: a, text: j < here.length - 1 ? "" : text, chord: c.i })) : [{ at: a, text }]; }));
  }
  return out;
}

export type Turn = { row: number; chord: number; name: string; from: number; to: number };
/** When each chord comes, if each lasts `long`. A line without any lasts as long, too. */
export function turns(rows: readonly Row[], long: number): Turn[] {
  let t = 0;
  return rows.flatMap((r, row) => { if (r.kind !== "sung") return []; if (!r.chords.length) return [{ row, chord: -1, name: "", from: t, to: (t += long) }]; return r.chords.map((c, chord) => ({ row, chord, name: c.name, from: t, to: (t += long) })); });
}
