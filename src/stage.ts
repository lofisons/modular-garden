import { language, tr } from "./language";
import { speak } from "./components/silk/film/words";
import { Live } from "./components/silk/core/live";
import type { Cue, Played as Note, Part } from "./components/silk/core/film";
import { drawFilm, FORMATS, type Format } from "./components/silk/film/stage";
import { paper } from "./components/silk/film/paper";
import type { MachineId } from "./components/silk/film/machines";
import type { Played, Rack } from "./engine";
import { duration, lengthOf, type Book } from "./project";
import type { Player } from "./player";
import type { Patch } from "./music";
import type { Print } from "./Prints";
import { drumKey, gm } from "./rhythm";
import { gainFor } from "./roots";
import { plan } from "./score";
import { drift, garland, poinsettia, sky, type Night } from "./feast";

/* What an audience sees: Silk's instruments, played by the garden. The score is
   known before it sounds, so a note can leave the disc and get to its key on
   time. What a hand plays is added as it is heard. */

export const layouts = {
  "16:9": FORMATS["16:9"],
  "1:1": FORMATS["1:1"],
  "9:16": FORMATS["9:16"],
} satisfies Partial<Record<Format, unknown>>;
export type Layout = keyof typeof layouts;
/** Which instrument is on the sheet. "turnos" goes from one to the other. */
export const machines = ["garden", "analog", "turnos"] as const;
export type Machine = (typeof machines)[number];
export type RoomState = {
  player: Player;
  patch: Patch;
  book: Book;
  tick: number;
  scene: number;
  print: Print;
  layout: Layout;
  still: boolean;
  machine?: Machine;
  /** Without it, the whole sheet is seen all the time. */
  camera?: boolean;
  /** Who is playing, at the right of the title. */
  who?: string;
};
const parts: Part[] = ["lead", "chords", "bass", "drums", "lead"];
const pitch = (id: number, n: number) =>
  id === 3 ? gm[drumKey(n)] : Math.round(n);
/** How far ahead a note can be seen on its way. */
const horizon = 4.2;
const side = 180;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** The sheet's own faces, as this app names them. */
let ready: Promise<unknown> | undefined;
/** Letters on a canvas are not waited for by the page. */
const letters = () =>
  (ready ??= Promise.all(
    [
      "400 20px Dela",
      '400 20px "Dela Kana"',
      '400 20px "Geist Pixel"',
      '600 20px "Geist Mono"',
    ].map((f) => document.fonts.load(f, "Aガモ")),
  ).catch(() => {}));

