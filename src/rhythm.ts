// The kit keeps original samples in the seed. The worklet never needs network access.
import { tr } from "./language";
export const instruments = [
  "Bombo",
  "Caja",
  "Hat",
  "Abierto",
  "Rim",
  "Palma",
  "Tom",
  "Shaker",
];
export const gm = [36, 38, 42, 46, 37, 39, 45, 70];
export const sampleRate = 24000;
export const maxSample = 4;
export type Clip = {
  name: string;
  pcm: string;
  hash: string;
  from: number;
  to: number;
};
export type Strike = {
  level: number;
  chance: number;
  repeat: number;
  nudge: number;
  every: number;
  pitch: number;
  tail: number;
};
export type Row = {
  name: string;
  mute: boolean;
  solo: boolean;
  clip?: Clip;
  pitch: number;
  volume: number;
  steps: Record<number, Strike>;
};
export type Kit = { size: number; swing: number; rows: Row[] };
export function strike(level = 0.8): Strike {
  return {
    level,
    chance: 100,
    repeat: 1,
    nudge: 0,
    every: 1,
    pitch: 0,
    tail: 100,
  };
}
export function kitFrom(masks: number[]): Kit {
  return {
    size: 16,
    swing: 0,
    rows: instruments.map((name, i) => {
      const steps: Row["steps"] = {};
      for (let j = 0; j < 8; j++)
        if (masks[i] & (1 << j)) steps[2 * j] = strike(i === 2 ? 0.7 : 0.92);
      return { name, steps, mute: false, solo: false, pitch: 0, volume: 90 };
    }),
  };
}
export function euclid(size: number, pulses: number, rotation: number) {
  const next: Row["steps"] = {};
  for (let i = 0; i < size; i++)
    if ((i * pulses) % size < pulses)
      next[(i + rotation + size) % size] = strike(i % 4 ? 0.66 : 0.94);
  return next;
}
export function pack(samples: Float32Array) {
  const bytes = new Uint8Array(samples.length * 2),
    data = new DataView(bytes.buffer);
  for (let i = 0; i < samples.length; i++)
    data.setInt16(
      i * 2,
      Math.round(32767 * Math.max(-1, Math.min(1, samples[i]))),
      true,
    );
  let result = "";
  for (let i = 0; i < bytes.length; i += 8192)
    result += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(result);
}
export function unpack(encoded: string) {
  const bytes = atob(encoded);
  const data = new Float32Array(bytes.length / 2);
  for (let i = 0; i < data.length; i++)
    data[i] =
      (((bytes.charCodeAt(2 * i) | (bytes.charCodeAt(2 * i + 1) << 8)) << 16) >>
        16) /
      32767;
  return data;
}
// Compact integrity checksum. No sample or file name leaves the device.
export function digest(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, "0");
}
export async function readClip(file: File): Promise<Clip> {
  if (!file.size || file.size > 12 * 1024 * 1024)
    throw Error(tr("Elige un sonido de hasta 12 MB."));
  const offline = new OfflineAudioContext(1, 1, sampleRate);
  const buffer = await offline.decodeAudioData(await file.arrayBuffer());
  const size = Math.min(buffer.length, sampleRate * maxSample);
  if (size < sampleRate * 0.025)
    throw Error(tr("El sonido debe durar al menos 25 ms."));
  const samples = new Float32Array(size);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const source = buffer.getChannelData(ch);
    for (let i = 0; i < size; i++)
      samples[i] += source[i] / buffer.numberOfChannels;
  }
  const pcm = pack(samples);
  return {
    name: file.name.slice(0, 80),
    pcm,
    hash: digest(pcm),
    from: 0,
    to: size / sampleRate,
  };
}

export const drumKey = (n: number) => (n < 8 ? n : n % 3);
