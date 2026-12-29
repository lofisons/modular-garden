import { locate, shift } from "./motion";
import { chordAt, empty, type Garden, type Chord, type Track } from "./roots";
import { fit, leadNote } from "./harmony";
import { random, phrase, type Patch, type Printed, type Link } from "./music";
import { drumKey, type Kit } from "./rhythm";

export type Voice = Printed & { origin: "loop" | "auto" | "kit" | "take" };
export type PerformanceState = {
  active?: Chord;
  parts?: number[][];
  velocity?: number;
  idle?: boolean;
  resume?: Set<number>;
};
const fallback = empty();
const clamp = (x: number, min: number, max: number) =>
  Math.min(max, Math.max(min, x));
const wrap = (n: number, d: number) => ((n % d) + d) % d;
export function cellAt(track: Track, count: number) {
  const n = track.size;
  const pos = count + (track.offset ?? 0);
  if (track.direction === "←") return n - 1 - wrap(pos, n);
  if (track.direction === "↔") {
    const period = Math.max(1, n * 2 - 2),
      x = wrap(pos, period);
    return Math.min(x, period - x);
  }
  return wrap(pos, n);
}
// Separate deterministic random streams. Muting or adding a track never consumes another's draw.
export const roll = (seed: number, id: number, step: number, salt: number) =>
  random(
    seed +
      Math.imul(104729, id + 1) +
      Math.imul(31337, step + 1) +
      Math.imul(7919, salt + 1),
  );
export function variation(p: Patch, group: number, next: number) {
  const locked = p.growth?.locks;
  const steps = locked?.[0]
    ? p.steps
    : p.steps.map((d, i) => {
        if ((i + group) % 4 === 0 || roll(next, 0, i, group) > 0.58) return d;
        if (d < 0) return (i + next) % 5;
        return clamp(d + (roll(next, 0, i, 4) < 0.5 ? -2 : 2), 0, 9);
      });
  if (!locked?.[0] && steps.every((n, i) => p.steps[i] === n))
    steps[1] = (steps[1] + 2) % 10;
  return { steps, seed: next };
}

