import type { KeyboardSink } from "./midi";
import { Memory } from "./harvest";
import type { Scene } from "./project";
import { Recorder, MAX_EVENTS } from "./take";
import type { Chord, Take, Garden } from "./roots";
import { rack, type Patch, type Rack } from "./engine";

/** A step that is going to sound: what is played, where in it and when. */
export type Coming = { patch: Patch; tick: number; at: number };

export class Player {
  input?: KeyboardSink;
  memory = new Memory();
  recorder?: Recorder;
  private queue?: { scene: Scene; onStart: () => void; quantum: number };
  private stopSong?: () => void;
  metronome = false;
  onOverload?: () => void;
  /** Asked on every beat of an open jam, just before its notes are planned.
      A patch it returns sounds from that beat, and the count goes on. */
  conductor?: (step: number) => Patch | undefined;
  onAudioPause?: (paused: boolean) => void;
  private checkAudio?: number;
  private monitorAudio(c: AudioContext) {
    if (this.ctx !== c) return;
    clearTimeout(this.checkAudio);
    if (c.state === "running") this.onAudioPause?.(false);
    else
      this.checkAudio = window.setTimeout(() => {
        if (this.ctx === c && c.state !== "running") this.onAudioPause?.(true);
      }, 1400);
  }
  resume() {
    const c = this.ctx;
    if (!c || c.state === "running" || c.state === "closed") return;
    // Some browsers reject a pending resume if Stop closes the context first.
    void c.resume().then(
      () => this.monitorAudio(c),
      () => {
        if (this.ctx === c) this.onAudioPause?.(true);
      },
    );
  }
  sounding() {
    return this.ctx ? this.memory.active(this.ctx.currentTime) : [];
  }
  cue(scene: Scene, onStart: () => void, quantum = 16) {
    this.queue = { scene, onStart, quantum };
  }
  cancelCue() {
    this.queue = undefined;
  }
  cancelSong() {
    this.stopSong?.();
    this.stopSong = undefined;
  }
  private click(at: number, beat: number) {
    const c = this.ctx!;
    const osc = c.createOscillator(),
      out = c.createGain();
    osc.frequency.value = beat % 16 === 0 ? 1320 : 880;
    out.gain.setValueAtTime(0.065, at);
    out.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
    osc.connect(out).connect(c.destination);
    osc.start(at);
    osc.stop(at + 0.05);
  }
  private grid = 0;
  record(grid: number, layer?: Take) {
    this.start();
    this.grid = grid;
    this.recorder = new Recorder(
      this.patch.bpm,
      layer,
      this.position(),
      this.ctx!.currentTime,
    );
  }
  perform(chord?: Chord, bass?: number, velocity = 0.9, garden?: Garden) {
    const rack = chord ? this.start() : this.engine;
    if (this.ctx)
      this.recorder?.play(
        this.ctx.currentTime,
        chord ? { ...chord, bass, velocity } : undefined,
      );
    rack?.perform(chord, bass, velocity, garden);
  }
  finishRecording() {
    const result = this.recorder?.finish(this.ctx?.currentTime ?? 0, this.grid);
    this.recorder = undefined;
    return result?.events.length && result.events.length <= MAX_EVENTS
      ? result
      : undefined;
  }
  ctx?: AudioContext;
  engine?: Rack;
  timer?: number;
  next = 0;
  started = 0;
  looping = false;
  elapsed() {
    return this.timer !== undefined && this.ctx
      ? Math.max(0, this.ctx.currentTime - this.started)
      : 0;
  }
  index = 0;
  /** The steps that come after what is already scheduled, as they are known now. */
  coming(seconds: number): Coming[] {
    return this.timer === undefined || !this.ctx ? [] : this.look(seconds);
  }
  private look: (seconds: number) => Coming[] = () => [];
  draws = new Set<number>();
  constructor(public patch: Patch) {}
  start() {
    if (!this.ctx || !this.engine) {
      const c = (this.ctx = new AudioContext({ latencyHint: "interactive" }));
      c.onstatechange = () => this.monitorAudio(c);
      this.monitorAudio(c);
      this.engine = rack(
        this.ctx,
        this.patch,
        (e) => this.memory.add(e),
        () => this.onOverload?.(),
      );
      void this.memory.connect(this.ctx, this.engine.scope).catch(() => {});
    }
    this.resume();
    return this.engine;
  }
  set(p: Patch) {
    this.patch = p;
    this.engine?.update(p);
  }
  run(
    show: (n: number) => void,
    song?: {
      scenes: Scene[];
      repeat: boolean;
      select: (i: number) => void;
      done: () => void;
    },
  ) {
    if (this.timer !== undefined) return;
    this.looping = !!song?.repeat;
    const engine = this.start(),
      c = this.ctx!;
    this.next = this.started = c.currentTime + 0.12;
    this.index = 0;
    let section = 0,
      repeat = 0,
      playing = song;
    this.stopSong = () => {
      playing = undefined;
    };
    const draw = (fn: () => void, at: number) => {
      const id = window.setTimeout(
        () => {
          this.draws.delete(id);
          fn();
        },
        Math.max(0, at - c.currentTime) * 1000,
      );
      this.draws.add(id);
    };
    function changeScene(scene: Scene, at: number) {
      engine.update(scene.patch, false, at);
    }
    if (playing) {
      this.patch = playing.scenes[0].patch;
      changeScene(playing.scenes[0], this.next);
      playing.select(0);
    }
    const pump = () => {
      if (this.next < c.currentTime) this.next = c.currentTime + 0.02;
      while (this.next < c.currentTime + 0.14) {
        if (this.queue && this.index % this.queue.quantum === 0) {
          const cue = this.queue;
          this.queue = undefined;
          playing = undefined;
          this.patch = cue.scene.patch;
          changeScene(cue.scene, this.next);
          this.index = 0;
          draw(cue.onStart, this.next);
        }
        if (playing && this.index === playing.scenes[section].bars * 16) {
          repeat++;
          if (repeat === playing.scenes[section].repeats) {
            repeat = 0;
            section++;
            if (section === playing.scenes.length) {
              if (!playing.repeat) {
                clearInterval(this.timer);
                engine.master.gain.setTargetAtTime(0, this.next + 0.75, 0.26);
                draw(playing.done, this.next + 2.5);
                return;
              }
              section = 0;
            }
            const which = section;
            this.patch = playing.scenes[which].patch;
            changeScene(playing.scenes[which], this.next);
            draw(() => playing?.select(which), this.next);
          }
          this.index = 0;
        }
        if (!playing && this.index % 4 === 0) {
          const next = this.conductor?.(this.index);
          if (next) {
            this.patch = next;
            engine.update(next, false, this.next);
          }
        }
        const i = this.index++;
        if (this.metronome && i % 4 === 0) this.click(this.next, i);
        this.memory.clock.pulse(i, this.next, 15 / this.patch.bpm);
        engine.schedule(i, this.next);
        draw(() => show(i), this.next);
        this.next += 15 / this.patch.bpm;
      }
    };
    // The same turns as the pump, without taking them.
    this.look = (seconds) => {
      const out: Coming[] = [];
      let { index, patch, next } = this;
      let where = section,
        round = repeat,
        song = playing,
        cue = this.queue;
      for (const end = c.currentTime + seconds; next < end; index++) {
        if (cue && index % cue.quantum === 0) {
          patch = cue.scene.patch;
          song = cue = undefined;
          index = 0;
        }
        if (song && index === song.scenes[where].bars * 16) {
          if (++round === song.scenes[where].repeats) {
            round = 0;
            if (++where === song.scenes.length) {
              if (!song.repeat) break;
              where = 0;
            }
            patch = song.scenes[where].patch;
          }
          index = 0;
        }
        out.push({ patch, tick: index, at: next });
        next += 15 / patch.bpm;
      }
      return out;
    };
    pump();
    this.timer = window.setInterval(pump, 24);
  }
  // Clock the pitched followers alone while the transport is stopped.
  auditionClock() {
    const c = this.ctx!,
      engine = this.engine!;
    let next = c.currentTime,
      step = 0;
    const pump = () => {
      if (this.timer !== undefined || this.ctx !== c) return;
      if (next < c.currentTime) next = c.currentTime;
      while (next < c.currentTime + 0.045) {
        engine.schedule(step++, next, true);
        next += 15 / this.patch.bpm;
      }
    };
    pump();
    const handle = window.setInterval(pump, 20);
    return () => window.clearInterval(handle);
  }
  position() {
    if (!this.ctx || this.index === 0) return 0;
    return Math.max(
      0,
      this.index - ((this.next - this.ctx.currentTime) * this.patch.bpm) / 15,
    );
  }
  stop() {
    this.cancelCue();
    this.cancelSong();
    clearInterval(this.timer);
    this.timer = undefined;
    this.index = 0;
    this.draws.forEach((id) => clearTimeout(id));
    this.draws.clear();
    if (this.engine && this.ctx) {
      const prev = this.ctx;
      prev.onstatechange = null;
      clearTimeout(this.checkAudio);
      this.onAudioPause?.(false);
      this.memory.close(prev.currentTime);
      this.engine.master.gain.setTargetAtTime(0, prev.currentTime, 0.012);
      setTimeout(() => {
        if (prev.state !== "closed") void prev.close().catch(() => {});
      }, 100);
      this.ctx = undefined;
      this.engine = undefined;
    }
  }
}
