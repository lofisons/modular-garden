import { tr } from "./language";
import { samplesPerStep } from "./motion";
import { sounds } from "./instruments";
import { presets, scales, type Patch, type Link, type Printed } from "./music";
import { type Chord, type Track, type Garden, empty } from "./roots";
import {
  digest,
  maxSample,
  sampleRate,
  type Clip,
  type Kit,
  type Strike,
} from "./rhythm";
import { maxDisc, type Decks, type Disc } from "./decks";
import { modesFor } from "./harmony";
import { MAX_BARS, MAX_EVENTS } from "./take";

export const release = "0.11.0";
export const projectLimit = 12 * 1024 * 1024;
export const sceneLimit = 12;
export const maxPrint = 16000;
export function finishPrint(events: Printed[], bars: number) {
  if (!events.length) throw Error(tr("Conserva una nota o vuelve al patrón."));
  if (events.length > maxPrint)
    throw Error(tr("Demasiadas notas. Elige menos compases."));
  let last = -1,
    count = 0;
  events.sort((a, b) => a.at - b.at);
  for (const event of events) {
    const step = Math.floor(event.at);
    if (step !== last) {
      last = step;
      count = 0;
    }
    if (++count > 128 || event.at >= bars * 16)
      throw Error(tr("Demasiadas notas en un paso."));
  }
  return { bars, events };
}

export type Scene = {
  title: string;
  bars: number;
  repeats: number;
  patch: Patch;
};
export type Book = {
  title: string;
  patch: Patch;
  scenes: Scene[];
  repeat: boolean;
};
export const initial = (patch: Patch = presets[0].patch): Book => ({
  title: tr("Mi jardín"),
  patch,
  scenes: [],
  repeat: false,
});
export function lengthOf(p: Patch) {
  const g = p.garden;
  const harmony =
    p.print?.bars ??
    (g?.useTake && g.take ? g.take.bars : g?.chords.length || 4);
  return Math.max(harmony, p.motion?.enabled ? p.motion.bars : 0);
}
export const sceneBars = (s: Scene) => s.bars * s.repeats;
export const duration = (scenes: Scene[]) =>
  scenes.reduce((sum, s) => sum + (sceneBars(s) * 240) / s.patch.bpm, 0);
export const totalBars = (scenes: Scene[]) =>
  scenes.reduce((sum, s) => sum + sceneBars(s), 0);
