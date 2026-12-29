import { locate, samplesPerStep, type Point } from "./motion";
import { recorded } from "./bank";
import { platters } from "./platters";
import { haste, voicesFor } from "./instruments";
import { pcmBlock, waveHeader } from "./harvest";
import { VoiceBudget, releaseTime } from "./polyphony";
import { plan, modulation, type Voice } from "./score";
import { percussion } from "./percussion";
export type Played = {
  id: number;
  n: number;
  v: number;
  at: number;
  end: number;
  tune?: number;
  decay?: number;
  audible: boolean;
};
export * from "./music";
import { audible, focused, waves, random, hz, type Patch } from "./music";
import { sustained } from "./harmony";
import { empty, gainFor, type Chord, type Garden } from "./roots";
function param(x: AudioParam, value: number, t: number) {
  x.setTargetAtTime(value, t, 0.016);
}
export function rack(
  c: BaseAudioContext,
  p: Patch,
  emit?: (event: Played) => void,
  overload?: () => void,
) {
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
  const shapeVoice = voicesFor(c);
  const drum = percussion(c, bus[3]);
  const discs = platters(c, dry, delay);
  const detune = c.createConstantSource();
  detune.start();
  const realtime = c instanceof AudioContext;
  const budget = new VoiceBudget();
  let warned = -Infinity;
  const voices = new Map<OscillatorNode, number>();
  const held = new Map<number, (() => void)[]>();
  let hand: Point | undefined;
  let lastBeat = 0;
  function touch(point?: Point) {
    hand = point;
    const mod = modulation(p, lastBeat, [], active, hand);
    filter.frequency.cancelScheduledValues(c.currentTime);
    echo.gain.cancelScheduledValues(c.currentTime);
    param(filter.frequency, mod.cutoff, c.currentTime);
    param(echo.gain, mod.echo * 0.009, c.currentTime);
  }
  function update(next: Patch, initial = false, now = c.currentTime) {
    p = next;
    const set = (x: AudioParam, value: number) => {
      if (initial) x.value = value;
      else param(x, value, now);
    };
    const mod = modulation(p, initial ? 0 : lastBeat, [], undefined, hand);
    set(filter.frequency, mod.cutoff);
    set(detune.offset, p.tune);
    set(filter.Q, p.q);
    set(delay.delayTime, 45 / p.bpm);
    set(echo.gain, mod.echo * 0.009);
    set(room.gain, p.room * 0.018);
    set(master.gain, p.volume * 0.011);
    discs.update(p.decks, now, initial);
    bus.forEach((b, i) => {
      const g = p.garden ?? fallback;
      if (focused(p)) {
        set(pan[i].pan, 0);
        set(b.gain, audible(p, i) ? 0.8 : 0);
        sends[i].forEach((s, j) => set(s.gain, j === 3 ? 1 : 0));
        return;
      }
      set(pan[i].pan, g.tracks[i].pan / 100);
      set(b.gain, (gainFor(g, i) * (p.levels[i] ?? 46)) / 100);
      sends[i].forEach((s, j) =>
        set(s.gain, (i === 4 ? 2 : p.routes[i]) === j ? 1 : 0),
      );
    });
    if (realtime)
      for (const [osc, id] of voices) {
        osc.type = waves[p.wave[id]];
      }
  }
  update(p, true);
  function voice(
    id: number,
    pitch: number,
    at: number,
    vol: number,
    duration?: number,
    velocity = 0.9,
  ) {
    const out = gain(0),
      tone = p.timbres?.[id] ?? "VCO",
      note = recorded(tone, pitch);
    let osc: OscillatorNode | AudioBufferSourceNode;
    let stopExtras = (_: number) => {};
    if (note) {
      // A recording, at the pitch of the note. Softer strikes are darker.
      const { zone, buffer } = note,
        lpf = c.createBiquadFilter(),
        level = gain(zone.gain * 2.4);
      osc = c.createBufferSource();
      osc.buffer = buffer;
      osc.playbackRate.value = hz(pitch) / hz(zone.root);
      if (zone.loop) {
        osc.loop = true;
        osc.loopStart = zone.loop / buffer.sampleRate;
        osc.loopEnd = buffer.duration;
      }
      lpf.frequency.value = 2500 + 8000 * Math.max(0.04, Math.min(1, velocity));
      osc.connect(lpf).connect(level).connect(out);
    } else {
      osc = c.createOscillator();
      osc.frequency.value = hz(pitch);
      osc.type = id >= 2 ? "sine" : waves[p.wave[id]];
      if (id < 2 && realtime && tone === "VCO") voices.set(osc, id);
      stopExtras = shapeVoice(osc, at, out, tone, velocity);
    }
    const bend = osc.detune as AudioParam | undefined;
    if (id === 4 && bend) bend.value = -9;
    if (id === 1 && bend) detune.connect(bend);
    out.connect(bus[id]);
    osc.onended = () => {
      if (id === 1 && bend) detune.disconnect(bend);
      voices.delete(osc as OscillatorNode);
      osc.disconnect();
      out.disconnect();
    };
    const env =
        id === 4
          ? { attack: 0.65, decay: 0.38, sustain: 0.7, release: 0.96 }
          : p.env,
      attack =
        0.006 +
        env.attack ** 2 *
          haste(tone),
      decay = 0.01 + env.decay ** 2 * 0.55,
      release = releaseTime(p, id);
    const a = out.gain;
    a.setValueAtTime(0, at);
    a.linearRampToValueAtTime(vol, at + attack);
    a.setTargetAtTime(vol * env.sustain, at + attack, decay);
    osc.start(at);
    function off(time: number) {
      if (time <= at) {
        a.cancelScheduledValues(at);
        a.setValueAtTime(0, at);
        stopExtras(at);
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
      stopExtras(time + release * 1.5);
      osc.stop(time + release * 1.5);
    }
    if (duration !== undefined) off(at + Math.max(0.003, duration));
    return () => off(c.currentTime);
  }
  function sound(
    id: number,
    n: number,
    v: number,
    at: number,
    duration?: number,
    tune?: number,
    decay?: number,
  ) {
    if (!v || (!realtime && !audible(p, id))) return () => {};
    if (id !== 3) n = Math.max(0, Math.min(127, n));
    const record: Played = {
      id,
      n,
      v,
      at,
      end: duration === undefined ? Infinity : at + duration,
      tune,
      decay,
      audible: !!p.volume && audible(p, id),
    };
    if (id === 3) {
      record.end = at + drum(n, at, v, tune, decay, p.kit?.rows[n]?.clip);
      emit?.(record);
      return () => {};
    }
    emit?.(record);
    const release = voice(
      id,
      n,
      at,
      [0.26, 0.15, 0.38, 0, 0.13][id] * v,
      duration,
      v,
    );
    return () => {
      record.end = Math.min(record.end, c.currentTime);
      release();
    };
  }
  function pad(index: number, v: number) {
    const row = p.kit?.rows[index];
    sound(
      3,
      index,
      (v * (row?.volume ?? 100)) / 100,
      c.currentTime,
      undefined,
      row?.pitch,
    );
  }
  let lastPreview: (() => void)[] = [];
  function audition(id: number, n: number) {
    if (id === 3) pad(n, 0.8);
    else sound(id, n, 0.82, c.currentTime, 0.3);
  }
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
  let liveSounds = p.timbres;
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
    if (realtime) pending.set(off, { id, at, n, end: at + duration });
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
      if (
        !wanted.has(key) ||
        liveSounds?.[Math.floor(key / 256)] !==
          p.timbres?.[Math.floor(key / 256)]
      ) {
        off();
        sounding.delete(key);
      }
    }
    liveSounds = p.timbres;
    for (const key of wanted) {
      if (!sounding.has(key))
        sounding.set(
          key,
          sound(Math.floor(key / 256), key % 256, velocity, c.currentTime),
        );
    }
  }
  function schedule(
    tick: number,
    at: number,
    idle = false,
    prepared?: Voice[],
  ) {
    for (const [off, event] of pending)
      if (event.end <= c.currentTime) pending.delete(off);
    const events =
      prepared ??
      plan(p, tick, {
        active,
        parts: liveParts,
        velocity: intensity,
        idle,
        resume,
      });
    const g = p.garden ?? fallback;
    for (const id of resume)
      if (tick % g.tracks[id].division === 0) resume.delete(id);
    const seconds = 15 / p.bpm;
    lastBeat = tick;
    if (p.links?.length || p.growth?.drift || p.motion?.enabled || hand) {
      const resolution = p.motion?.enabled && !hand ? samplesPerStep : 1;
      for (let j = 0; j < resolution; j++) {
        const mod = modulation(
          p,
          tick,
          events,
          active,
          hand ?? locate(p.motion, tick + j / resolution),
        );
        const when = at + (j * seconds) / resolution;
        param(filter.frequency, mod.cutoff, when);
        param(echo.gain, mod.echo * 0.009, when);
        if (!j) param(detune.offset, mod.tune, at);
      }
    }
    if (!idle) discs.schedule(tick, at, p.bpm);
    if (!prepared) budget.begin(at);
    for (const e of events) {
      if (!prepared && !budget.reserve(p, e, at)) {
        if (at - warned > 3) {
          overload?.();
          warned = at;
        }
        break;
      }
      const when = Math.max(c.currentTime, at + e.at * seconds);
      if (e.origin === "loop" || e.id === 3)
        sound(e.id, e.n, e.v, when, e.len * seconds, e.tune, e.decay);
      else auto(e.id, e.n, e.v, when, e.len * seconds);
    }
    return events.length;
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
    held.set(n, [sound(id, id === 3 ? n % 3 : n, v, c.currentTime)]);
  }
  function releaseAll() {
    for (const n of held.keys()) release(n);
  }
  // Peak dBFS after the faders or on each side of the final stereo output.
  // None of these probes feeds the audio path.
  function peakMeters(output: boolean) {
    const split = output ? c.createChannelSplitter(2) : undefined;
    if (split) scope.connect(split);
    const feeds = split ? [split, split] : bus;
    const taps = feeds.map((node, i) => {
      const tap = c.createAnalyser();
      tap.fftSize = 2048;
      node.connect(tap, split ? i : 0);
      return tap;
    });
    const samples = new Float32Array(2048);
    const levels = taps.map(() => -120);
    return {
      read() {
        taps.forEach((tap, i) => {
          tap.getFloatTimeDomainData(samples);
          let peak = 0;
          for (let j = 0; j < samples.length; j++)
            peak = Math.max(peak, Math.abs(samples[j]));
          levels[i] = 20 * Math.log10(Math.max(1e-6, peak));
        });
        return levels;
      },
      close() {
        if (split) {
          scope.disconnect(split);
          split.disconnect();
        } else taps.forEach((tap, i) => bus[i].disconnect(tap));
      },
    };
  }
  // Meter taps are connected only while the illustrated performance is visible.
  function meters() {
    const channels = bus.map((src) => {
      const tap = c.createAnalyser();
      tap.fftSize = 2048;
      src.connect(tap);
      return tap;
    });
    const levels = channels.map(() => 0);
    const samples = new Float32Array(2048);
    let last = c.currentTime;
    return {
      read() {
        const elapsed = Math.min(0.3, c.currentTime - last);
        last = c.currentTime;
        channels.forEach((tap, i) => {
          tap.getFloatTimeDomainData(samples);
          let total = 0;
          for (const v of samples) total += v * v;
          levels[i] +=
            (Math.sqrt(total / samples.length) - levels[i]) *
            (1 - Math.exp(-elapsed / 0.23));
        });
        return levels;
      },
      close() {
        channels.forEach((tap, i) => bus[i].disconnect(tap));
      },
    };
  }
  return {
    discs,
    scope,
    meters,
    peakMeters,
    get cutoff() {
      return filter.frequency.value;
    },
    get echo() {
      return echo.gain.value / 0.009;
    },
    get chord() {
      return active;
    },
    update,
    schedule,
    play,
    release,
    releaseAll,
    perform,
    monitorParts,
    preview,
    audition,
    touch,
    pad,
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
export function waveMix(buf: AudioBuffer, normalize = false) {
  const left = buf.getChannelData(0),
    right = buf.getChannelData(1);
  let peak = 0;
  for (let i = 0; i < buf.length; i++)
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  // One multiplier preserves the image of the stereo pair. Never amplify
  // numerical silence left in the tail of a filter.
  const gain =
    normalize && peak > 1e-6 ? 10 ** (-1 / 20) / peak : 1 / Math.max(1, peak);
  const blob = new Blob(
    [waveHeader(buf.sampleRate, buf.length), pcmBlock(left, right, gain)],
    { type: "audio/wav" },
  );
  return { blob, reduction: -20 * Math.log10(gain) };
}
export function wav(buf: AudioBuffer) {
  return waveMix(buf).blob;
}
