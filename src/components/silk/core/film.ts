// Motion that can be asked for at any second, without a DOM. A film is drawn
// for a song that is already known, forwards, backwards or a frame at a time
// into a file, so nothing here steps: each spring is worked out from when it
// was struck. The same second is always the same picture.
import { katakana } from "./kana.ts";
type Feel = { omega: number; zeta: number };

/** How far a spring has gone, 0 to 1, `t` seconds after it was let go. */
export function rise(t: number, { omega: w, zeta: z }: Feel): number {
  if (t <= 0) return 0;
  if (z >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
}
/** A thing at rest, struck: how far it is out of its place. Its first swing reaches 1. */
export function ring(t: number, { omega: w, zeta: z }: Feel): number {
  if (t <= 0) return 0;
  const k = Math.sqrt(1 - z * z), d = w * k, top = Math.exp((-z / k) * Math.acos(z)) * k;
  return (Math.exp(-z * w * t) * Math.sin(d * t)) / top;
}
/** How long until nobody sees it move. */
export const calm = ({ omega, zeta }: Feel) => 6 / (omega * zeta);

export type Told = readonly (readonly [at: number, value: number])[];
/** A value told where to go, more than once: each order adds its own way there. */
export function went(told: Told, t: number, feel: Feel): number {
  if (!told.length) return 0;
  let v = told[0][1];
  for (let i = 1; i < told.length && told[i][0] < t; i++) v += (told[i][1] - told[i - 1][1]) * rise(t - told[i][0], feel);
  return v;
}

/** The first of a sorted list that is after `t`. */
export function after<T extends { at: number }>(list: readonly T[], t: number): number {
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; list[m].at <= t ? (lo = m + 1) : (hi = m); }
  return lo;
}

export const PARTS = ["drums", "bass", "chords", "lead"] as const;
export type Part = (typeof PARTS)[number];
/** What was played, as it is heard: seconds, a MIDI pitch, 0 to 1. */
export type Played = { at: number; long: number; pitch: number; force: number; part: Part };
export type Music = {
  title: string; artist?: string; seconds: number; bpm: number;
  /** The second its first bar begins. */
  first?: number;
  notes: readonly Played[];
  /** Where each section begins, and its name. */
  sections?: readonly { at: number; name: string }[];
  /** How it sounds: what the scope, the meters and the groove are drawn from. */
  sound?: { rate: number; left: Float32Array; right: Float32Array } | null;
  /** What a hand did to the controls, each 0 to 1: when and where it was taken, or its place at any second. */
  controls?: Readonly<Record<string, Told | ((t: number) => number)>>;
};

const SWAY = { omega: 7.4, zeta: 0.14 }, KNOCK = { omega: 26, zeta: 0.3 }, PRESS = { omega: 62, zeta: 1 }, BACK = { omega: 30, zeta: 0.62 };
export const FILM = { sway: SWAY, knock: KNOCK, press: PRESS, back: BACK, /** The camera: it leaves early and lands on the bar. */ camera: { omega: 3.1, zeta: 1 }, hand: { omega: 15, zeta: 0.8 } } as const;
const LOUD = 60;

export type Needle = { at: number; side: number; long: number; down: number; turns: boolean };
export type Place = { now: number; seconds: number; marks: readonly number[] };

