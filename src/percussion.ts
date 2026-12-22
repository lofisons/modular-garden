import { sampleRate, unpack } from "./rhythm";
import type { Clip } from "./rhythm";

const tails = [0.29, 0.2, 0.076, 0.39, 0.095, 0.23, 0.48, 0.14];
export function drumTime(index: number, tune = 0, decay = 1, clip?: Clip) {
  return clip
    ? Math.max(0.004, (clip.to - clip.from) / 2 ** (tune / 12))
    : tails[index % 8] * decay;
}

// Drums are made here, including noise. A user recording replaces one voice.
export function percussion(c: BaseAudioContext, destination: AudioNode) {
  const noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = noise.getChannelData(0);
  let seed = 43;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    data[i] = seed / 2147483648 - 1;
  }
  const samples = new WeakMap<Clip, AudioBuffer>();
  function decoded(clip: Clip) {
    let buffer = samples.get(clip);
    if (!buffer) {
      const pcm = unpack(clip.pcm);
      buffer = c.createBuffer(1, pcm.length, sampleRate);
      buffer.getChannelData(0).set(pcm);
      samples.set(clip, buffer);
    }
    return buffer;
  }
  return function hit(
    index: number,
    at: number,
    v: number,
    tune = 0,
    decay = 1,
    clip?: Clip,
  ) {
    const id = index % 8;
    const ratio = 2 ** (tune / 12);
    const tail = drumTime(index, tune, decay, clip);
    const level = [0.54, 0.22, 0.082, 0.068, 0.16, 0.17, 0.26, 0.096][id] * v;
    function amp(
      start: number,
      length: number,
      volume: number,
      attack = 0.0015,
    ) {
      const out = c.createGain(),
        a = out.gain;
      a.setValueAtTime(0, start);
      a.linearRampToValueAtTime(Math.max(0.0001, volume), start + attack);
      a.exponentialRampToValueAtTime(0.00006, start + length);
      out.connect(destination);
      return out;
    }
    if (clip) {
      const src = c.createBufferSource(),
        out = c.createGain();
      src.buffer = decoded(clip);
      src.playbackRate.value = ratio;
      const len = tail;
      const a = out.gain;
      a.setValueAtTime(0, at);
      a.linearRampToValueAtTime(0.55 * v, at + 0.001);
      if (decay < 1)
        a.setTargetAtTime(0, at + len * decay * 0.6, len * decay * 0.18);
      else a.setValueAtTime(0.55 * v, at + Math.max(0.001, len - 0.006));
      a.linearRampToValueAtTime(0, at + len);
      src.connect(out).connect(destination);
      src.start(at, clip.from);
      src.stop(at + len);
      return len;
    }
    function sine(from: number, to: number, length: number, vol: number) {
      const osc = c.createOscillator();
      osc.frequency.setValueAtTime(from * ratio, at);
      osc.frequency.exponentialRampToValueAtTime(
        to * ratio,
        at + Math.min(length * 0.7, 0.097),
      );
      osc.connect(amp(at, length, vol));
      osc.start(at);
      osc.stop(at + length);
    }
    function hiss(
      start: number,
      freq: number,
      width: number,
      len: number,
      vol: number,
      high = false,
    ) {
      const src = c.createBufferSource(),
        f = c.createBiquadFilter();
      src.buffer = noise;
      src.playbackRate.value = ratio;
      src.loop = true;
      f.type = high ? "highpass" : "bandpass";
      f.frequency.value = Math.min(17000, freq * ratio);
      f.Q.value = width;
      src.connect(f).connect(amp(start, len, vol, id === 7 ? 0.008 : 0.001));
      src.start(start);
      src.stop(start + len);
    }
    switch (id) {
      case 0:
        sine(143, 45, tail, level);
        break;
      case 1:
        hiss(at, 1800, 0.7, tail, level);
        sine(224, 172, tail * 0.65, level * 0.47);
        break;
      case 2:
      case 3:
        hiss(at, 7200, 0.75, tail, level, true);
        break;
      case 4:
        sine(710, 544, tail, level);
        sine(1510, 1380, tail * 0.6, level * 0.62);
        break;
      case 5:
        for (const d of [0, 0.013, 0.023])
          hiss(at + d, 1320, 0.86, d === 0.023 ? tail : 0.032, level);
        break;
      case 6:
        sine(178, 104, tail, level);
        break;
      case 7:
        hiss(at, 5500, 1.3, tail, level);
        break;
    }
    return tail;
  };
}