export function signal(
  p: Patch,
  tick: number,
  link: Link,
  kick = false,
  chord?: Chord,
) {
  const u = tick / link.period;
  switch (link.source) {
    case "Orbit":
      return Math.sin(2 * Math.PI * u);
    case "Kick":
      return kick ? 1 : 0;
    case "Clock":
      return tick % link.period === 0 ? 1 : 0;
    case "Wind": {
      const k = Math.floor(u);
      return (
        2 *
          ((1 - u + k) * roll(p.seed, 6, k, 9) +
            (u - k) * roll(p.seed, 6, k + 1, 9)) -
        1
      );
    }
    case "Pitch":
      return (
        (((chord ?? chordAt(p.garden ?? fallback, tick))?.root ??
          phrase(p, Math.floor(tick / 2)).bass % 12) -
          5.5) /
        5.5
      );
  }
}
function cv(
  p: Patch,
  target: Link["target"],
  tick: number,
  kick: boolean,
  chord: Chord | undefined,
) {
  let value = 0;
  for (const link of p.links ?? [])
    if (link.target === target)
      value += (link.amount * signal(p, tick, link, kick, chord)) / 100;
  return clamp(value, -1, 1);
}
export function modulation(
  p: Patch,
  tick: number,
  events: Voice[],
  active?: Chord,
  point = locate(p.motion, tick),
) {
  const offsets = shift(point);
  const kick = events.some((e) => e.id === 3 && e.n === 0);
  const chord = active ?? chordAt(p.garden ?? fallback, tick);
  const drift =
    p.growth?.drift && p.evolve
      ? (Math.sin((tick * Math.PI) / 128) * p.growth.drift) / 100
      : 0;
  return {
    cutoff: clamp(
      p.cutoff *
        2 ** (drift + offsets.octaves + cv(p, "Corte", tick, kick, chord) * 3),
      50,
      17000,
    ),
    echo: clamp(
      p.echo + offsets.echo + cv(p, "Eco", tick, kick, chord) * 60,
      0,
      100,
    ),
    tune: clamp(p.tune + cv(p, "Afinación", tick, kick, chord) * 35, -70, 70),
  };
}
function drumHits(p: Patch, kit: Kit, tick: number, output: Voice[]) {
  const clock = cellAt(
    { ...fallback.tracks[3], ...p.garden?.tracks[3], size: kit.size },
    tick,
  );
  const solo = kit.rows.some((r) => r.solo);
  kit.rows.forEach((row, n) => {
    const hit = row.steps[clock];
    if (!hit || row.mute || (solo && !row.solo)) return;
    const bar = Math.floor(tick / 16);
    if ((bar + 1) % hit.every) return;
    const locked = p.growth?.locks[3];
    const phase = p.evolve && !locked ? tick : clock;
    const grow = p.decks?.mix !== "pads" && (p.garden?.tracks[3].mode ?? "Grow") === "Grow" && !locked;
    const chance = hit.chance * (grow ? (p.growth?.density ?? 100) / 100 : 1);
    if (
      !hit.level ||
      !row.volume ||
      roll(locked ? 0 : p.seed, 3, phase, 10 + n) * 100 >= chance
    )
      return;
    for (let i = 0; i < hit.repeat; i++)
      output.push({
        id: 3,
        n,
        v: ((hit.level * row.volume) / 100) * (i ? 0.74 : 1),
        len: 0.9 / hit.repeat,
        at: clamp(
          ((tick % 2) * kit.swing) / 100 + hit.nudge / 100 + i / hit.repeat,
          tick ? -0.25 : 0,
          0.98,
        ),
        tune: row.pitch + hit.pitch,
        decay: hit.tail / 100,
        origin: "kit",
      });
  });
}
// A Take has unsnapped onsets. Emit all changes inside this tick, including more than one.
function takeVoices(
  g: Garden,
  tick: number,
  id: number,
  restart: boolean,
  out: Voice[],
) {
  const tape = g.take!;
  const pos = tick % (tape.bars * 16);
  for (const e of tape.events) {
    if (e.at >= pos + 1) break;
    if (e.at < pos && (!restart || e.at + e.len <= pos)) continue;
    const chord = e.chord;
    const at = Math.max(0, e.at - pos),
      len = e.len - Math.max(0, pos - e.at);
    const tones =
      id === 1
        ? chord.notes
        : id === 2
          ? [chord.bass ?? 36 + chord.root]
          : [Math.min(127, chord.notes.at(-1)! + 12)];
    tones.forEach((n) =>
      out.push({ id, n, at, len, v: chord.velocity ?? 0.8, origin: "take" }),
    );
  }
}
export function plan(
  p: Patch,
  tick: number,
  state: PerformanceState = {},
): Voice[] {
  const g = p.garden ?? fallback;
  const { active, parts, velocity, idle, resume } = state;
  const out: Voice[] = [];
  // Only the newly programmed pad pattern may accompany a focused jam.
  if (p.decks?.mix === "decks") return out;
  if (p.decks?.mix === "pads") {
    if (!idle && p.kit) drumHits(p, p.kit, tick, out);
    return out;
  }
  if (!idle && p.print) {
    const pos = tick % (p.print.bars * 16);
    const events = p.print.events;
    let start = 0,
      end = events.length;
    while (start < end) {
      const mid = (start + end) >>> 1;
      if (events[mid].at < pos) start = mid + 1;
      else end = mid;
    }
    for (let i = start; i < events.length; i++) {
      const e = events[i];
      if (e.at >= pos + 1) break;
      out.push({ ...e, at: e.at - pos, origin: "loop" });
    }
    return out;
  }
  if (idle && (!active || !g.ensemble)) return out;
  const chord = active ?? chordAt(g, tick);
  const base = phrase(p, Math.floor(tick / 2));
  const notes = chord?.notes ?? base.chord;
  const bar = Math.floor(tick / 16);
  const growth = p.growth;
  // Drum triggers precede modulation. Recorded cells retain their pitch and velocity.
  for (const id of [3, 0, 1, 2, 4]) {
    const track = g.tracks[id],
      mode = track.mode;
    if (mode === "Manual" || (idle && (mode === "Loop" || id === 3))) continue;
    const unit = track.division;
    const count = Math.floor(tick / unit);
    const cell = cellAt(track, count);
    const grid = tick % unit === 0;
    const swing = ((count % 2) * (track.swing ?? 0) * unit) / 100;
    const clips = (!idle && grid ? track.cells[cell] : undefined) ?? [];
    for (const hit of clips)
      out.push({
        origin: "loop",
        at: swing,
        id,
        n: id === 3 ? drumKey(hit.n) : hit.n,
        v: hit.v,
        len: unit * hit.len * 0.94,
      });
    if (parts?.[id]?.length || mode === "Loop" || clips.length) continue;
    const restart = !!resume?.has(id);
    if (id === 3 && p.kit) {
      drumHits(p, p.kit, tick, out);
      continue;
    }
    if (
      !active &&
      g.take &&
      g.useTake &&
      mode === "Follow" &&
      id !== 0 &&
      id !== 3
    ) {
      takeVoices(g, tick, id, restart, out);
      continue;
    }
    if (!grid || (!notes.length && id !== 3)) continue;
    const locked = !!growth?.locks[id];
    const memory =
      !!growth &&
      growth.memory > 0 &&
      bar > 0 &&
      bar % 4 === 3 &&
      roll(p.seed, id, Math.floor(bar / 4), 1) < growth.memory / 100;
    const age =
      !p.evolve || locked || memory ? 0 : Math.floor(count / track.size);
    const model =
      age && growth ? { ...p, evolve: true, seed: p.seed + id * 61 } : p;
    // The motif may be 15 steps and the bass 16. Their harmony still turns on
    // a shared bar, independently of each track's phase.
    const generated = phrase(model, age * 8 + (cell % 8), locked ? 0 : bar);
    const shared = locked && !chord ? generated.chord : notes;
    const follow = mode === "Follow";
    const grow = mode === "Grow" && !locked;
    const kick = out.some((e) => e.id === 3 && e.n === 0);
    const chance =
      (grow ? (growth?.density ?? 100) : 100) / 100 +
      cv(p, "Probabilidad", tick, kick, chord);
    const step = age ? tick : cell;
    if (!locked && roll(p.seed, id, step, 2) >= chance) continue;
    const variation = grow && growth ? growth.human / 100 : 0;
    const dynamic =
      1 +
      cv(p, "Velocidad", tick, kick, chord) * 0.7 +
      variation * (roll(p.seed, id, step, 4) - 0.5) * 0.38;
    const at = swing + variation * roll(p.seed, id, step, 3) * 0.13;
    const emit = (n: number, v: number, len: number, delay = 0) =>
      out.push({
        origin: "auto",
        id,
        n: clamp(n, 0, 127),
        v: clamp(v * dynamic, 0, 1),
        at: at + delay,
        len,
      });
    if (id === 3) {
      generated.drums.forEach((on, i) => {
        if (on) emit(i, 1, unit * 0.68);
      });
    } else if (id === 0) {
      const n =
        mode === "Grow" && !chord
          ? generated.lead
          : leadNote(
              track,
              chord ?? {
                notes: shared,
                root: shared[0] % 12,
                name: "",
                strum: 0,
              },
              cell,
              p.steps[cell % 8],
              generated.lead,
              g.arp,
            );
      if (n !== null) {
        const accent =
          growth &&
          grow &&
          roll(p.seed, id, step, 44) < growth.tension / 100 &&
          cell % 4 === 3;
        emit(
          accent && chord ? fit(n + 5, notes) : accent ? n + 12 : n,
          active ? (velocity ?? 0.85) : 0.85,
          unit * 0.74,
        );
      }
    } else if (
      id === 1 &&
      (restart || count % track.size === 0 || tick % 16 === 0)
    ) {
      const len = Math.min(
        16 - (tick % 16),
        (track.size - (count % track.size)) * unit,
      );
      const tones = follow
        ? shared
        : !chord
          ? generated.chord
          : [...new Set(generated.chord.map((n) => fit(n, notes)))];
      tones.forEach((n, j) =>
        emit(
          n,
          0.76,
          len * 0.86,
          j *
            Math.min(
              ((chord?.strum ?? 0.018) * p.bpm) / 15,
              len / tones.length,
            ),
        ),
      );
    } else if (id === 2 && (restart || count % 4 === 0 || tick % 16 === 0)) {
      const n = follow
        ? chord
          ? (chord.bass ?? 36 + chord.root)
          : locked
            ? generated.bass
            : base.bass
        : chord
          ? fit(generated.bass, notes)
          : generated.bass;
      emit(n, 0.84, Math.min(2.65 * unit, 16 - (tick % 16)));
    } else if (id === 4 && (restart || count % 4 === 0)) {
      emit(
        shared[
          follow
            ? shared.length - 1
            : Math.floor(roll(locked ? 0 : p.seed, id, step, 8) * shared.length)
        ] + 12,
        0.64,
        unit * 3.8,
      );
    }
  }
  return out;
}
