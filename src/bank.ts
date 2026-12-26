/* The factory sounds: played notes, drum kits and loops, in one file of
   compressed audio (IMA ADPCM, four bits a sample). index.json says where each
   one is. native/core/src/bank.rs reads the same two files. */
import index from "./bank/index.json";
import place from "./bank/sounds.bin?url";
import { digest, instruments, type Clip } from "./rhythm";

export type Zone = {
  root: number;
  at: number;
  n: number;
  gain: number;
  /** Where the held part begins. Without it, the sound dies by itself. */
  loop?: number;
};
type Loop = {
  name: string;
  bpm: number;
  beats: number;
  at: number;
  n: number;
  key?: string;
};
export const bankRate = index.rate;
export const kits = index.kits;
export const loops: Loop[] = index.loops;
const zones = new Map<string, Zone[]>(
  index.sounds.map((s) => [s.name, s.zones]),
);
export const zonesOf = (name: string) => zones.get(name);

const steps = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
  50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230,
  253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
  1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327,
  3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442,
  11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794,
  32767,
];
const climb = [-1, -1, -1, -1, 2, 4, 6, 8];
/** Two samples a byte, the low half first. Every stream starts from silence. */
export function squeeze(x: Float32Array) {
  const out = new Uint8Array((x.length + 1) >> 1);
  let guess = 0,
    at = 0;
  for (let i = 0; i < x.length; i++) {
    const step = steps[at];
    let d = Math.round(Math.max(-1, Math.min(1, x[i])) * 32767) - guess,
      code = 0,
      move = step >> 3;
    if (d < 0) {
      code = 8;
      d = -d;
    }
    if (d >= step) {
      code |= 4;
      d -= step;
      move += step;
    }
    if (d >= step >> 1) {
      code |= 2;
      d -= step >> 1;
      move += step >> 1;
    }
    if (d >= step >> 2) {
      code |= 1;
      move += step >> 2;
    }
    guess = Math.max(-32768, Math.min(32767, code & 8 ? guess - move : guess + move));
    at = Math.max(0, Math.min(88, at + climb[code & 7]));
    out[i >> 1] |= code << (4 * (i & 1));
  }
  return out;
}
export function unsqueeze(bytes: Uint8Array, from: number, n: number) {
  const out = new Int16Array(n);
  let guess = 0,
    at = 0;
  for (let i = 0; i < n; i++) {
    const code = (bytes[from + (i >> 1)] >> (4 * (i & 1))) & 15,
      step = steps[at];
    let move = step >> 3;
    if (code & 4) move += step;
    if (code & 2) move += step >> 1;
    if (code & 1) move += step >> 2;
    guess = Math.max(-32768, Math.min(32767, code & 8 ? guess - move : guess + move));
    at = Math.max(0, Math.min(88, at + climb[code & 7]));
    out[i] = guess;
  }
  return out;
}
export function base64(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8190)
    text += btoa(String.fromCharCode(...bytes.subarray(i, i + 8190)));
  return text;
}
export function bytesOf(text: string) {
  const raw = atob(text),
    out = new Uint8Array(raw.length);
  for (let i = 0; i < out.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

let bytes: Uint8Array | undefined, loading: Promise<void> | undefined;
/** Called once at the start and before a file is written. */
export function loadBank() {
  return (loading ??= (async () => {
    const answer = await fetch(place);
    if (!answer.ok) throw Error("sounds.bin " + answer.status);
    fillBank(new Uint8Array(await answer.arrayBuffer()));
  })().catch((e) => {
    loading = undefined;
    throw e;
  }));
}
export function fillBank(all: Uint8Array) {
  bytes = all;
}
export const bankBytes = () => bytes;

const made = new Map<Zone, AudioBuffer>();
/** The recorded note nearest to this one, ready to be played at any pitch. */
export function recorded(name: string, pitch: number) {
  const all = zones.get(name);
  if (!all || !bytes) return undefined;
  const zone = all.reduce((a, b) =>
    Math.abs(b.root - pitch) < Math.abs(a.root - pitch) ? b : a,
  );
  let buffer = made.get(zone);
  if (!buffer) {
    buffer = new AudioBuffer({ length: zone.n, sampleRate: bankRate });
    const data = buffer.getChannelData(0),
      raw = unsqueeze(bytes, zone.at, zone.n);
    for (let i = 0; i < data.length; i++) data[i] = raw[i] / 32767;
    made.set(zone, buffer);
  }
  return { zone, buffer };
}

/** The eight sounds of a kit, as samples that travel inside the garden. */
export function kitClips(name: string): Clip[] {
  const kit = kits.find((k) => k.name === name);
  if (!kit || !bytes) return [];
  return kit.rows.map((row, i) => {
    const raw = unsqueeze(bytes!, row.at, row.n),
      data = new DataView(new ArrayBuffer(raw.length * 2));
    // As pack() writes them: from -32767 to 32767.
    raw.forEach((x, j) => data.setInt16(j * 2, Math.max(-32767, x), true));
    const pcm = base64(new Uint8Array(data.buffer));
    return {
      name: name + " · " + instruments[i],
      pcm,
      hash: digest(pcm),
      from: 0,
      to: row.n / bankRate,
    };
  });
}
