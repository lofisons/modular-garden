/* Two turntables. A disc is any audio with the part of it that turns and the
   beats that part lasts. In time with the garden, its place depends only on
   the step that is playing, so a render, a jam and the native app agree.
   native/core/src/decks.rs is the same plan. */
import { base64, bankBytes, bankRate, bytesOf, loops, squeeze, unsqueeze } from "./bank";
import { digest, maxSample, pack, sampleRate, type Clip } from "./rhythm";

export const maxDisc = 90;
export const discRate = 32000;
export type Disc = {
  name: string;
  hash: string;
  /** Both sides, one after the other, squeezed (bank.ts), in base64. */
  pcm: string;
  rate: number;
  /** Samples of each side. */
  n: number;
  /** In seconds. */
  from: number;
  to: number;
  beats: number;
};
export type Side = {
  clip?: Disc;
  on: boolean;
  level: number;
  /** In time with the garden. Without it, `speed` is its own, in percent. */
  sync: boolean;
  speed: number;
  /** Below zero it loses the highs, above it the lows. */
  tone: number;
  echo: number;
};
export type Decks = {
  /** Older projects keep their original full mix until a deck is launched. */
  mix?: "decks" | "pads" | "garden";
  /** From -100, all A, to 100, all B. */
  cross: number;
  sides: Side[];
};
export const sideNames = ["A", "B"];
export const side = (): Side => ({
  on: false,
  level: 80,
  sync: true,
  speed: 100,
  tone: 0,
  echo: 0,
});
export const decks = (): Decks => ({ cross: 0, sides: [side(), side()] });
/** The tempo it was played at. */
export const bpmOf = (d: Disc) => (d.beats * 60) / (d.to - d.from);
export const paceOf = (s: Side, bpm: number) =>
  s.sync && s.clip
    ? Math.max(0.1, Math.min(8, bpm / bpmOf(s.clip)))
    : s.speed / 100;
/** Where a disc in time is when a step begins, in seconds. */
export function placeOf(d: Disc, tick: number) {
  const turn = d.beats * 4;
  return d.from + ((tick % turn) / turn) * (d.to - d.from);
}
/** How loud each side is under the crossfader and its own fader. */
export function gainsOf(d: Decks) {
  const lean = ((d.cross / 100 + 1) * Math.PI) / 4;
  return [Math.cos(lean), Math.sin(lean)].map(
    (x, i) => (x * d.sides[i].level * 0.55) / 100,
  );
}
/** The two filters of a side, in hertz. */
export const toneOf = (tone: number) => ({
  high: 18000 * (180 / 18000) ** (Math.max(0, -tone) / 100),
  low: 20 * (5000 / 20) ** (Math.max(0, tone) / 100),
});

/** Where each of the sixteenths of a loop would be cut, for the eight pads. */
export type Sound = { rate: number; sides: Float32Array[] };
export function listen(d: Disc): Sound {
  const bytes = bytesOf(d.pcm),
    each = (d.n + 1) >> 1;
  return {
    rate: d.rate,
    sides: [0, 1].map((ch) => {
      const raw = unsqueeze(bytes, ch * each, d.n);
      return Float32Array.from(raw, (x) => x / 32767);
    }),
  };
}
export function press(
  sound: Sound,
  about: Pick<Disc, "name" | "beats"> & Partial<Pick<Disc, "from" | "to">>,
): Disc {
  const n = sound.sides[0].length,
    each = (n + 1) >> 1,
    bytes = new Uint8Array(each * 2);
  sound.sides.forEach((x, ch) => bytes.set(squeeze(x), ch * each));
  const pcm = base64(bytes),
    end = n / sound.rate;
  return {
    name: about.name.slice(0, 80),
    hash: digest(pcm),
    pcm,
    rate: sound.rate,
    n,
    from: Math.min(about.from ?? 0, end),
    to: Math.min(about.to ?? end, end),
    beats: about.beats,
  };
}
/** One of the loops that come with the instrument. */
export function factoryDisc(name: string): Disc | undefined {
  const loop = loops.find((l) => l.name === name),
    all = bankBytes();
  if (!loop || !all) return undefined;
  const pcm = base64(all.subarray(loop.at, loop.at + 2 * ((loop.n + 1) >> 1)));
  return {
    name,
    hash: digest(pcm),
    pcm,
    rate: bankRate,
    n: loop.n,
    from: 0,
    to: loop.n / bankRate,
    beats: loop.beats,
  };
}

/** How many beats some audio lasts: what its name says, a loop that closes in
    a number of bars, or the pulse that is heard in it. */
