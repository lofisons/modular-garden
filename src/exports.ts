import { tr } from "./language";
import { rack, waveMix } from "./engine";
import {
  type Scene,
  duration,
  renderable,
  sceneBars,
} from "./project";
import { loadBank, zonesOf } from "./bank";
import { audible, type Patch } from "./music";
import { plan, type Voice } from "./score";
import { VoiceBudget } from "./polyphony";
import { names } from "./roots";
import { gm } from "./rhythm";

const text = (x: string) => Array.from(new TextEncoder().encode(x));
const be16 = (x: number) => [(x >>> 8) & 255, x & 255];
const be32 = (x: number) => [...be16(x >>> 16), ...be16(x)];
function vlq(n: number) {
  const result = [n & 127];
  while ((n >>>= 7) > 0) result.unshift((n & 127) | 128);
  return result;
}
type Message = { tick: number; bytes: number[]; priority: number };
const meta = (kind: number, body: number[]) => [
  255,
  kind,
  ...vlq(body.length),
  ...body,
];

export function walk(
  scenes: Scene[],
  callback: (p: Patch, tick: number, offset: number, time: number) => void,
) {
  let offset = 0,
    time = 0;
  for (const scene of scenes) {
    const { patch, bars, repeats } = scene;
    for (let i = 0; i < repeats; i++) {
      for (let t = 0; t < bars * 16; t++)
        callback(patch, t, offset + t, time + (t * 15) / patch.bpm);
      offset += bars * 16;
      time += (240 * bars) / patch.bpm;
    }
  }
}
// Type 1 Standard MIDI. One conductor and five independent tracks, with drums on channel 10.
export function midi(scenes: Scene[]) {
  const ppq = 480,
    step = ppq / 4;
  const channels = [0, 1, 2, 9, 3];
  const tracks: Message[][] = ["Modular Garden", ...names].map((name) => [
    { tick: 0, bytes: meta(3, text(name)), priority: -1 },
  ]);
  const tempo = tracks[0];
  tempo.push({ tick: 0, bytes: meta(0x58, [4, 2, 24, 8]), priority: 0 });
  let tick = 0;
  for (const scene of scenes) {
    const us = Math.round(60e6 / scene.patch.bpm);
    tempo.push(
      { tick, bytes: meta(6, text(scene.title)), priority: 0 },
      { tick, bytes: meta(0x51, be32(us).slice(1)), priority: 0 },
    );
    tick += sceneBars(scene) * 4 * ppq;
  }
  const notes: { at: number; end: number; id: number; n: number; v: number }[] =
    [];
  walk(scenes, (p, t, offset) => {
    for (const e of plan(p, t)) {
      if (!e.v || !p.volume || !audible(p, e.id)) continue;
      if (notes.length >= 200000)
        throw Error(tr("Selecciona menos escenas para MIDI."));
      const at = Math.max(0, Math.round((offset + e.at) * step));
      if (at >= tick) continue;
      const end = Math.min(
        tick,
        Math.max(at + 1, Math.round((offset + e.at + e.len) * step)),
      );
      notes.push({
        at,
        end,
        id: e.id,
        n: e.id === 3 ? gm[e.n % 8] : e.n,
        v: Math.max(1, Math.min(127, Math.round(e.v * 127))),
      });
    }
  });
  // A swung event may follow a strike scheduled by the next tick. For each
  // channel/pitch order by *sounding* time, merge unisons, release before reattack.
  notes.sort((a, b) => a.id - b.id || a.n - b.n || a.at - b.at);
  for (let i = 0; i < notes.length; i++) {
    const e = notes[i],
      ch = channels[e.id];
    let next = notes[i + 1];
    while (next && next.id === e.id && next.n === e.n && next.at === e.at) {
      e.v = Math.max(e.v, next.v);
      e.end = Math.max(e.end, next.end);
      next = notes[++i + 1];
    }
    const end =
      next && next.id === e.id && next.n === e.n
        ? Math.min(e.end, next.at)
        : e.end;
    tracks[e.id + 1].push(
      { tick: e.at, bytes: [144 | ch, e.n, e.v], priority: 1 },
      { tick: end, bytes: [128 | ch, e.n, 0], priority: 0 },
    );
  }
  const blocks = [
    new Uint8Array([
      ...text("MThd"),
      ...be32(6),
      ...be16(1),
      ...be16(tracks.length),
      ...be16(ppq),
    ]),
  ];
  for (const msgs of tracks) {
    msgs.push({ tick, bytes: [255, 47, 0], priority: 2 });
    msgs.sort((a, b) => a.tick - b.tick || a.priority - b.priority);
    let prev = 0;
    const data: number[] = [];
    for (const msg of msgs) {
      data.push(...vlq(msg.tick - prev), ...msg.bytes);
      prev = msg.tick;
    }
    blocks.push(
      new Uint8Array([...text("MTrk"), ...be32(data.length)]),
      new Uint8Array(data),
    );
  }
  return new Blob(blocks, { type: "audio/midi" });
}