export const titleOf = (s: string) =>
  s
    .trim()
    .replace(/[\\/:*?"<>|]/g, "-")
    .slice(0, 64) || "Modular Garden";

// Rebuild every imported object from musical fields. A malformed file never reaches Web Audio.
function invalid(what = "campo"): never {
  throw Error("Semilla inválida · " + what);
}
type Dict = Record<string, unknown>;
function object(x: unknown): Dict {
  if (typeof x !== "object" || x === null || Array.isArray(x)) invalid();
  return x as Dict;
}
function num(x: unknown, min: number, max: number, whole = false) {
  if (
    typeof x !== "number" ||
    !Number.isFinite(x) ||
    x < min ||
    x > max ||
    (whole && !Number.isInteger(x))
  )
    invalid("valor fuera de rango");
  return x;
}
const int = (x: unknown, a: number, b: number) => num(x, a, b, true);
const percent = (x: unknown) => num(x, 0, 100);
const unit = (x: unknown) => num(x, 0, 1);
const flag = (x: unknown) =>
  typeof x === "boolean" ? x : invalid("interruptor");
function word(x: unknown, max = 80) {
  return typeof x === "string" && x.length <= max ? x : invalid("texto");
}
function choice<T extends string | number>(x: unknown, opts: readonly T[]): T {
  if (!opts.includes(x as T)) invalid("opción");
  return x as T;
}
function list<T>(
  x: unknown,
  fn: (v: unknown, i: number) => T,
  max: number,
  min = 0,
) {
  if (!Array.isArray(x) || x.length > max || x.length < min)
    invalid("longitud");
  return x.map(fn);
}
function keyed<T>(x: unknown, max: number, fn: (v: unknown) => T) {
  const target: Record<number, T> = {};
  for (const [k, v] of Object.entries(object(x))) {
    const i = int(+k, 0, max - 1);
    if (String(i) !== k) invalid("posición");
    target[i] = fn(v);
  }
  return target;
}
function readChord(x: unknown): Chord {
  const e = object(x);
  return {
    name: word(e.name, 40),
    notes: list(e.notes, (n) => int(n, 0, 127), 12),
    root: int(e.root, 0, 11),
    strum: num(e.strum, 0, 0.12),
    bass: e.bass == null ? undefined : int(e.bass, 0, 127),
    velocity: e.velocity == null ? undefined : unit(e.velocity),
  };
}
function readTrack(x: unknown, i: number): Track {
  const t = object(x);
  return {
    mode: choice(t.mode, modesFor(i)),
    size: int(t.size, 1, 64),
    division: choice(t.division, [1, 2, 4, 8]),
    pan: num(t.pan, -100, 100),
    mute: flag(t.mute),
    solo: flag(t.solo),
    swing: num(t.swing ?? 0, 0, 50),
    direction: choice(t.direction ?? "→", ["→", "←", "↔"] as const),
    offset: int(t.offset ?? 0, -64, 64),
    cells: keyed(t.cells, 64, (v) =>
      list(
        v,
        (n) => {
          const hit = object(n);
          return {
            n: int(hit.n, 0, 127),
            v: unit(hit.v),
            len: num(hit.len, 0.001, 64),
          };
        },
        32,
      ),
    ),
  };
}
function readGarden(x: unknown): Garden {
  const g = object(x);
  const out: Garden = {
    tracks: list(g.tracks, readTrack, 5, 5),
    chords: list(g.chords, readChord, 32),
    ensemble: flag(g.ensemble ?? false),
    arp: choice(g.arp ?? "↑", ["↑", "↓", "↕"] as const),
  };
  if (g.take) {
    const take = object(g.take),
      bars = int(take.bars, 1, MAX_BARS);
    let end = 0;
    out.take = {
      bars,
      events: list(
        take.events,
        (x) => {
          const e = object(x),
            at = num(e.at, 0, bars * 16),
            len = num(e.len, 0, bars * 16);
          if (at < end - 0.000001 || at + len > bars * 16 + 0.000001 || !len)
            invalid("tiempo de acorde");
          end = at + len;
          const chord = readChord(e.chord);
          if (!chord.notes.length) invalid("acorde vacío");
          return { at, len, chord };
        },
        MAX_EVENTS,
        1,
      ),
    };
    out.useTake = flag(g.useTake ?? false);
  }
  return out;
}
function readStrike(x: unknown): Strike {
  const h = object(x);
  return {
    level: unit(h.level),
    chance: percent(h.chance),
    repeat: int(h.repeat, 1, 4),
    nudge: num(h.nudge, -25, 25),
    every: int(h.every, 1, 16),
    pitch: num(h.pitch, -12, 12),
    tail: num(h.tail, 15, 200),
  };
}
function readClip(x: unknown, bank: Dict): Clip {
  const c = object(x),
    hash = word(c.hash, 8);
  const pcm = word(bank[hash] ?? c.pcm, maxSample * sampleRate * 3);
  if (
    !/^[\da-f]{8}$/.test(hash) ||
    digest(pcm) !== hash ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(pcm)
  )
    invalid("muestra dañada");
  const length = atob(pcm).length / 2;
  int(length, 1, maxSample * sampleRate);
  const from = num(c.from, 0, length / sampleRate);
  return {
    name: word(c.name),
    hash,
    pcm,
    from,
    to: num(c.to, from + 0.001, length / sampleRate),
  };
}
function readDisc(x: unknown, bank: Dict): Disc {
  const d = object(x),
    hash = word(d.hash, 8),
    rate = int(d.rate, 8000, 48000),
    n = int(d.n, 1, maxDisc * rate),
    size = 2 * ((n + 1) >> 1),
    pcm = word(bank[hash] ?? d.pcm, Math.ceil(size / 3) * 4);
  if (
    pcm.length !== Math.ceil(size / 3) * 4 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(pcm) ||
    pcm.length - pcm.replace(/=+$/, "").length !== (3 - (size % 3)) % 3 ||
    digest(pcm) !== hash
  )
    invalid("disco dañado");
  const end = n / rate,
    from = num(d.from, 0, end);
  return {
    name: word(d.name),
    hash,
    pcm,
    rate,
    n,
    from,
    to: num(d.to, from + 0.02, end),
    beats: int(d.beats, 1, 512),
  };
}
function readDecks(x: unknown, bank: Dict): Decks {
  const d = object(x);
  return {
    ...(d.mix === undefined ? {} : { mix: choice(d.mix, ["decks", "pads", "garden"] as const) }),
    cross: num(d.cross, -100, 100),
    sides: list(
      d.sides,
      (x) => {
        const s = object(x);
        return {
          clip: s.clip ? readDisc(s.clip, bank) : undefined,
          on: flag(s.on),
          level: percent(s.level),
          sync: flag(s.sync),
          speed: num(s.speed, 25, 200),
          tone: num(s.tone, -100, 100),
          echo: percent(s.echo),
        };
      },
      2,
      2,
    ),
  };
}
function readKit(x: unknown, bank: Dict): Kit {
  const k = object(x);
  return {
    size: int(k.size, 1, 32),
    swing: num(k.swing, 0, 50),
    rows: list(
      k.rows,
      (x) => {
        const r = object(x);
        return {
          name: word(r.name, 32),
          mute: flag(r.mute),
          solo: flag(r.solo),
          volume: percent(r.volume),
          pitch: num(r.pitch, -12, 12),
          steps: keyed(r.steps, 32, readStrike),
          clip: r.clip ? readClip(r.clip, bank) : undefined,
        };
      },
      8,
      8,
    ),
  };
}
export function readPatch(x: unknown, bank: Dict = {}): Patch {
  const p = object(x);
  const env = object(p.env);
  const routes = list(p.routes, (n) => int(n, -1, 3), 4, 4);
  const plugged = routes.filter((n) => n >= 0);
  if (new Set(plugged).size !== plugged.length) invalid("cable duplicado");
  const patch: Patch = {
    bpm: num(p.bpm, 48, 180),
    root: int(p.root, 0, 11),
    scale: choice(p.scale, Object.keys(scales) as (keyof typeof scales)[]),
    seed: int(p.seed, 0, 2147483647),
    levels: list(p.levels, percent, 5, 4),
    wave: list(p.wave, (n) => int(n, 0, 3), 2, 2),
    tune: num(p.tune, -35, 35),
    cutoff: num(p.cutoff, 100, 10000),
    q: num(p.q, 0.1, 12),
    echo: percent(p.echo),
    room: percent(p.room),
    volume: percent(p.volume),
    env: {
      attack: unit(env.attack),
      decay: unit(env.decay),
      sustain: unit(env.sustain),
      release: unit(env.release),
    },
    routes,
    steps: list(p.steps, (n) => int(n, -1, 9), 8, 8),
    evolve: flag(p.evolve),
    drums: list(p.drums, (n) => int(n, 0, 255), 3, 3),
  };
  if (p.timbres)
    patch.timbres = list(p.timbres, (n) => choice(n, sounds), 5, 5);
  if (p.garden) patch.garden = readGarden(p.garden);
  if (p.kit) patch.kit = readKit(p.kit, bank);
  if (p.decks) patch.decks = readDecks(p.decks, bank);
  if (p.growth) {
    const g = object(p.growth);
    patch.growth = {
      density: percent(g.density),
      mutation: percent(g.mutation),
      memory: percent(g.memory),
      drift: percent(g.drift),
      tension: percent(g.tension),
      pace: int(g.pace, 1, 16),
      human: percent(g.human),
      locks: list(g.locks, flag, 5, 5),
    };
  }
  if (p.links)
    patch.links = list(
      p.links,
      (x): Link => {
        const link = object(x);
        return {
          source: choice(link.source, [
            "Orbit",
            "Wind",
            "Clock",
            "Kick",
            "Pitch",
          ] as const),
          target: choice(link.target, [
            "Corte",
            "Eco",
            "Afinación",
            "Probabilidad",
            "Velocidad",
          ] as const),
          amount: num(link.amount, -100, 100),
          period: int(link.period, 1, 128),
        };
      },
      8,
    );
  if (p.motion) {
    const m = object(p.motion),
      bars = choice(m.bars, [1, 2, 4, 8]),
      n = bars * 16 * samplesPerStep;
    const path = list(
      m.path,
      (x) => {
        const point = object(x);
        return { x: unit(point.x), y: unit(point.y) };
      },
      n,
      n,
    );
    patch.motion = { bars, path, enabled: flag(m.enabled) };
  }
  if (p.print) {
    const print = object(p.print),
      bars = int(print.bars, 1, 32);
    const events = list(
      print.events,
      (x): Printed => {
        const t = object(x);
        const at = num(t.at, 0, bars * 16);
        return {
          at,
          len: num(t.len, 0.000001, bars * 16),
          id: int(t.id, 0, 4),
          n: int(t.n, 0, t.id === 3 ? 7 : 127),
          v: unit(t.v),
          tune: t.tune == null ? undefined : num(t.tune, -24, 24),
          decay: t.decay == null ? undefined : num(t.decay, 0.15, 2),
        };
      },
      maxPrint,
      1,
    );
    patch.print = finishPrint(events, bars);
  }
  return patch;
}

export function encode(book: Book) {
  const samples: Record<string, string> = {};
  // The same snare used in ten scenes still occupies a single sample slot.
  const text = JSON.stringify(
    { format: "modular-garden", version: 1, engine: release, ...book, samples },
    (key, value) => {
      if (key === "clip" && value) {
        const { pcm, ...meta } = value as Clip;
        if (samples[meta.hash] && samples[meta.hash] !== pcm)
          invalid("muestras en conflicto");
        samples[meta.hash] = pcm;
        return meta;
      }
      return value;
    },
  );
  if (text.length > projectLimit)
    throw Error(
      tr("Proyecto mayor de 12 MB. Retira una muestra o divide la sesión."),
    );
  return text;
}
export function decode(text: string): Book {
  if (text.length > projectLimit) invalid("archivo mayor de 12 MB");
  const doc = object(JSON.parse(text));
  if (doc.format !== "modular-garden" || doc.version !== 1)
    invalid("formato o versión");
  const bank = object(doc.samples ?? {});
  return {
    title: word(doc.title, 64),
    patch: readPatch(doc.patch, bank),
    repeat: flag(doc.repeat),
    scenes: list(
      doc.scenes,
      (x) => {
        const scene = object(x);
        return {
          title: word(scene.title, 48),
          patch: readPatch(scene.patch, bank),
          bars: int(scene.bars, 1, 32),
          repeats: int(scene.repeats, 1, 8),
        };
      },
      sceneLimit,
    ),
  };
}
/** Audio of the player, or a kit: too much for a link. */
export const carriesAudio = (p: Patch) =>
  !!p.kit?.rows.some((r) => r.clip) || !!p.decks?.sides.some((s) => s.clip);
export const turntables = 5;
/** One track alone. The one after the last is the turntables. */
export function renderable(p: Patch, id: number) {
  const g = p.garden ?? empty();
  let decks = id === turntables ? p.decks : undefined;
  if (p.decks?.mix === "pads" || p.decks?.mix === "decks") {
    decks = id === turntables
      ? { ...p.decks, mix: "decks" as const }
      : { ...p.decks, mix: id === 3 ? p.decks.mix : "decks" as const,
          sides: p.decks.sides.map(s => ({ ...s, on: false })) };
  }
  return {
    ...p,
    decks,
    garden: {
      ...g,
      tracks: g.tracks.map((t, index) => ({
        ...t,
        mute: index !== id,
        solo: false,
      })),
    },
  };
}