export function beatsOf(sound: Sound, name = "", near = 90) {
  const seconds = sound.sides[0].length / sound.rate;
  const said = /(?:^|[^\d])(\d{2,3})\s*bpm/i.exec(name);
  const bpm = said ? Number(said[1]) : seconds > 34 ? pulse(sound) : undefined;
  if (bpm && bpm >= 40 && bpm <= 220) {
    const beats = Math.max(1, Math.round((seconds * bpm) / 60)),
      whole = beats >= 8 && seconds > 34 ? beats - (beats % 4) : beats;
    return { beats: whole, to: Math.min(seconds, (whole * 60) / bpm) };
  }
  let best = 4,
    far = Infinity;
  for (const beats of [1, 2, 4, 8, 16, 32, 64]) {
    const off = Math.abs(Math.log2((beats * 60) / seconds / near));
    if (off < far) {
      far = off;
      best = beats;
    }
  }
  return { beats: best, to: seconds };
}
/** The pulse of a recording, from how its loudness rises. */
export function pulse(sound: Sound) {
  const hop = Math.round(sound.rate / 100),
    x = sound.sides[0],
    size = Math.floor(x.length / hop),
    rise = new Float64Array(size);
  let before = 0;
  for (let i = 0; i < size; i++) {
    let sum = 0;
    for (let j = i * hop; j < (i + 1) * hop; j++) sum += x[j] * x[j];
    const loud = Math.log(1e-5 + sum / hop);
    rise[i] = i ? Math.max(0, loud - before) : 0;
    before = loud;
  }
  let best = 90,
    most = -1;
  for (let bpm = 65; bpm <= 160; bpm += 0.5) {
    let sum = 0;
    // The beat, and the two that follow it.
    for (const [times, weight] of [[1, 1], [2, 0.6], [4, 0.5]]) {
      const lag = (times * 6000) / bpm,
        whole = Math.floor(lag),
        part = lag - whole;
      let s = 0;
      for (let i = whole + 1; i < size; i++)
        s += rise[i] * (rise[i - whole] * (1 - part) + rise[i - whole - 1] * part);
      sum += (weight * s) / Math.max(1, size - whole);
    }
    sum *= Math.exp(-0.5 * (Math.log2(bpm / 100) / 0.7) ** 2);
    if (sum > most) {
      most = sum;
      best = bpm;
    }
  }
  return best;
}

/* The editor. Each tool takes a sound and gives another, and leaves the
   first as it was, so Undo works. */
const within = (d: Disc) =>
  [d.from, d.to].map((t) => Math.max(0, Math.min(d.n, Math.round(t * d.rate))));
export type Tool = "trim" | "loud" | "reverse" | "soft";
export function work(d: Disc, tool: Tool): Disc {
  const sound = listen(d),
    [a, b] = within(d);
  if (tool === "trim")
    return press(
      { rate: d.rate, sides: sound.sides.map((x) => x.slice(a, b)) },
      { name: d.name, beats: d.beats },
    );
  if (tool === "loud") {
    let peak = 0;
    for (const x of sound.sides)
      for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(x[i]));
    if (peak < 1e-4) return d;
    for (const x of sound.sides)
      for (let i = 0; i < x.length; i++)
        x[i] = Math.max(-1, Math.min(1, (x[i] * 0.94) / peak));
  }
  if (tool === "reverse")
    for (const x of sound.sides) x.subarray(a, b).reverse();
  if (tool === "soft") {
    // Ten milliseconds in and out, so the turn does not click.
    const k = Math.min(Math.round(d.rate * 0.01), (b - a) >> 1);
    for (const x of sound.sides)
      for (let i = 0; i < k; i++) {
        x[a + i] *= i / k;
        x[b - 1 - i] *= i / k;
      }
  }
  return press(sound, d);
}
function mono(sound: Sound, a: number, b: number) {
  const n = Math.min(
      Math.floor(((b - a) * sampleRate) / sound.rate),
      sampleRate * maxSample,
    ),
    out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const at = a + (i * sound.rate) / sampleRate,
      j = Math.floor(at),
      f = at - j;
    for (const x of sound.sides)
      out[i] += ((x[j] ?? 0) * (1 - f) + (x[j + 1] ?? 0) * f) / 2;
  }
  // A cut that falls inside a sound ends in a blink instead of a click.
  const k = Math.min(48, n >> 2);
  for (let i = 0; i < k; i++) out[n - 1 - i] *= i / k;
  return out;
}
function sampled(data: Float32Array, name: string): Clip {
  const pcm = pack(data);
  return {
    name: name.slice(0, 80),
    pcm,
    hash: digest(pcm),
    from: 0,
    to: data.length / sampleRate,
  };
}
/** The marked part, for one pad. */
export function toPad(d: Disc): Clip {
  const [a, b] = within(d);
  return sampled(mono(listen(d), a, b), d.name);
}
/** The marked part in equal pieces, one for each pad. */
export function toPads(d: Disc, pieces = 8): Clip[] {
  const sound = listen(d),
    [a, b] = within(d);
  return Array.from({ length: pieces }, (_, i) =>
    sampled(
      mono(
        sound,
        Math.round(a + ((b - a) * i) / pieces),
        Math.round(a + ((b - a) * (i + 1)) / pieces),
      ),
      d.name + " " + (i + 1),
    ),
  );
}
/** Any audio the browser can open, up to a minute and a half of it. */
export async function readDisc(file: File, near: number): Promise<Disc> {
  if (!file.size || file.size > 60 * 1024 * 1024) throw Error("size");
  const context = new OfflineAudioContext(2, 1, discRate),
    buffer = await context.decodeAudioData(await file.arrayBuffer()),
    n = Math.min(buffer.length, maxDisc * discRate);
  if (n < discRate * 0.05) throw Error("short");
  const sound = {
    rate: discRate,
    sides: [0, 1].map((ch) =>
      buffer
        .getChannelData(Math.min(ch, buffer.numberOfChannels - 1))
        .slice(0, n),
    ),
  };
  const name = file.name.replace(/\.[^.]+$/, "");
  return press(sound, { name, ...beatsOf(sound, name, near) });
}