export async function render(
  scenes: Scene[],
  track?: number,
  normalize = false,
) {
  const seconds = duration(scenes),
    rate = 44100;
  if (!scenes.length || seconds > 480)
    throw Error(tr("Exporta un bloque de hasta 8 minutos."));
  const parts =
    track === undefined
      ? scenes
      : scenes.map((s) => ({ ...s, patch: renderable(s.patch, track) }));
  if (scenes.some((s) => s.patch.timbres?.some((t) => zonesOf(t))))
    await loadBank();
  // Check the entire selection before allocating the mix or any oscillators.
  const budget = new VoiceBudget();
  const frames: Voice[][] = [];
  let voices = 0;
  walk(parts, (patch, tick, _, time) => {
    const events = plan(patch, tick);
    voices += events.length;
    if (voices > 48000)
      throw Error(tr("El pasaje es muy denso. Elige menos compases."));
    frames.push(events);
    budget.begin(time);
    for (const e of events) {
      if (!audible(patch, e.id) || !e.v) continue;
      if (!budget.reserve(patch, e, time))
        throw Error(
          tr("Demasiadas voces a la vez. Acorta las notas o baja Release."),
        );
    }
  });
  const context = new OfflineAudioContext(
    2,
    Math.ceil((seconds + 2.5) * rate),
    rate,
  );
  const engine = rack(context, parts[0].patch);
  let previous = parts[0].patch;
  walk(parts, (patch, tick, offset, time) => {
    if (patch !== previous) {
      engine.update(patch, false, time + 0.015);
      previous = patch;
    }
    engine.schedule(tick, time + 0.015, false, frames[offset]);
  });
  engine.master.gain.setTargetAtTime(0, seconds + 0.75, 0.26);
  const buffer = await context.startRendering();
  return waveMix(buffer, normalize && track === undefined);
}

// Uncompressed ZIP, one file at a time to bound the working set on mobile.
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let x = i;
  for (let b = 0; b < 8; b++) x = x & 1 ? 0xedb88320 ^ (x >>> 1) : x >>> 1;
  return x;
});
async function checksum(file: Blob) {
  let crc = -1;
  const stream = file.stream().getReader();
  for (;;) {
    const { done, value } = await stream.read();
    if (done) break;
    for (let i = 0; i < value.length; i++)
      crc = (crc >>> 8) ^ crcTable[(crc ^ value[i]) & 255];
  }
  return (crc ^ -1) >>> 0;
}
export async function archive(files: { name: string; data: Blob }[]) {
  const entries: BlobPart[] = [],
    index: BlobPart[] = [];
  let offset = 0,
    size = 0;
  const word = (n: number) => be16(n).reverse(),
    long = (n: number) => be32(n).reverse();
  for (const { name, data } of files) {
    const label = text(name);
    const common = [
      ...word(20),
      ...word(2048),
      0,
      0,
      0,
      0,
      ...word(33),
      ...long(await checksum(data)),
      ...long(data.size),
      ...long(data.size),
      ...word(label.length),
      0,
      0,
    ];
    const header = new Uint8Array([80, 75, 3, 4, ...common, ...label]);
    const row = new Uint8Array([
      80,
      75,
      1,
      2,
      ...word(20),
      ...common,
      ...Array(10).fill(0),
      ...long(offset),
      ...label,
    ]);
    entries.push(header, data);
    index.push(row);
    size += row.length;
    offset += header.length + data.size;
  }
  return new Blob(
    [
      ...entries,
      ...index,
      new Uint8Array([
        80,
        75,
        5,
        6,
        0,
        0,
        0,
        0,
        ...word(files.length),
        ...word(files.length),
        ...long(size),
        ...long(offset),
        0,
        0,
      ]),
    ],
    { type: "application/zip" },
  );
}
export async function stems(scenes: Scene[], progress: (s: string) => void) {
  if (duration(scenes) > 240)
    throw Error(tr("Elige un bloque de hasta cuatro minutos para separar pistas."));
  const files = [];
  const notes: string[] = [];
  const parts = scenes.some((s) => s.patch.decks?.sides.some((d) => d.clip))
    ? [...names, "Platos"]
    : names;
  for (const [id, name] of parts.entries()) {
    progress(name + " · " + (id + 1) + "/" + parts.length);
    const { blob, reduction } = await render(scenes, id);
    files.push({ name: id + 1 + "-" + name + ".wav", data: blob });
    notes.push(name + " · " + (-reduction).toFixed(2) + " dB");
  }
  files.push({
    name: "Notas.txt",
    data: new Blob([
      "Pistas aisladas desde el mismo origen con sus efectos y limitador. Ajuste de pico por archivo\n" +
        notes.join("\n"),
    ]),
  });
  files.push({ name: "Garden.mid", data: midi(scenes) });
  return archive(files);
}