/** The same sheet for as long as somebody watches, whoever plays on it. */
export class Room {
  readonly film = new Live({ title: "", artist: "Modular Garden", bpm: 90, side });
  private engine?: Rack;
  private taps?: ReturnType<Rack["peakMeters"]>;
  private wave = new Float32Array(2048);
  /** Between the clock of the sound and this one, which never goes back. */
  private lag = 0;
  private last = 0;
  private began = performance.now();
  private notes = new Map<Played, Note>();
  private done = new WeakSet<Played>();
  private planned = "";
  private patch?: Patch;
  private bar = -1;
  private turns: { at: number; id: MachineId }[] = [{ at: 0, id: "garden" }];
  constructor(changed?: () => void) {
    void letters().then(changed);
  }
  close() {
    this.taps?.close();
    this.taps = this.engine = undefined;
  }
  private now(player: Player) {
    const { engine, ctx } = player;
    const wall = (performance.now() - this.began) / 1000;
    if (engine !== this.engine) {
      this.close();
      this.notes.clear();
      this.planned = "";
      this.engine = engine;
      this.taps = engine?.peakMeters(true);
      if (ctx) this.lag = Math.max(this.last, 0.1) - ctx.currentTime;
      else this.began = performance.now() - this.last * 1000;
      return this.last;
    }
    return (this.last = Math.max(this.last, ctx ? ctx.currentTime + this.lag : wall));
  }
  /** Tells the film what has happened since it was last looked at. */
  read({ player, patch: p, book, scene, machine = "garden" }: RoomState) {
    const { film } = this,
      t = this.now(player),
      { engine } = player;
    const song = scene >= 0,
      steps = lengthOf(p) * 16;
    speak(language());
    film.head({ title: book.title.trim() || "Modular Garden" });
    film.name(t, song ? book.scenes[scene].title : tr("En vivo"));
    const seconds = song ? duration(book.scenes) : (steps * 15) / p.bpm;
    const elapsed = player.elapsed();
    let sum = 0;
    film.at = {
      seconds,
      now: song
        ? player.looping
          ? elapsed % seconds
          : Math.min(elapsed, seconds)
        : ((player.position() % steps) * 15) / p.bpm,
      marks: song
        ? book.scenes.slice(0, -1).map((s) => (sum += duration([s])))
        : [],
    };
    const cutoff = engine?.cutoff ?? p.cutoff;
    film.turn("cutoff", t, clamp(Math.log(cutoff / 100) / Math.log(100)));
    film.turn("q", t, clamp((p.q - 0.1) / 12));
    for (const k of ["attack", "decay", "sustain", "release"] as const)
      film.turn(k, t, p.env[k]);
    for (const id of [0, 1, 2, 3])
      film.turn(parts[id], t, (p.levels[id] ?? 46) / 100);
    if (!engine) {
      film.rest(t);
      film.hear(t, 0, 0, []);
      this.bar = -1;
      return t;
    }
    film.play(t, song ? Math.max(20, seconds) : side);
    const moving = player.timer !== undefined;
    engine.scope.getFloatTimeDomainData(this.wave);
    const [l, r] = this.taps!.read();
    film.hear(t, 10 ** (l / 20) * 0.6, 10 ** (r / 20) * 0.6, this.wave);
    player.sounding(); // lets go of what has ended
    const state = [player.index, moving, !!engine.chord, engine.monitorParts().flat().join()].join("|");
    if (state !== this.planned || p !== this.patch) {
      this.planned = state;
      this.patch = p;
      this.plan(player, t);
    }
    for (const e of player.memory.known()) {
      if (this.done.has(e) || e.at + this.lag > t) continue;
      this.done.add(e);
      const n = pitch(e.id, e.n),
        at = e.at + this.lag;
      const note = film.has(parts[e.id], n, at) ?? this.note(e);
      if (!film.has(parts[e.id], n, at)) film.strike(note);
      this.notes.set(e, note);
    }
    // A held key has no end until it is let go.
    for (const [e, note] of this.notes) {
      note.long = e.end - e.at;
      if (e.end + this.lag < t) this.notes.delete(e);
    }
    if (moving) {
      film.beatFrom(
        player.next + this.lag - (player.index * 15) / player.patch.bpm,
        player.patch.bpm,
      );
      const { bar } = film.beat(t);
      if (bar !== this.bar) {
        this.bar = bar;
        film.direct(bar, true);
        if (machine === "turnos" && (bar + 1) % 16 === 0) {
          const id = this.turns.at(-1)!.id === "garden" ? "analog" : "garden";
          this.turns = [this.turns.at(-1)!, { at: film.barAt(bar + 1), id }];
        }
      }
    }
    return t;
  }
  private note(e: Played): Note {
    return {
      at: e.at + this.lag,
      long: e.end - e.at,
      pitch: pitch(e.id, e.n),
      force: clamp(e.v),
      part: parts[e.id],
    };
  }
  private plan(player: Player, t: number) {
    const next: Note[] = [];
    for (const e of player.memory.known())
      if (e.at + this.lag > t && !this.done.has(e)) next.push(this.note(e));
    const active = player.engine?.chord,
      held = player.engine?.monitorParts();
    for (const { patch, tick, at } of player.coming(horizon)) {
      const step = 15 / patch.bpm,
        g = patch.garden;
      for (const v of plan(patch, tick, {
        active,
        parts: active ? held : undefined,
      })) {
        if (!patch.volume || !patch.levels[v.id] || (g && !gainFor(g, v.id)))
          continue;
        next.push({
          at: at + this.lag + v.at * step,
          long: v.len * step,
          pitch: pitch(v.id, v.n),
          force: clamp(v.v),
          part: parts[v.id],
        });
      }
    }
    this.film.ahead(t, next);
  }
  draw(canvas: HTMLCanvasElement, state: RoomState) {
    const { print, layout, still, scene, machine = "garden", camera = true } = state;
    const t = this.read(state),
      g = canvas.getContext("2d", { alpha: false })!;
    const { film } = this,
      spec = layouts[layout];
    const whole: Cue[] = [{ at: 0, on: "whole" }];
    drawFilm(g, canvas.width, canvas.height, film, t, {
      inks: print.inks,
      format: layout,
      machine: machine === "turnos" ? this.turns : machine,
      camera: camera && !print.feast ? film.cues : whole,
      still,
      paper: print.paper && !print.feast,
      disc: { words: "モジュラーガーデン" },
      count:
        state.who ??
        (scene >= 0
          ? `${scene + 1}/${state.book.scenes.length}`
          : print.feast
            ? tr("Felices fiestas")
            : undefined),
    });
    if (print.feast) this.winter(g, canvas, state, spec, t);
    return t;
  }
  /** It snows behind the instruments, and the lights hang in front. */
  private winter(
    g: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    { print, player, patch, tick, still, machine = "garden" }: RoomState,
    spec: (typeof layouts)[Layout],
    t: number,
  ) {
    const { inks } = print,
      [a, b, c, d, e] = inks.channels;
    const night: Night = {
      inks: [inks.ground, inks.ink, a, d, e, b, c],
      dark: inks.dark,
      still,
      position: player.timer === undefined ? t * 2 : player.position(),
      elapsed: player.elapsed(),
      tick,
      seed: patch.seed,
      voices: player.sounding(),
    };
    g.save();
    g.setTransform(canvas.width / spec.w, 0, 0, canvas.height / spec.h, 0, 0);
    const at = (
      [x, y, k]: readonly [number, number, number],
      w: number,
      h: number,
    ): [number, number, number, number] => [x, y, w * k, h * k];
    sky(
      g,
      night,
      spec.w,
      spec.h,
      [
        at(spec.deck, 536, 480),
        at(spec.master, spec.size[0], spec.size[1]),
        at(spec.machine, 1100, "tall" in spec && spec.tall ? 1190 : 780),
      ],
      [
        [spec.m, spec.head - spec.title, spec.w * 0.62, spec.title * 1.2],
        [spec.w * 0.7, spec.head - spec.title, spec.w * 0.3, spec.title * 1.2],
        [spec.m, spec.rail - 14, spec.w - spec.m * 2, 28],
      ],
    );
    for (const [[x, y, k], w] of [
      [spec.deck, 536],
      [spec.master, spec.size[0]],
      [spec.machine, 1100],
    ] as const) {
      g.save();
      g.translate(x, y);
      g.scale(k, k);
      drift(g, night, w);
      if (w === 536 && x === spec.deck[0] && y === spec.deck[1] && machine === "garden") {
        g.translate(220, 240);
        g.rotate(still ? 0 : (this.film.needle(t).at / 11.8) * Math.PI * 2);
        poinsettia(g, night);
      }
      g.restore();
    }
    garland(g, night, spec.w, spec.h);
    if (print.paper) paper(g, inks, spec.w, spec.h);
    g.restore();
  }
}