/** A song, looked up: what is where at a second. */
export class Film {
  readonly music: Music;
  readonly by: Record<Part, Played[]>;
  bar: number;
  first: number;
  /** When the last note ends. */
  end: number;
  /** Where to look, told as it goes; without it, `directed` says. */
  cues?: Cue[];
  protected pitches = new Map<string, Played[]>();
  protected loud: Float32Array;
  protected gone: Float32Array;
  /** Its artist in katakana. */
  readonly kana: string;
  /** It is being made: what comes is not known. */
  readonly grows: boolean = false;
  readonly chords: { at: number; pitches: number[] }[] = [];
  constructor(music: Music) {
    this.music = music;
    this.kana = music.artist ? katakana(music.artist) : "";
    this.bar = 240 / music.bpm;
    this.first = music.first ?? 0;
    const notes = [...music.notes].sort((a, b) => a.at - b.at);
    this.by = { drums: [], bass: [], chords: [], lead: [] };
    for (const n of notes) {
      this.by[n.part].push(n);
      const key = n.part === "drums" ? "d" + n.pitch : "n" + n.pitch, list = this.pitches.get(key);
      list ? list.push(n) : this.pitches.set(key, [n]);
      if (n.part !== "chords") continue;
      const c = this.chords.at(-1);
      c && n.at - c.at < 0.09 ? c.pitches.push(n.pitch) : this.chords.push({ at: n.at, pitches: [n.pitch] });
    }
    for (const c of this.chords) c.pitches = [...new Set(c.pitches)].sort((a, b) => a - b);
    this.end = Math.min(music.seconds, notes.reduce((e, n) => Math.max(e, n.at + n.long), 0));
    const n = Math.ceil(music.seconds * LOUD) + 2, s = music.sound;
    this.loud = new Float32Array(n); this.gone = new Float32Array(n);
    let top = 1e-4;
    for (let i = 0; i < n; i++) {
      let v = 0;
      if (s) { const a = Math.floor(((i - 0.5) / LOUD) * s.rate), b = a + Math.floor(s.rate / LOUD); let sum = 0, c = 0; for (let k = Math.max(0, a); k < Math.min(b, s.left.length); k += 3) { sum += s.left[k] ** 2 + s.right[k] ** 2; c += 2; } v = Math.sqrt(sum / Math.max(1, c)); }
      else for (const p of PARTS) v += this.level(p, i / LOUD) / 4;
      this.loud[i] = v; top = Math.max(top, v);
    }
    for (let i = 0; i < n; i++) { this.loud[i] /= top; this.gone[i] = (this.gone[i - 1] ?? 0) + this.loud[i] / LOUD; }
  }
  private read(a: Float32Array, t: number) { const x = Math.max(0, Math.min(a.length - 1.001, t * LOUD)), i = Math.floor(x); return a[i] + (a[i + 1] - a[i]) * (x - i); }
  /** 0 to 1: its loudest moment is 1. */
  energy(t: number) { return this.read(this.loud, t); }
  /** All the loudness so far, for what turns with the music and may be asked for anywhere. */
  spent(t: number) { return this.read(this.gone, t); }
  /** How loud one side is, 0 to 1 over 42 dB, in the `long` seconds before. */
  side(i: number, t: number, long = 0.05) {
    const s = this.music.sound; if (!s) return this.energy(t);
    const a = i ? s.right : s.left, k = Math.floor(t * s.rate), m = Math.floor(s.rate * long), step = Math.max(1, Math.floor(m / 600)); let v = 0, n = 0;
    for (let j = Math.max(0, k - m); j < k; j += step) { v += (a[j] ?? 0) ** 2; n++; }
    return Math.max(0, Math.min(1, 1 + (10 * Math.log10(v / Math.max(1, n) + 1e-9) + 3) / 42));
  }
  /** The highest and the lowest of the sound in each of `n` stretches from `a` to `b`. */
  shape(a: number, b: number, n: number): [low: number, high: number][] {
    const s = this.music.sound, w = (b - a) / n;
    return Array.from({ length: n }, (_, i) => {
      if (!s) { const e = this.energy(a + i * w); return [-e, e]; }
      let lo = 0, hi = 0; const from = Math.floor((a + i * w) * s.rate), to = Math.floor((a + (i + 1) * w) * s.rate), step = Math.max(1, Math.floor((to - from) / 40));
      for (let k = Math.max(0, from); k < to; k += step) { const v = ((s.left[k] ?? 0) + (s.right[k] ?? 0)) / 2; if (v < lo) lo = v; if (v > hi) hi = v; }
      return [lo, hi];
    });
  }
  /** How loud one part is, from its notes. */
  level(part: Part, t: number) {
    const list = this.by[part];
    let v = 0;
    for (let i = after(list, t) - 1, k = 0; i >= 0 && k < 12; i--, k++) {
      const n = list[i], age = t - n.at;
      if (age > n.long + 1 && k > 5) break;
      v = Math.max(v, n.force * Math.exp(-age / (part === "drums" ? 0.13 : 1.6)) * (age > n.long ? Math.exp(-(age - n.long) / 0.09) : 1));
    }
    return v;
  }
  /** The last note of a key, and how far down it is: a hair under 0 as it springs back. */
  key(pitch: number, t: number, drum = false): { down: number; note: Played } | null {
    const list = this.pitches.get((drum ? "d" : "n") + pitch), i = list ? after(list, t) - 1 : -1;
    if (i < 0) return null;
    const note = list![i], long = drum ? 0.07 : note.long, down = rise(t - note.at, PRESS) - rise(t - note.at - long, BACK);
    return t - note.at - long > calm(BACK) ? null : { down, note };
  }
  /** The sound of this moment as a scope draws it, -1 to 1, from where it goes up through nothing. */
  wave(t: number, n: number): number[] {
    const s = this.music.sound; if (!s) { const e = this.energy(t) * 0.6; return Array.from({ length: n + 1 }, (_, i) => Math.sin(i * 0.11) * e); }
    let from = Math.floor(t * s.rate); const span = Math.floor(s.rate * 0.024), step = (s.rate * 0.022) / n; for (let k = 0; k < span && !(s.left[from] <= 0 && s.left[from + 1] > 0); k++) from++;
    return Array.from({ length: n + 1 }, (_, i) => { const k = from + Math.floor(i * step); let sum = 0; for (let j = -6; j <= 6; j += 2) sum += (s.left[k + j] ?? 0) + (s.right[k + j] ?? 0); return (sum / 7) * 0.95; });
  }
  /** Where the needle is: the second of its side, which side, how far down the arm is, and whether it turns. */
  needle(t: number): Needle {
    const long = this.music.seconds, slow = { omega: 7, zeta: 1 };
    return { at: t, side: 0, long, down: (this.first < 0.7 ? 1 : rise(t - this.first + 1, slow)) - rise(t - this.end - 0.2, slow), turns: t > 0.02 && t < long - 0.02 };
  }
  /** What the line of time says. */
  place(t: number): Place { return { now: t, seconds: this.music.seconds, marks: (this.music.sections ?? []).map((s) => s.at) }; }
  /** Several blows at once on one thing that swings. */
  shaken(part: Part, t: number, feel: Feel, only?: number) {
    const list = this.by[part], far = calm(feel);
    let v = 0;
    for (let i = after(list, t) - 1; i >= 0 && t - list[i].at < far; i--) if (only == null || list[i].pitch === only) v += list[i].force * ring(t - list[i].at, feel);
    return v;
  }
  /** Each note of the scale, from C: how much it has been played so far, and how open it is now. */
  petals(t: number) {
    const out = Array.from({ length: 12 }, () => ({ grown: 0, up: 0 }));
    for (const [key, list] of this.pitches) {
      if (key[0] === "d") continue;
      const p = out[Number(key.slice(1)) % 12], i = after(list, t);
      let many = 0; for (let k = 0; k < i; k++) many += rise(t - list[k].at, BACK) * list[k].force;
      p.grown += many;
      const k = this.key(Number(key.slice(1)), t); if (k) p.up = Math.max(p.up, k.note.force * (rise(t - k.note.at, BACK) - rise(t - k.note.at - k.note.long, FILM.hand)));
    }
    for (const p of out) p.grown = 1 - Math.exp(-p.grown / 5);
    return out;
  }
  /** What is played between two seconds. */
  between(part: Part, a: number, b: number) { const l = this.by[part]; return l.slice(after(l, a), after(l, b)); }
  chordAt(t: number) { const i = after(this.chords, t) - 1; return { now: this.chords[i], was: this.chords[i - 1], age: i < 0 ? 0 : t - this.chords[i].at }; }
  /** Which bar, and how far through it. */
  beat(t: number) { const b = (t - this.first) / this.bar, bar = Math.floor(b); return { bar, share: b - bar }; }
  barAt(k: number) { return this.first + k * this.bar; }
  section(t: number) { const s = this.music.sections ?? []; return s[after(s, t + 1e-4) - 1]; }
  control(name: string, t: number, rest = 0.5) { const c = this.music.controls?.[name]; return !c || (typeof c !== "function" && !c.length) ? rest : Math.max(0, Math.min(1, typeof c === "function" ? c(t) : went(c, t, FILM.hand))); }
}

