// Notes as a person reads them, without a DOM: each put on the nearest place
// that can be written, the bars filled with rests, a long note tied where the
// beat has to be seen, hands told apart, beams, stems and accidentals.
// It writes one line of music a staff: notes that overlap are cut and tied.
import { pc, type Tonality } from "./harmony.ts";
import { BEAT, FOUR, type Meter } from "./time.ts";

export type ScoreNote = { id: string; pitch: number; start: number; length: number; /** Which staff it is on, of two. By itself, the one it fits. */ hand?: "left" | "right" };
export type Clef = "treble" | "bass";
export type Head = { id: string; pitch: number; /** A line or a space each: C4 is 28, D4 29. */ step: number; alter: number; /** The accidental printed before it. */ sign?: number; /** It goes on into the next one. */ tie?: true; /** It comes from the one before. */ tied?: true };
/** `value` is the note as it is written: 1 a whole, 8 an eighth. Ticks are the bar's. */
export type Sign = { at: number; len: number; value: number; dots: number; /** Of three in the time of two: which beat. */ trio?: number; beam?: number; up?: boolean; rest?: true; /** A bar without notes. */ full?: true; heads: Head[] };
export type Score = { clefs: Clef[]; /** Sharps, or under 0 flats. */ fifths: number; count: number; unit: number; bar: number; bars: Sign[][][] };

// ---- names: they sit on the line of fifths, and a key takes twelve in a row

const LINE = [3, 0, 4, 1, 5, 2, 6], NATURAL = [0, 2, 4, 5, 7, 9, 11];
const mod = (x: number, n: number) => ((x % n) + n) % n;
export function fifthsOf({ root, minor }: Tonality): number {
  const f = pc((root + (minor ? 3 : 0)) * 7);
  return f > 6 || (f === 6 && minor) ? f - 12 : f;
}
/** Where a pitch is written in a key: E♭ in C minor, D♯ in E major. */
export function staffed(pitch: number, key: Tonality): { step: number; alter: number } {
  const low = fifthsOf(key) - (key.minor ? 2 : 5), at = low + mod(pitch * 7 - low, 12), letter = LINE[mod(at + 1, 7)], alter = Math.floor((at + 1) / 7);
  return { step: (Math.round((pitch - alter - NATURAL[letter]) / 12) - 1) * 7 + letter, alter };
}
/** What the signature alone does to a letter. */
export const signed = (letter: number, fifths: number) => { const i = LINE.indexOf(letter); return fifths > i ? 1 : -fifths > 6 - i ? -1 : 0; };
/** The pitch of a step in the key. */
export const pitchAt = (step: number, fifths: number) => (Math.floor(step / 7) + 1) * 12 + NATURAL[mod(step, 7)] + signed(mod(step, 7), fifths);
export const MIDDLE: Record<Clef, number> = { treble: 34, bass: 22 };

// ---- the beat

type Beats = { len: number; at: number[]; compound: boolean; half: number };
export function beatsOf({ bar, beat }: Meter): Beats {
  const compound = beat === 24 && bar % 72 === 0, at = [0];
  // what is counted in eighths goes by threes, or by twos that end in a three
  while (at.at(-1)! < bar) { const left = bar - at.at(-1)!; at.push(at.at(-1)! + (compound ? 72 : beat === 24 && left === 72 ? 72 : Math.min(left, BEAT))); }
  return { len: bar, at, compound, half: bar === 192 || (compound && bar === 288) ? bar / 2 : 0 };
}
const beatAt = (m: Beats, t: number) => m.at.findLastIndex((b) => b <= t);

