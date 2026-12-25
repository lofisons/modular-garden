// A film of what is being played now. Nobody knows how it goes on, so its
// notes come as they are planned or as a hand plays them, its groove is cut
// while it sounds, and a side that is full is turned over.
import { after, Film, PARTS, rise, type Cue, type Needle, type Part, type Place, type Played, type Shot, type Told } from "./film.ts";

const RATE = 60, KEPT = 1 << 14, SLOW = { omega: 7, zeta: 1 }, REMEMBERED = 14;
const LOOKS: readonly (readonly [Shot, Part | null])[] = [["screen", "chords"], ["beat", "drums"], ["keys", "lead"], ["leads", "bass"], ["disc", null], ["master", null]];

export class Live extends Film {
  override readonly grows = true;
  override cues: Cue[] = [{ at: 0, on: "whole" }];
  private told = new Map<string, [number, number][]>();
  private names: { at: number; name: string }[] = [];
  private heard = 0; private top = 0.08;
  private snap: ArrayLike<number> = []; private sides: [number, number] = [0, 0];
  private done = -0.25; private since = -1e9; private on = false; private from = 0;
  private bloomed = { side: 0, until: -1, grown: new Float64Array(12) };
  private line: Place = { now: 0, seconds: 0, marks: [] };
  private seen = 0;
  constructor(head: { title: string; artist?: string; bpm: number; /** How long a side of the disc is. */ side?: number }) {
    super({ title: head.title, artist: head.artist, bpm: head.bpm, seconds: head.side ?? 180, notes: [] });
    this.loud = new Float32Array(KEPT); this.gone = new Float32Array(KEPT); this.first = 1e9; this.end = -1; this.line.seconds = this.music.seconds;
  }
  /** Another title, or another tempo. */
  head(h: { title?: string; artist?: string }) { Object.assign(this.music, h); }
  /** Where the count is: the second its bar 0 would have begun, at this tempo. */
  beatFrom(first: number, bpm: number) { this.first = first; this.bar = 240 / bpm; this.music.bpm = bpm; }
  /** It turns, and the needle goes down. */
  play(t: number, side = this.music.seconds) {
    if (this.on) return;
    this.done = this.run(t); if (side !== this.music.seconds) { this.done = 0; this.music.seconds = side; this.from++; }
    this.since = t; this.on = true; this.end = Infinity;
  }
  /** It comes to a stop by itself, not at once. */
  rest(t: number) { if (!this.on) return; this.done = this.run(t); this.since = t; this.on = false; this.end = t; this.first = 1e9; this.ahead(t, []); }
  private run(t: number) { const k = Math.max(0, t - this.since); return this.done + (this.on ? k : (1 - Math.exp(-4 * k)) / 4); }
  override needle(t: number): Needle {
    const long = this.music.seconds, all = this.run(t), side = Math.floor(all / long), at = all - side * long, k = t - this.since;
    return { at, side: side + this.from * 1000, long, turns: this.on, down: this.on ? Math.min(rise(k + 0.05, SLOW), rise(at + (side ? 0 : 1), SLOW)) * (1 - rise(at - long + 0.9, SLOW)) : 1 - rise(k - 0.2, SLOW) };
  }
  override place(): Place { return this.line; }
  set at(p: Place) { this.line = p; }

  /** One note, as it was played. Its length may be told later: it is kept as it is given. */
  strike(n: Played) {
    const put = <T extends { at: number }>(l: T[], x: T) => { l.splice(after(l, x.at), 0, x); };
    put(this.by[n.part], n);
    const key = (n.part === "drums" ? "d" : "n") + n.pitch; let l = this.pitches.get(key); if (!l) this.pitches.set(key, (l = [])); put(l, n);
    if (n.part !== "chords") return;
    const i = after(this.chords, n.at) - 1, c = [this.chords[i], this.chords[i + 1]].find((c) => c && Math.abs(c.at - n.at) < 0.09);
    if (!c) put(this.chords, { at: n.at, pitches: [n.pitch] }); else if (!c.pitches.includes(n.pitch)) c.pitches = [...c.pitches, n.pitch].sort((a, b) => a - b);
  }
  /** What will sound from `from` on, as it is known now: it takes the place of what was going to. */
  ahead(from: number, notes: readonly Played[]) {
    const cut = (l: { at: number }[]) => { l.length = after(l, from); };
    PARTS.forEach((p) => cut(this.by[p])); this.pitches.forEach(cut); cut(this.chords);
    for (const n of notes) if (n.at > from) this.strike(n);
  }
  /** Whether that note is already in it. */
  has(part: Part, pitch: number, at: number, near = 0.07) { const l = this.pitches.get((part === "drums" ? "d" : "n") + pitch); if (!l) return; for (let i = after(l, at + near) - 1; i >= 0 && l[i].at >= at - near; i--) if (l[i].part === part) return l[i]; return; }

