// The name of what is held, whichever of its notes is the lowest.
import { pitchName } from "../core/harmony.ts";
const KNOWN: [string, string][] = [["", "0,4,7"], ["m", "0,3,7"], ["maj7", "0,4,7,11"], ["m7", "0,3,7,10"], ["7", "0,4,7,10"], ["maj9", "0,2,4,7,11"], ["m9", "0,2,3,7,10"], ["9", "0,2,4,7,10"], ["sus4", "0,5,7"], ["sus2", "0,2,7"], ["add9", "0,2,4,7"], ["m(add9)", "0,2,3,7"], ["6", "0,4,7,9"], ["m6", "0,3,7,9"], ["6/9", "0,2,4,7,9"], ["dim", "0,3,6"], ["m7♭5", "0,3,6,10"], ["aug", "0,4,8"], ["7sus4", "0,5,7,10"], ["m11", "0,2,3,5,7,10"], ["maj7", "0,4,11"], ["m7", "0,3,10"], ["7", "0,4,10"], ["5", "0,7"]];
const SHAPES = new Map(KNOWN.map(([n, s]) => [s, n]));
export function chordName(pitches: readonly number[]): string {
  if (!pitches.length) return "";
  const set = [...new Set(pitches.map((p) => p % 12))], low = Math.min(...pitches) % 12;
  for (const root of [low, ...set.filter((p) => p !== low)]) { const n = SHAPES.get(set.map((p) => (p - root + 12) % 12).sort((a, b) => a - b).join()); if (n != null) return pitchName(root) + n + (root === low ? "" : "/" + pitchName(low)); }
  return pitchName(low);
}