type Placed = { id: string; pitch: number; from: number; to: number; hand?: "left" | "right" };
/** Each beat in the coarsest grid its notes are near enough to: a note played late is the one that was meant. */
function placed(notes: readonly ScoreNote[], m: Beats, end: number): { notes: Placed[]; trio: Set<number> } {
  const span = (t: number): [number, number] => { const bar = Math.floor(t / m.len) * m.len, i = beatAt(m, t - bar); return [bar + m.at[i], bar + m.at[i + 1]]; };
  const marks = new Map<number, [number, number][]>(), mark = (t: number, w: number) => { const [a] = span(t); marks.set(a, [...(marks.get(a) ?? []), [t - a, w]]); };
  for (const n of notes) { mark(n.start, 1); mark(Math.min(end - 1, n.start + n.length), 0.35); }
  const grids = new Map<number, number>(), trio = new Set<number>();
  const grid = (a: number, z: number) => {
    const had = grids.get(a);
    if (had) return had;
    const long = z - a, near = marks.get(a) ?? [], all = near.reduce((s, [, w]) => s + w, 0) || 1;
    const ways = long === 48 ? [[48, 0], [24, 0.3], [12, 0.6], [16, 1], [6, 1.9], [8, 2.2]] : [[long, 0], [24, 0.2], [12, 0.6], [6, 1.9]];
    let best = long, least = Infinity;
    for (const [g, cost] of ways) { const off = near.reduce((s, [t, w]) => s + w * Math.abs(t - Math.round(t / g) * g), 0) / all + cost; if (off < least) { least = off; best = g; } }
    grids.set(a, best);
    if (best === 16 || best === 8) trio.add(a);
    return best;
  };
  const snap = (t: number) => { const [a, z] = span(t), g = grid(a, z); return Math.min(z, a + Math.round((t - a) / g) * g); };
  const least = (t: number) => { const [a, z] = span(t); return Math.min(grid(a, z), z - t); };
  return { trio, notes: notes.map((n) => { let from = snap(n.start); if (from >= end) { const [a, z] = span(end - 1); from = end - Math.min(grid(a, z), z - a); } return { id: n.id, pitch: n.pitch, hand: n.hand, from, to: Math.min(end, Math.max(from + least(from), snap(Math.min(end - 0.01, n.start + n.length)))) }; }) };
}

type Chord = { from: number; to: number; notes: Placed[] };
/** One line of chords: a note held under others is cut where they change. */
function lined(notes: Placed[], m: Beats): Chord[] {
  const starts = [...new Set(notes.map((n) => n.from))].sort((a, b) => a - b), all: Placed[] = [];
  starts.forEach((from, i) => {
    const here = notes.filter((n) => n.from === from), next = Math.min(starts[i + 1] ?? Infinity, (Math.floor(from / m.len) + 1) * m.len);
    // the fingers of one chord are let go together
    let last = Math.max(...here.map((n) => n.to));
    for (const n of here) {
      if (all.some((x) => x.from === from && x.pitch === n.pitch)) continue;
      let to = last - n.to <= Math.max(12, (last - from) / 4) ? last : n.to;
      const gap = next - to;
      // a little short of the next, or a little over it, is up to it
      if (gap > 0 ? gap <= Math.min(24, (to - from) / 2) : -gap <= 12 && to - from > 12) to = next;
      all.push({ ...n, to });
    }
  });
  // struck again, it ends the one before
  for (const n of all) { const again = all.filter((x) => x.pitch === n.pitch && x.from > n.from && x.from < n.to).map((x) => x.from); if (again.length) n.to = Math.min(...again); }
  const edges = [...new Set(all.flatMap((n) => [n.from, n.to]))].sort((a, b) => a - b);
  return edges.slice(1).flatMap((to, i) => { const on = all.filter((n) => n.from < to && n.to > edges[i]); return on.length ? [{ from: edges[i], to, notes: on }] : []; });
}