export const SHOTS = ["whole", "disc", "leads", "screen", "beat", "keys", "master"] as const;
export type Shot = (typeof SHOTS)[number];
export type Cue = { at: number; on: Shot };
const STAR: Record<Part, Shot> = { drums: "beat", bass: "leads", chords: "screen", lead: "keys" };
/** Where to look, from the song itself: four bars of everything, then four near whatever has just come in. */
export function directed(film: Film, every = 4): Cue[] {
  const out: Cue[] = [{ at: 0, on: "whole" }], bars = Math.floor((film.end - film.first) / film.bar + 0.01), seen = new Map<Shot, number>();
  const many = (p: Part, k: number) => film.between(p, film.barAt(k) - 0.02, film.barAt(k + every) - 0.02).reduce((s, n) => s + n.force, 0);
  for (let k = every; k + every < bars; k += 2 * every) {
    let on: Shot = "disc", best = 0;
    for (const p of PARTS) { const gain = (many(p, k) + 1) / (many(p, k - every) + 1), v = gain - 1 - (seen.get(STAR[p]) ?? 0) * 0.6; if (v > best + 0.12) { best = v; on = STAR[p]; } }
    if (on === "disc" && seen.get("disc")) on = seen.get("master") ? "keys" : "master";
    seen.set(on, (seen.get(on) ?? 0) + 1);
    out.push({ at: film.barAt(k), on }, { at: film.barAt(k + every), on: "whole" });
  }
  return out;
}

/** A stretch of the way a note goes, `head` to `tail` in px from its start; it gets to the end as it sounds. */
export function onWay(n: Played, t: number, length: number, speed: number): [tail: number, head: number] | null {
  const head = length - (n.at - t) * speed, tail = head - Math.min(n.long, 0.16) * speed;
  return head <= 0 || tail >= length ? null : [Math.max(0, tail), Math.min(length, head)];
}
