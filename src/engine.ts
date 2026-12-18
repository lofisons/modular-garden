import { leadNote, sustained, fit } from "./harmony";
import { empty, gainFor, chordAt, type Chord, type Garden } from "./roots";
export const waves = ["sine", "triangle", "sawtooth", "square"] as const;
export const notes = [
  "C",
  "C♯",
  "D",
  "D♯",
  "E",
  "F",
  "F♯",
  "G",
  "G♯",
  "A",
  "A♯",
  "B",
];
export const note = (pitch: number) =>
  notes[pitch % 12] + (Math.floor(pitch / 12) - 1);
export const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
export const scales = {
  Menor: [0, 2, 3, 5, 7, 8, 10],
  Mayor: [0, 2, 4, 5, 7, 9, 11],
  Dórica: [0, 2, 3, 5, 7, 9, 10],
  Pentatónica: [0, 3, 5, 7, 10],
};
export const sources = ["VCO A", "VCO B", "SUB", "BEAT"];
export const inputs = ["FILTRO", "ECO", "SALA", "DIRECTO"];
export const defaults = {
  bpm: 78,
  root: 2,
  scale: "Menor" as keyof typeof scales,
  seed: 36,
  levels: [65, 41, 55, 44],
  wave: [1, 0],
  tune: 6,
  cutoff: 1600,
  q: 2.2,
  echo: 46,
  room: 52,
  volume: 72,
  env: { attack: 0.09, decay: 0.38, sustain: 0.45, release: 0.42 },
  routes: [0, 2, 3, 1],
  steps: [0, 4, 7, -1, 2, 6, 4, 1],
  evolve: true,
  drums: [0b00010001, 0b01000100, 0b10101010],
};
export type Patch = typeof defaults & { garden?: Garden };
export const presets = [
  { name: "Jardín de lluvia", patch: defaults },
  {
    name: "Neón de madrugada",
    patch: {
      ...defaults,
      root: 5,
      bpm: 94,
      scale: "Dórica",
      seed: 129,
      levels: [46, 27, 61, 62],
      wave: [2, 1],
      cutoff: 740,
      q: 4.1,
      steps: [0, 0, 3, 7, 4, -1, 2, 3],
      routes: [0, 1, 2, 3],
      env: { attack: 0.02, decay: 0.21, sustain: 0.3, release: 0.22 },
    },
  },
  {
    name: "Nubes de papel",
    patch: {
      ...defaults,
      bpm: 62,
      root: 0,
      scale: "Mayor",
      seed: 45,
      steps: [7, -1, 2, 6, 4, 9, -1, 3],
      levels: [58, 53, 35, 0],
      routes: [2, 1, 0, 3],
      echo: 70,
      room: 86,
      env: { attack: 0.42, decay: 0.62, sustain: 0.64, release: 0.89 },
    },
  },
  {
    name: "Tren de regreso",
    patch: {
      ...defaults,
      bpm: 85,
      scale: "Pentatónica",
      root: 7,
      seed: 2,
      wave: [0, 1],
      steps: [0, 3, 2, -1, 4, 6, 3, 1],
      levels: [66, 38, 54, 51],
      routes: [1, 0, 2, 3],
    },
  },
] satisfies { name: string; patch: Patch }[];
// One plug per jack. Switching occupied inputs trades the two leads.
export function route(current: number[], source: number, dest: number) {
  const next = current.slice(),
    other = next.indexOf(dest);
  if (other >= 0) next[other] = current[source];
  next[source] = current[source] === dest ? -1 : dest;
  return next;
}
export function random(seed: number) {
  let x = Math.imul(seed ^ 0x45d9f3b, 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
export function phrase(p: Patch, i: number) {
  const step = i % 8,
    bar = Math.floor(i / 8),
    scale = scales[p.scale],
    degree = p.steps[step];
  const shift = p.evolve
    ? [0, 3, 5, 4, 0, 5, 2, 4][Math.floor(bar / 2) % 8]
    : 0;
  const pitch = (d: number) =>
    48 +
    p.root +
    scale[(d + shift) % scale.length] +
    12 * Math.floor((d + shift) / scale.length);
  const variation = p.evolve && bar > 0 && random(i + p.seed) < 0.28 ? 2 : 0;
  return {
    step,
    lead: degree < 0 ? null : pitch(degree + variation),
    bass: pitch(0) - 12,
    chord: [0, 2, 4, 6].map(pitch),
    drums: p.drums.map((mask) => !!(mask & (1 << step))),
  };
}
function param(x: AudioParam, value: number, t: number) {
  x.setTargetAtTime(value, t, 0.016);
}
export function rack(c: BaseAudioContext, p: Patch) {
  const gain = (value: number) => {
    const n = c.createGain();
    n.gain.value = value;
    return n;
  };
  const master = gain(0.65),
    limiter = c.createDynamicsCompressor(),
    scope = c.createAnalyser();
  limiter.threshold.value = -15;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  scope.fftSize = 2048;
  master.connect(limiter).connect(scope).connect(c.destination);
  const bus = Array.from({ length: 5 }, () => gain(1));
  const pan = bus.map((b) => {
    const node = c.createStereoPanner();
    b.connect(node);
    return node;
  });
  const fallback = empty();
  const filter = c.createBiquadFilter(),
    delay = c.createDelay(2),
    feedback = gain(0.32),
    hall = c.createConvolver();
  const echo = gain(0.5),
    room = gain(0.55),
    echoMix = gain(1),
    roomMix = gain(1);
  const impulse = c.createBuffer(2, c.sampleRate * 2, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < data.length; i++)
      data[i] = (random(i + ch * 137933) * 2 - 1) * (1 - i / data.length) ** 3;
  }
  hall.buffer = impulse;
  const dry = gain(0.85);
  dry.connect(master);
  filter.connect(master);
  echoMix.connect(dry);
  echoMix.connect(delay).connect(feedback).connect(delay);
  delay.connect(echo).connect(master);
  roomMix.connect(dry);
  roomMix.connect(hall).connect(room).connect(master);
  const destinations = [filter, echoMix, roomMix, dry];
  const sends = pan.map((b) =>
    destinations.map((dest) => {
      const send = gain(0);
      b.connect(send).connect(dest);
      return send;
    }),
  );
  const noise = c.createBuffer(1, c.sampleRate * 0.3, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = random(i * 13) * 2 - 1;
  const voices = new Map<OscillatorNode, number>();
  const held = new Map<number, (() => void)[]>();
  function update(next: Patch, initial = false) {
    p = next;
    const now = c.currentTime;
    const set = (x: AudioParam, value: number) => {
      if (initial) x.value = value;
      else param(x, value, now);
    };
    set(filter.frequency, p.cutoff);
    set(filter.Q, p.q);
    set(delay.delayTime, 45 / p.bpm);
    set(echo.gain, p.echo * 0.009);
    set(room.gain, p.room * 0.018);
    set(master.gain, p.volume * 0.011);
    bus.forEach((b, i) => {
      const g = p.garden ?? fallback;
      set(pan[i].pan, g.tracks[i].pan / 100);
      set(b.gain, (gainFor(g, i) * (p.levels[i] ?? 46)) / 100);
      sends[i].forEach((s, j) =>
        set(s.gain, (i === 4 ? 2 : p.routes[i]) === j ? 1 : 0),
      );
    });
    for (const [osc, id] of voices) {
      osc.type = waves[p.wave[id]];
      if (id === 1) set(osc.detune, p.tune);
    }
  }
  update(p, true);
  function voice(
    id: number,
    pitch: number,
    at: number,
    vol: number,
    duration?: number,
  ) {
    const osc = c.createOscillator(),
      out = gain(0);
    osc.frequency.value = hz(pitch);
    osc.type = id >= 2 ? "sine" : waves[p.wave[id]];
    if (id === 4) osc.detune.value = -9;
    if (id === 1) osc.detune.value = p.tune;
    if (id < 2) voices.set(osc, id);
    osc.connect(out).connect(bus[id]);
    osc.onended = () => {
      voices.delete(osc);
      osc.disconnect();
      out.disconnect();
    };
    const env =
        id === 4
          ? { attack: 0.65, decay: 0.38, sustain: 0.7, release: 0.96 }
          : p.env,
      attack = 0.006 + env.attack ** 2 * 0.95,
      decay = 0.01 + env.decay ** 2 * 0.55,
      release = 0.05 + env.release ** 2 * 2.3;
    const a = out.gain;
    a.setValueAtTime(0, at);
    a.linearRampToValueAtTime(vol, at + attack);
    a.setTargetAtTime(vol * env.sustain, at + attack, decay);
    osc.start(at);
    function off(time: number) {
      if (time <= at) {
        a.cancelScheduledValues(at);
        a.setValueAtTime(0, at);
        osc.stop(at);
        return;
      }
      const age = Math.max(0, time - at);
      const level =
        vol *
        (age < attack
          ? age / attack
          : env.sustain +
            (1 - env.sustain) * Math.exp(-(age - attack) / decay));
      a.cancelScheduledValues(time);
      if (age < attack) a.linearRampToValueAtTime(level, time);
      else a.setValueAtTime(level, time);
      a.setTargetAtTime(0, time, release / 5);
      osc.stop(time + release * 1.5);
    }
    if (duration !== undefined) off(at + Math.max(attack + 0.01, duration));
    return () => off(c.currentTime);
  }
  function drum(id: number, at: number) {
    const a = gain(0.001),
      vol = [0.59, 0.19, 0.068][id],
      len = [0.29, 0.2, 0.076][id];
    a.connect(bus[3]);
    a.gain.setValueAtTime(vol, at);
    a.gain.exponentialRampToValueAtTime(0.0001, at + len);
    if (id === 0) {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(143, at);
      o.frequency.exponentialRampToValueAtTime(45, at + 0.097);
      o.connect(a);
      o.start(at);
      o.stop(at + len);
    } else {
      const n = c.createBufferSource(),
        f = c.createBiquadFilter();
      n.buffer = noise;
      f.type = id === 1 ? "bandpass" : "highpass";
      f.frequency.value = id === 1 ? 1800 : 7200;
      n.connect(f).connect(a);
      n.start(at);
      n.stop(at + len);
    }
  }
  function sound(
    id: number,
    n: number,
    v: number,
    at: number,
    duration?: number,
  ) {
    if (id === 3) {
      drum(n % 3, at);
      return () => {};
    }
    return voice(id, n, at, [0.26, 0.15, 0.38, 0, 0.13][id] * v, duration);
  }
  let lastPreview: (() => void)[] = [];
  function preview(chord: Chord) {
    lastPreview.forEach((stop) => stop());
    const now = c.currentTime;
    lastPreview = chord.notes.map((n, j) =>
      sound(1, n, 0.9, now + j * chord.strum),
    );
    const current = lastPreview;
    setTimeout(() => {
      if (lastPreview === current && c.state !== "closed") {
        current.forEach((stop) => stop());
        lastPreview = [];
      }
    }, 1150);
  }
  const sounding = new Map<number, () => void>();
  let active: Chord | undefined;
  let liveParts: number[][] = [];
  let intensity = 0.9;
  const resume = new Set<number>();
  const pending = new Map<
    () => void,
    { end: number; id: number; at: number; n: number }
  >();
  function cancelAuto(id: number) {
    for (const [stop, event] of pending)
      if (event.id === id) {
        if (event.end > c.currentTime) stop();
        pending.delete(stop);
      }
  }
  function auto(
    id: number,
    n: number,
    v: number,
    at: number,
    duration: number,
  ) {
    const off = sound(id, n, v, at, duration);
    if (c instanceof AudioContext)
      pending.set(off, { id, at, n, end: at + duration });
  }
  function perform(
    chord?: Chord,
    bass?: number,
    velocity = 0.9,
    garden: Garden = p.garden ?? fallback,
  ) {
    const previous = active;
    active = chord;
    intensity = velocity;
    const parts = chord ? sustained(garden, chord, bass) : [];
    for (const id of [0, 1, 2, 4]) {
      if (previous || chord) {
        cancelAuto(id);
        if (id !== 0) resume.add(id);
      }
    }
    liveParts = parts;
    const wanted = new Set(
      parts.flatMap((notes, id) => notes.map((n) => id * 256 + n)),
    );
    for (const [key, off] of sounding) {
      if (!wanted.has(key)) {
        off();
        sounding.delete(key);
      }
    }
    for (const key of wanted) {
      if (!sounding.has(key))
        sounding.set(
          key,
          sound(Math.floor(key / 256), key % 256, velocity, c.currentTime),
        );
    }
  }
  function schedule(tick: number, at: number, idle = false) {
    for (const [off, event] of pending)
      if (event.end <= c.currentTime) pending.delete(off);
    if (idle && !active) return;
    const g = p.garden ?? fallback,
      seconds = 15 / p.bpm;
    const chord = active ?? chordAt(g, tick);
    const base = phrase(p, Math.floor(tick / 2));
    g.tracks.forEach((track, id) => {
      if (idle && (!g.ensemble || id === 3 || track.mode === "Loop")) return;
      if (track.mode === "Manual" || tick % track.division) return;
      const restart = resume.delete(id);
      const count = tick / track.division,
        cell = count % track.size,
        unit = seconds * track.division;
      const clips = track.cells[cell] ?? [];
      if (!idle)
        for (const hit of clips)
          sound(id, hit.n, hit.v, at, unit * hit.len * 0.94);
      if (
        liveParts[id]?.length ||
        track.mode === "Loop" ||
        (!idle && clips.length)
      )
        return;
      const generated = phrase(
        p,
        Math.floor(count / track.size) * 8 + (cell % 8),
      );
      const notes = chord?.notes ?? base.chord;
      const follow = track.mode === "Follow";
      if (!notes.length && id !== 3) return;
      if (id === 0) {
        const degree = p.steps[cell % 8];
        const n =
          track.mode === "Grow" && !chord
            ? generated.lead
            : leadNote(
                track,
                chord ?? {
                  notes: base.chord,
                  root: base.bass % 12,
                  name: "",
                  strum: 0,
                },
                count,
                degree,
                generated.lead,
                g.arp,
              );
        if (n !== null) auto(id, n, active ? intensity : 0.85, at, unit * 0.74);
      } else if (id === 1) {
        const span = Math.min(16, track.size * track.division);
        if (restart || cell === 0 || tick % 16 === 0) {
          const len = Math.min(
            span,
            16 - (tick % 16),
            (track.size - cell) * track.division,
          );
          const tones = follow
            ? notes
            : !chord
              ? generated.chord
              : [...new Set(generated.chord.map((n) => fit(n, notes)))];
          tones.forEach((n, j) =>
            auto(
              id,
              n,
              0.76,
              at +
                j *
                  Math.min(
                    chord?.strum ?? 0.018,
                    (seconds * len) / tones.length,
                  ),
              seconds * len * 0.86,
            ),
          );
        }
      } else if (id === 2 && (restart || cell % 4 === 0 || tick % 16 === 0)) {
        auto(
          id,
          follow
            ? chord
              ? 36 + chord.root
              : base.bass
            : chord
              ? fit(generated.bass, notes)
              : generated.bass,
          0.84,
          at,
          Math.min(2.65 * unit, (16 - (tick % 16)) * seconds),
        );
      } else if (id === 3) {
        generated.drums.forEach((on, j) => {
          if (on) drum(j, at);
        });
      } else if (id === 4 && (restart || cell % 4 === 0)) {
        auto(
          id,
          notes[
            follow
              ? notes.length - 1
              : Math.floor(random(count + p.seed) * notes.length)
          ] + 12,
          0.64,
          at,
          unit * 3.8,
        );
      }
    });
  }
  function monitorParts() {
    const parts = Array.from({ length: 5 }, (_, id) => [
      ...(liveParts[id] ?? []),
    ]);
    for (const { id, n, at, end } of pending.values())
      if (at <= c.currentTime && c.currentTime < end) parts[id].push(n);
    return parts;
  }
  function release(n: number) {
    held.get(n)?.forEach((stop) => stop());
    held.delete(n);
  }
  function play(n: number, v: number, id = 0) {
    release(n);
    held.set(n, [sound(id, n, v, c.currentTime)]);
  }
  function releaseAll() {
    for (const n of held.keys()) release(n);
  }
  return {
    scope,
    update,
    schedule,
    play,
    release,
    releaseAll,
    perform,
    monitorParts,
    preview,
    master,
  };
}
export type Rack = ReturnType<typeof rack>;
export async function bounce(p: Patch, bars = 8) {
  const rate = 44100,
    duration = (bars * 240) / p.bpm;
  const c = new OfflineAudioContext(
    2,
    Math.ceil(rate * (duration + 2.5)),
    rate,
  );
  const engine = rack(c, p);
  for (let i = 0; i < bars * 16; i++)
    engine.schedule(i, 0.015 + (i * 15) / p.bpm);
  engine.master.gain.setTargetAtTime(0, duration + 0.75, 0.26);
  return c.startRendering();
}
export function wav(buf: AudioBuffer) {
  const data = new ArrayBuffer(44 + buf.length * 4),
    view = new DataView(data);
  const tag = (at: number, text: string) =>
    [...text].forEach((s, i) => view.setUint8(at + i, s.charCodeAt(0)));
  const int = (at: number, v: number) => view.setUint32(at, v, true);
  tag(0, "RIFF");
  int(4, data.byteLength - 8);
  tag(8, "WAVEfmt ");
  int(16, 16);
  int(20, 0x20001);
  int(24, buf.sampleRate);
  int(28, buf.sampleRate * 4);
  int(32, 0x100004);
  tag(36, "data");
  int(40, data.byteLength - 44);
  for (let ch = 0; ch < 2; ch++) {
    const samples = buf.getChannelData(ch);
    for (let i = 0; i < buf.length; i++)
      view.setInt16(
        44 + i * 4 + ch * 2,
        Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767),
        true,
      );
  }
  return new Blob([data], { type: "audio/wav" });
}