type Piece = Pick<Sign, "at" | "len" | "value" | "dots" | "trio">;
const PLAIN = [[288, 1, 1], [192, 1, 0], [144, 2, 1], [96, 2, 0], [72, 4, 1], [48, 4, 0], [36, 8, 1], [24, 8, 0], [18, 16, 1], [12, 16, 0], [6, 32, 0]];
const THIRDS = [[32, 4, 0], [16, 8, 0], [8, 16, 0]];
/** The fewest notes from `at` to `to` that still let the beat be seen. */
export function piecesOf(at: number, to: number, m: Beats, trio: ReadonlySet<number> = new Set(), rest = false): Piece[] {
  const fits = (from: number, len: number, dots: number) => {
    const end = from + len, a = beatAt(m, from), z = beatAt(m, end - 1), o = from - m.at[a], base = dots ? (len * 2) / 3 : len, whole = from === m.at[a] && m.at.includes(end);
    for (let b = a; b <= z; b++) if (trio.has(m.at[b]) && !(m.at[b] >= from && m.at[b + 1] <= end)) return false;
    if (a === z) {
      if (whole) return !rest || !dots || m.compound;
      if (m.compound || m.at[a + 1] - m.at[a] === 72) return rest ? !dots && o % len === 0 && len <= 24 : o % 24 === 0 && end % 24 === 0 ? true : Math.floor(o / 24) === Math.floor((o + len - 1) / 24) && (o % base === 0 || end % base === 0);
      return rest ? !dots && o % len === 0 : o % base === 0 || end % base === 0 || (!dots && o % (len / 2) === 0 && len === 24);
    }
    if (rest) return whole && !dots === !m.compound && (m.half ? from % m.half === 0 : false);
    if (m.half && from < m.half && end > m.half) return whole && (m.compound || from === 0 || (from === 48 && end >= 144));
    if (whole) return true;
    return !m.compound && o % 24 === 0 && (end - m.at[z]) % 24 === 0;
  };
  const known = new Map<number, { cost: number; list: Piece[] }>();
  const best = (from: number): { cost: number; list: Piece[] } => {
    if (from >= to) return { cost: 0, list: [] };
    const had = known.get(from);
    if (had) return had;
    let top = { cost: Infinity, list: [] as Piece[] };
    const beat = m.at[beatAt(m, from)], three = trio.has(beat) && !(from === beat && to >= beat + 48);
    for (const [len, value, dots] of three ? THIRDS : PLAIN) {
      if (from + len > to || (three ? from - beat + len > 48 || (from - beat) % Math.min(16, len) !== 0 : !fits(from, len, dots))) continue;
      // of as many pieces the longest first, and a dot less
      const next = best(from + len), cost = 1 + dots * 0.01 + next.cost * 1.0001;
      if (cost < top.cost) top = { cost, list: [{ at: from, len, value, dots, ...(three && { trio: beat }) }, ...next.list] };
    }
    // what no note is as short as is left to the last of them
    if (top.cost === Infinity) top = { cost: 99, list: [{ at: from, len: to - from, value: 32, dots: 0 }] };
    known.set(from, top);
    return top;
  };
  return best(at).list;
}