  /** What came out: the loudness of each side, 0 to 1 as it is measured, and the wave of the moment. */
  hear(t: number, left: number, right: number, wave: ArrayLike<number>) {
    this.snap = wave; const db = (v: number) => Math.max(0, Math.min(1, 1 + (20 * Math.log10(v + 1e-6) + 3) / 42)); this.sides = [db(left), db(right)];
    const v = Math.max(left, right); this.top = Math.max(0.08, v, this.top * 0.9995);
    const to = Math.floor(t * RATE); if (to - this.heard > KEPT) this.heard = to - 1;
    for (; this.heard < to; this.heard++) { const i = this.heard + 1; this.loud[i % KEPT] = v / this.top; this.gone[i % KEPT] = this.gone[(i - 1 + KEPT) % KEPT] + v / this.top / RATE; }
    this.forget(t);
  }
  private lately(a: Float32Array, t: number) { const x = Math.max(0, Math.min(this.heard, t * RATE)), i = Math.max(Math.floor(x), this.heard - KEPT + 1), j = Math.min(this.heard, i + 1); return a[i % KEPT] + (a[j % KEPT] - a[i % KEPT]) * (x - i); }
  override energy(t: number) { return this.lately(this.loud, t); }
  override spent(t: number) { return this.lately(this.gone, t); }
  override side(i: number) { return this.sides[i]; }
  override wave(_t: number, n: number) {
    const s = this.snap, span = s.length >> 1; if (!span) return Array.from({ length: n + 1 }, () => 0);
    let from = 0; while (from < span && !(s[from] <= 0 && s[from + 1] > 0)) from++; if (from === span) from = 0;
    return Array.from({ length: n + 1 }, (_, i) => s[from + Math.floor((i / n) * (span - 1))] * 1.9);
  }
  private forget(t: number) {
    if (t - this.seen < 2) return;
    this.seen = t; const old = (l: { at: number; long?: number }[]) => { let k = 0; while (k < l.length && l[k].at + Math.min(60, l[k].long ?? 0) < t - REMEMBERED) k++; if (k) l.splice(0, k); };
    PARTS.forEach((p) => old(this.by[p])); this.pitches.forEach(old); if (this.chords.length > 40) this.chords.splice(0, this.chords.length - 40);
    while (this.cues.length > 1 && this.cues[1].at < t - 8) this.cues.shift(); while (this.names.length > 1 && this.names[1].at < t) this.names.shift();
  }
  /** Every petal grows with what this side has played of its note. */
  override petals(t: number) {
    const { side } = this.needle(t), b = this.bloomed; if (b.side !== side) { b.side = side; b.grown.fill(0); }
    if (t > b.until) { for (const p of ["bass", "chords", "lead"] as const) for (const n of this.between(p, b.until, t)) b.grown[n.pitch % 12] += n.force; b.until = t; }
    const out = Array.from(b.grown, (g) => ({ grown: 1 - Math.exp(-g / 5), up: 0 }));
    for (const key of this.pitches.keys()) { if (key[0] === "d") continue; const pitch = Number(key.slice(1)), k = this.key(pitch, t); if (k) out[pitch % 12].up = Math.max(out[pitch % 12].up, k.note.force * Math.min(1, Math.max(0, k.down))); }
    return out;
  }
  override section(t: number) { return this.names[after(this.names, t + 1e-4) - 1]; }
  /** What is on from here: a scene, a progression. */
  name(t: number, name: string) { if (this.names.at(-1)?.name !== name) this.names.push({ at: t, name }); }
  /** A hand, or the plan, takes a control somewhere. */
  turn(name: string, t: number, value: number) {
    const l = this.told.get(name); if (!l) { this.told.set(name, [[t, value]]); return; }
    if (Math.abs(l.at(-1)![1] - value) < 1e-3) return;
    l.push([t, value]); while (l.length > 2 && l[1][0] < t - 1.2) l.shift();
  }
  override control(name: string, t: number, rest = 0.5) { const l = this.told.get(name); if (!l) return rest; (this.music as { controls?: Record<string, Told> }).controls ??= {}; (this.music.controls as Record<string, Told>)[name] = l; return super.control(name, t, rest); }

  /** Where to look in the bar that comes: eight of everything, then eight near something that sounds. Asked once a bar. */
  direct(bar: number, on: boolean) {
    const next = bar + 1, was = this.cues.at(-1)!, at = this.barAt(next), all = () => { if (was.on !== "whole") this.cues.push({ at, on: "whole" }); };
    if (!on || next % 16 === 0) return all(); if (next % 16 !== 8) return;
    const sounding = LOOKS.filter(([, p]) => !p || this.by[p].some((n) => n.at > at - this.bar * 2)), pick = sounding[Math.floor(next / 16) % sounding.length];
    this.cues.push({ at, on: pick[0] });
  }
}
