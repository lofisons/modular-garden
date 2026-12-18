import { type Chord, type Garden, type Track } from "./roots";

export const modesFor = (id: number): Track["mode"][] =>
  id === 0
    ? ["Manual", "Loop", "Follow", "Grow", "Arp"]
    : ["Manual", "Loop", "Follow", "Grow"];
export function follows(track: Track) {
  return track.mode !== "Manual" && track.mode !== "Loop";
}
export function arpeggio(
  notes: number[],
  step: number,
  direction: Garden["arp"],
) {
  const n = notes.length;
  if (!n) return undefined;
  const period = Math.max(1, 2 * n - 2);
  const i =
    direction === "↓"
      ? n - 1 - (step % n)
      : direction === "↕"
        ? Math.min(step % period, period - (step % period))
        : step % n;
  return notes[i];
}
// Nearest note in any octave of the played chord, preserving the generated contour.
export function fit(pitch: number, notes: number[]) {
  let best = 0,
    distance = Infinity;
  for (const tone of notes) {
    const candidate = tone + 12 * Math.round((pitch - tone) / 12);
    if (Math.abs(pitch - candidate) < distance) {
      best = candidate;
      distance = Math.abs(pitch - candidate);
    }
  }
  return best;
}
export function leadNote(
  track: Track,
  chord: Chord,
  step: number,
  degree: number,
  generated: number | null,
  direction: Garden["arp"],
) {
  const notes = chord.notes;
  if (!notes.length || !follows(track)) return null;
  if (track.mode === "Arp") return arpeggio(notes, step, direction) ?? null;
  if (track.mode === "Grow")
    return generated === null ? null : fit(generated, notes);
  if (degree < 0) return null;
  const n = notes[degree % notes.length];
  return n + (degree >= notes.length && n < 72 ? 12 : 0);
}
export function sustained(g: Garden, chord: Chord, bass?: number) {
  const parts: number[][] = [[], [], [], [], []];
  if (!chord.notes.length) return parts;
  if (!g.ensemble || g.tracks[1].mode === "Follow") parts[1] = chord.notes;
  if (g.ensemble ? g.tracks[2].mode === "Follow" : bass !== undefined)
    parts[2] = [bass ?? 36 + chord.root];
  if (g.ensemble && g.tracks[4].mode === "Follow")
    parts[4] = [chord.notes.at(-1)! + 12];
  return parts;
}