export type Hands = "auto" | "treble" | "bass" | "grand";
/** `total` ticks of notes, as bars of written music. */
export function scored(notes: readonly ScoreNote[], { tonality, meter = FOUR, total, hands = "auto" }: { tonality: Tonality; meter?: Meter; total: number; hands?: Hands }): Score {
  const m = beatsOf(meter), fifths = fifthsOf(tonality), count = Math.max(1, Math.ceil(total / m.len - 1e-9)), end = count * m.len;
  const within = notes.filter((n) => n.start >= 0 && n.start < end).sort((a, b) => a.start - b.start || a.pitch - b.pitch), pitches = within.map((n) => n.pitch).sort((a, b) => a - b);
  const share = (f: (p: number) => boolean) => pitches.filter(f).length / Math.max(1, pitches.length);
  const kind = hands !== "auto" ? hands : within.some((n) => n.hand === "left") && within.some((n) => n.hand === "right") ? "grand" : share((p) => p < 55) >= 0.12 && share((p) => p > 64) >= 0.12 ? "grand" : (pitches[pitches.length >> 1] ?? 60) < 57 ? "bass" : "treble";
  const clefs: Clef[] = kind === "grand" ? ["treble", "bass"] : [kind], bars: Sign[][][] = Array.from({ length: count }, () => clefs.map(() => []));
  const { notes: put, trio } = placed(within, m, end), staves: Placed[][] = clefs.map(() => []);
  // a chord that fits under one hand is not pulled apart
  for (const from of new Set(put.map((n) => n.from))) {
    const all = put.filter((n) => n.from === from), here = clefs.length > 1 ? all.filter((n) => !n.hand) : all;
    if (clefs.length > 1) for (const n of all) if (n.hand) staves[n.hand === "left" ? 1 : 0].push(n);
    if (!here.length) continue;
    const low = here[0].pitch, high = here.at(-1)!.pitch, mean = here.reduce((s, n) => s + n.pitch, 0) / here.length;
    for (const n of here) staves[clefs.length > 1 && (high - low <= 12 ? mean : n.pitch) < 59.5 ? 1 : 0].push(n);
  }
  staves.forEach((list, s) => {
    const chords = lined(list, m);
    bars.forEach((bar, b) => {
      const t0 = b * m.len, three = new Set(m.at.filter((x) => trio.has(t0 + x))), out: Sign[] = [];
      const rest = (a: number, z: number) => { if (z <= a) return; if (a === 0 && z === m.len) out.push({ at: 0, len: m.len, value: 1, dots: 0, rest: true, full: true, heads: [] }); else for (const p of piecesOf(a, z, m, three, true)) out.push({ ...p, rest: true, heads: [] }); };
      let now = 0;
      for (const c of chords) {
        if (c.to <= t0 || c.from >= t0 + m.len) continue;
        const from = Math.max(0, c.from - t0), to = Math.min(m.len, c.to - t0);
        rest(now, from);
        for (const p of piecesOf(from, to, m, three)) out.push({ ...p, heads: c.notes.map((n): Head => ({ id: n.id, pitch: n.pitch, ...staffed(n.pitch, tonality), ...(n.to > t0 + p.at + p.len && { tie: true as const }), ...(n.from < t0 + p.at && { tied: true as const }) })).sort((a, b) => a.step - b.step || a.alter - b.alter) });
        now = to;
      }
      rest(now, m.len);
      // an accidental holds to the end of its bar, in its own octave
      const had = new Map<number, number>();
      for (const e of out) for (const h of e.heads) { if (h.tied) continue; if ((had.get(h.step) ?? signed(mod(h.step, 7), fifths)) !== h.alter) h.sign = h.alter; had.set(h.step, h.alter); }
      beamed(out, m);
      stemmed(out, MIDDLE[clefs[s]]);
      bar[s] = out;
    });
  });
  return { clefs, fifths, count: meter.bar / meter.beat, unit: 192 / meter.beat, bar: m.len, bars };
}
function beamed(line: Sign[], m: Beats) {
  let id = 0, run: Sign[] = [];
  // plain eighths go by half bars; anything finer, by the beat
  const group = (at: number) => { if (!m.half || m.compound) return beatAt(m, at); const h = Math.floor(at / m.half); return line.filter((e) => Math.floor(e.at / m.half) === h).every((e) => !e.rest && e.value === 8 && !e.dots && e.trio == null) ? 100 + h : beatAt(m, at); };
  const close = () => { if (run.length > 1) { id++; for (const e of run) e.beam = id; } run = []; };
  for (const e of line) { if (e.rest || e.value < 8) { close(); continue; } if (run.length && group(run[0].at) !== group(e.at)) close(); run.push(e); }
  close();
}
function stemmed(line: Sign[], middle: number) {
  for (const e of line) {
    if (e.rest || e.up != null) continue;
    const mates = e.beam ? line.filter((x) => x.beam === e.beam) : [e], steps = mates.flatMap((x) => x.heads.map((h) => h.step - middle)), up = -Math.min(...steps) > Math.max(...steps);
    for (const x of mates) x.up = up;
  }
}
