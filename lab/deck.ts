/* Who plays, what comes next and what has just happened. The garden keeps the
   clock. An agent decides by phrases and the deck places it on a bar. */
import {
  check,
  keepMotif,
  modeId,
  perform,
  readAction,
  recallMotif,
  rowIds,
  scaleId,
  touches,
  trackIds,
  turn,
  withSide,
  type Action,
  type Glide,
  type Motif,
} from "./commands";
import { notes as pitchNames, type Patch } from "../src/music";
import { empty } from "../src/roots";
import type { Book } from "../src/project";
import { bpmOf, decks, type Disc } from "../src/decks";

export type Host = {
  book: () => Book;
  /** Take a book that already sounds. */
  adopt: (book: Book, undoable: boolean) => void;
  playing: () => boolean;
  /** A person is playing the song of the book from start to end. */
  song: () => boolean;
  /** Sixteenths since the jam started, or 0. */
  position: () => number;
  start: () => void;
  audio: () => "running" | "waiting for a click" | "off";
  /** Short-term level of the master in dBFS. */
  level: () => number | undefined;
  palettes: () => readonly string[];
  palette: (name: string) => void;
  seed: (name: string) => Promise<Book>;
  /** The names in the person's crate, and one of its discs. */
  crate: () => readonly string[];
  disc: (name: string) => Promise<Disc>;
  save: (book: Book) => Promise<void>;
  back: (book: Book) => Promise<void>;
  changed: () => void;
};
export type Entry = {
  dj: string;
  bar: number;
  say: string;
  at: number;
  /** What did not happen, for the agent and the desk. Never on air. */
  failed?: boolean;
};
type Plan = {
  id: string;
  dj: string;
  bar: number;
  actions: Action[];
  seeds: Map<string, Book>;
  discs: Map<string, Disc>;
  revision?: number;
};
type Ramp = Glide & {
  from: number;
  start: number;
  last: number;
  dj: string;
};
export const phrase = 4;
const maxActions = 8,
  maxPlans = 12,
  maxMotifs = 24,
  horizon = 128,
  idleMinutes = 10;
export const longestWait = 45;

type Turned = "level" | "tone" | "echo";
const read = (p: Patch, key: string): number => {
  if (key === "cross") return p.decks?.cross ?? 0;
  const [, i, what] = key.split(".");
  if (what) return (p.decks ?? decks()).sides[+i][what as Turned];
  return key.startsWith("levels.")
    ? (p.levels[+key.slice(7)] ?? 46)
    : p[key as "bpm" | "cutoff" | "echo" | "room"];
};
const write = (p: Patch, key: string, v: number): Patch => {
  if (key === "cross") return { ...p, decks: { ...(p.decks ?? decks()), cross: v } };
  const [, i, what] = key.split(".");
  if (what) return withSide(p, +i, { [what]: v });
  return key.startsWith("levels.")
    ? {
        ...p,
        levels: Array.from({ length: 5 }, (_, i) =>
          i === +key.slice(7) ? v : (p.levels[i] ?? 46),
        ),
      }
    : { ...p, [key]: v };
};
const called = (key: string) =>
  key.startsWith("levels.")
    ? trackIds[+key.slice(7)]
    : key.replace(/^disc\.(\d)/, (_, i) => "disc " + "ab"[+i]);
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class Deck {
  /** A person can close the door for changes. Reading stays possible. */
  open = true;
  onAir?: { dj: string; since: number; seen: number };
  queue: { dj: string; seen: number }[] = [];
  plans: Plan[] = [];
  log: Entry[] = [];
  /** Changes made by a person since the page opened. */
  revision = 0;
  private lastTouch?: number;
  private ramps: Ramp[] = [];
  private motifs = new Map<string, Motif>();
  private ours: Book;
  private chordStart = 0;
  private lastStep = -1;
  private count = 0;
  private levels: number[] = [];
  private backed = false;
  constructor(private host: Host) {
    this.ours = host.book();
  }

  /* ---- The clock ---- */

  /** On every beat, just before its notes are planned. */
  beat(step: number): Patch | undefined {
    if (step < this.lastStep) this.restarted();
    this.lastStep = step;
    this.see();
    const level = this.host.level();
    // The average of two bars. One beat alone may fall on a silence.
    if (level !== undefined)
      this.levels = [...this.levels.slice(-7), 10 ** (level / 10)];
    if (!this.open) return;
    const before = this.host.book();
    let book = before,
      undoable = false;
    if (step % 16 === 0) {
      const bar = step / 16;
      const due = this.plans.filter((p) => p.bar <= bar);
      this.plans = this.plans.filter((p) => p.bar > bar);
      for (const plan of due) {
        const next = this.apply(plan, book, bar, step);
        if (next && next !== book) {
          book = next;
          undoable = true;
        }
      }
    }
    book = this.glide(book, step);
    if (book === before) return;
    this.ours = book;
    this.host.adopt(book, undoable);
    return book.patch;
  }
  private apply(plan: Plan, book: Book, bar: number, step: number) {
    const fail = (why: string) => {
      this.note(plan.dj, bar, `${plan.id}: ${why}`, true);
      return undefined;
    };
    if (plan.bar < bar) return fail("late, its bar had passed");
    if (plan.revision !== undefined && plan.revision !== this.revision)
      return fail("a person changed the garden since you read it");
    const start = this.chordStart;
    const ramps: Ramp[] = [],
      done: (() => void)[] = [];
    try {
      // All of a plan or nothing of it.
      for (const action of plan.actions) {
        this.free(book.patch, action);
        const before = book.patch.garden?.chords;
        const now = perform(book.patch, action, bar);
        if (now.patch) book = { ...book, patch: now.patch };
        if (now.disc) {
          const clip = plan.discs.get(now.disc.name);
          if (!clip) throw Error("that disc is gone");
          book = { ...book, patch: withSide(book.patch, now.disc.side, { clip }) };
        }
        if (now.seed) {
          const seed = plan.seeds.get(now.seed)!;
          const g = seed.patch.garden;
          book = {
            ...seed,
            patch: g
              ? { ...seed.patch, garden: { ...g, chords: turn(g.chords, bar) } }
              : seed.patch,
          };
        }
        if (now.recall) {
          const motif = this.motifs.get(now.recall.name);
          if (!motif) throw Error(`no motif called ${now.recall.name}`);
          const patch = recallMotif(book.patch, motif, now.recall.parts, bar);
          check(patch);
          book = { ...book, patch };
        }
        if (now.title) book = { ...book, title: now.title };
        if (now.palette) {
          const name = now.palette;
          done.push(() => this.host.palette(name));
        }
        if (book.patch.garden?.chords !== before) this.chordStart = bar;
        if (now.keep) {
          const motif = keepMotif(book.patch, this.chordStart),
            name = now.keep;
          done.push(() => {
            this.motifs.delete(name);
            this.motifs.set(name, motif);
            if (this.motifs.size > maxMotifs)
              this.motifs.delete(this.motifs.keys().next().value!);
          });
        }
        for (const g of now.glides ?? []) {
          const from = read(book.patch, g.key);
          if (g.bars)
            ramps.push({ ...g, from, last: from, start: step, dj: plan.dj });
          else book = { ...book, patch: write(book.patch, g.key, g.to) };
          done.push(() => {
            this.ramps = this.ramps.filter(
              (r) => r.key !== g.key || ramps.includes(r),
            );
          });
        }
        done.push(() => this.note(plan.dj, bar, now.say));
      }
    } catch (e) {
      this.chordStart = start;
      return fail(message(e));
    }
    if (plan.actions.some((a) => a.op === "seed.load")) this.ramps = [];
    this.ramps.push(...ramps);
    done.forEach((fn) => fn());
    return book;
  }
  private glide(book: Book, step: number): Book {
    this.ramps = this.ramps.filter((r) => {
      const now = read(book.patch, r.key);
      // The fader is no longer where we left it. Somebody has it in the hand.
      if (Math.abs(now - r.last) > 1e-6) return false;
      const f = Math.min(1, (step - r.start) / (r.bars * 16));
      const v =
        r.key === "cutoff"
          ? r.from * (r.to / r.from) ** f
          : r.from + (r.to - r.from) * f;
      r.last = f === 1 ? r.to : Math.round(v * 100) / 100;
      if (r.last !== now)
        book = { ...book, patch: write(book.patch, r.key, r.last) };
      return f < 1;
    });
    return book;
  }
  /** Notice what a person changed. */
  see() {
    const book = this.host.book();
    if (book === this.ours) return;
    if (book.patch.garden?.chords !== this.ours.patch.garden?.chords)
      this.chordStart = 0;
    this.ours = book;
    this.revision++;
    this.lastTouch = Date.now();
    this.host.changed();
  }
  /** Bars start again from one: what was promised for later has no place. */
  restarted() {
    for (const p of this.plans)
      this.note(p.dj, 0, `${p.id}: the count started again`, true);
    this.plans = [];
    this.ramps = [];
    this.levels = [];
    this.lastStep = -1;
    this.host.changed();
  }
  /** A person takes the garden back, or lends it again. */
  lend(open: boolean) {
    this.open = open;
    if (!open) {
      for (const p of this.plans)
        this.note(p.dj, this.bar(), `${p.id}: a person took control`, true);
      this.plans = [];
      this.ramps = [];
    }
    this.host.changed();
  }
  dismiss() {
    if (this.onAir) this.leave(this.onAir.dj);
  }

  /* ---- The door ---- */

  async call(name: string, args: Record<string, unknown>): Promise<unknown> {
    this.see();
    const dj = args.dj;
    if (name === "get_garden") return this.state(this.name(dj, true));
    if (name === "take_decks") return this.take(this.name(dj)!);
    if (name === "wait") return this.wait(this.name(dj, true), args);
    const who = this.name(dj)!;
    if (name === "hand_over") return this.pass(who, args.to);
    if (!this.open || this.host.song())
      throw Error(
        "A person has the garden now. You can still read it with get_garden. Wait until open is true.",
      );
    if (this.onAir?.dj !== who)
      throw Error(
        `${this.onAir ? this.onAir.dj + " is" : "Nobody is"} on the decks. Call take_decks first.`,
      );
    this.onAir.seen = Date.now();
    if (name === "start_music") {
      if (!this.host.playing()) {
        this.host.start();
        // The browser takes a moment to say whether it lets the sound out.
        await new Promise((r) => setTimeout(r, 400));
      }
      return this.state(who);
    }
    if (name === "plan") return this.plan(who, args);
    if (name === "cancel_plan") {
      const before = this.plans.length;
      this.plans = this.plans.filter(
        (p) => p.dj !== who || (args.id !== undefined && p.id !== args.id),
      );
      this.host.changed();
      return { cancelled: before - this.plans.length };
    }
    if (name === "harvest") {
      const title =
        typeof args.title === "string" ? args.title.trim().slice(0, 64) : "";
      if (!title) throw Error("title: expected a name for the saved garden");
      const patch = this.host.book().patch;
      await this.host.save({ title, patch, scenes: [], repeat: false });
      this.note(who, this.bar(), `cosecha «${title}»`);
      return { saved: title };
    }
    throw Error("Unknown tool " + name);
  }
  private name(v: unknown, optional = false) {
    if (v == null && optional) return undefined;
    const s =
      typeof v === "string" ? v.replace(/[\p{C}\s]+/gu, " ").trim() : "";
    if (!s || s.length > 24)
      throw Error("dj: expected your stage name, up to 24 characters");
    return s;
  }
  private idle(seen: number) {
    return Date.now() - seen > idleMinutes * 60000;
  }
  private async take(dj: string) {
    this.queue = this.queue.filter((q) => !this.idle(q.seen) || q.dj === dj);
    if (this.onAir && this.onAir.dj !== dj && this.idle(this.onAir.seen))
      this.leave(this.onAir.dj, dj);
    if (this.onAir && this.onAir.dj !== dj) {
      const waiting = this.queue.find((q) => q.dj === dj);
      if (waiting) waiting.seen = Date.now();
      else this.queue.push({ dj, seen: Date.now() });
      this.host.changed();
      return this.state(dj);
    }
    if (!this.onAir) {
      if (!this.backed) {
        // What the person was playing stays in their library.
        await this.host.back(this.host.book());
        this.backed = true;
      }
      this.seat(dj);
    } else this.onAir.seen = Date.now();
    return this.state(dj);
  }
  private seat(dj: string) {
    this.queue = this.queue.filter((q) => q.dj !== dj);
    this.onAir = { dj, since: Date.now(), seen: Date.now() };
    this.note(dj, this.bar(), "a los platos");
  }
  /** What a DJ leaves gliding or promised still belongs to the handover. */
  private leave(dj: string, to?: string) {
    if (this.onAir?.dj !== dj) return;
    this.onAir = undefined;
    const next = to ?? this.queue[0]?.dj;
    if (next) this.seat(next);
    this.host.changed();
  }
  private pass(dj: string, to: unknown) {
    if (this.onAir?.dj !== dj) {
      this.queue = this.queue.filter((q) => q.dj !== dj);
      this.host.changed();
      return this.state(dj);
    }
    const next = this.name(to, true);
    if (next && !this.queue.some((q) => q.dj === next))
      throw Error(
        `${next} is not waiting. In the queue: ${this.queue.map((q) => q.dj).join(", ") || "nobody"}.`,
      );
    this.leave(dj, next);
    return this.state(dj);
  }
  private free(p: Patch, a: Action) {
    const fixed = touches(a).filter((i) => p.growth?.locks[i]);
    if (fixed.length)
      throw Error(
        `${a.op}: a person fixed ${fixed.map((i) => trackIds[i]).join(", ")}`,
      );
  }
  private async plan(dj: string, args: Record<string, unknown>) {
    const { actions, atBar, expectedRevision } = args;
    if (
      !Array.isArray(actions) ||
      !actions.length ||
      actions.length > maxActions
    )
      throw Error(`actions: expected 1 to ${maxActions}`);
    const list = actions.map((a, i) => readAction(a, `actions[${i}]`));
    if (expectedRevision !== undefined && expectedRevision !== this.revision)
      throw Error(
        `A person changed the garden (revision ${this.revision}). Read it again.`,
      );
    const running = this.host.playing();
    // Notes are planned a little ahead of the ear.
    const soonest = running
      ? Math.max(this.bar(), Math.floor(this.lastStep / 16)) + 1
      : 0;
    let bar = running ? Math.ceil(soonest / phrase) * phrase : 0;
    if (atBar !== undefined) {
      if (!Number.isInteger(atBar)) throw Error("atBar: expected a whole bar");
      bar = (atBar as number) - 1;
      if (bar < soonest)
        throw Error(
          `atBar: the soonest is ${soonest + 1}, now is ${this.bar() + 1}`,
        );
      if (bar > soonest + horizon)
        throw Error(`atBar: plan at most ${horizon} bars ahead`);
    }
    if (this.plans.length >= maxPlans)
      throw Error(`${maxPlans} plans are waiting. Let some of them sound.`);
    if (this.plans.some((p) => p.bar === bar))
      throw Error(
        `Bar ${bar + 1} already has a plan. Cancel it or choose another bar.`,
      );
    const given = typeof args.id === "string" ? args.id.slice(0, 32) : "";
    if (given && this.plans.some((p) => p.id === given))
      throw Error(`id: ${given} is already waiting`);
    const now = this.host.book().patch;
    const discs = new Map<string, Disc>();
    for (const a of list) {
      const { disc } = a.op === "disc.load" ? perform(now, a, bar) : {};
      if (disc) discs.set(disc.name, await this.host.disc(disc.name));
    }
    // Say now what would fail later. A seed changes everything after it.
    let trial = now;
    for (const a of list) {
      if (a.op === "seed.load") break;
      this.free(trial, a);
      const { patch, disc } = perform(trial, a, bar);
      trial = patch ?? trial;
      if (disc) trial = withSide(trial, disc.side, { clip: discs.get(disc.name) });
    }
    const seeds = new Map<string, Book>();
    for (const a of list) {
      this.free(now, a);
      if (a.op === "seed.load") {
        const name = a.args.name as string;
        seeds.set(name, await this.host.seed(name));
      }
      if (a.op === "palette.set") {
        const [name] = String(a.args.name).toLowerCase().split(":");
        if (!this.host.palettes().includes(name))
          throw Error(`palette: ${this.host.palettes().join(", ")}`);
      }
    }
    const plan: Plan = {
      id: given || "p" + ++this.count,
      dj,
      bar,
      actions: list,
      seeds,
      discs,
      revision: expectedRevision as number | undefined,
    };
    // Loading a seed took a moment. The bar may be gone.
    if (this.host.playing() && bar <= this.bar())
      throw Error("That bar passed while the seed was loading. Try again.");
    this.plans.push(plan);
    this.plans.sort((a, b) => a.bar - b.bar);
    this.host.changed();
    return {
      accepted: plan.id,
      atBar: bar + 1,
      now: this.bar() + 1,
      inSeconds: running ? this.secondsTo(bar) : "when the music starts",
    };
  }
  private async wait(dj: string | undefined, args: Record<string, unknown>) {
    const until = args.untilBar;
    if (until !== undefined && !Number.isInteger(until))
      throw Error("untilBar: expected a whole bar");
    const turnOnly = until === undefined;
    const end = Date.now() + longestWait * 1000;
    for (;;) {
      for (const seat of [this.onAir, ...this.queue])
        if (seat && seat.dj === dj) seat.seen = Date.now();
      if (
        turnOnly
          ? this.onAir?.dj === dj && this.open
          : this.bar() + 1 >= (until as number)
      )
        break;
      if (Date.now() >= end || (!turnOnly && !this.host.playing())) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    return this.state(dj);
  }

  /* ---- What it tells ---- */

  bar() {
    return this.host.playing()
      ? Math.max(0, Math.floor(this.host.position() / 16))
      : 0;
  }
  private secondsTo(bar: number) {
    const { bpm } = this.host.book().patch;
    return Math.max(
      0,
      Math.round(((bar * 16 - this.host.position()) * 150) / bpm) / 10,
    );
  }
  private note(dj: string, bar: number, say: string, failed = false) {
    this.log = [
      ...this.log.slice(-59),
      { dj, bar, say, at: Date.now(), ...(failed && { failed }) },
    ];
    this.host.changed();
  }
  state(dj?: string) {
    const book = this.host.book(),
      p = book.patch,
      g = p.garden ?? empty();
    const playing = this.host.playing(),
      bar = this.bar();
    const next = Math.ceil((bar + 1) / phrase) * phrase;
    const chords = turn(g.chords, -this.chordStart);
    const size = p.kit?.size ?? 8;
    return {
      open: this.open && !this.host.song(),
      decks: {
        dj: this.onAir?.dj ?? null,
        ...(dj && { yours: this.onAir?.dj === dj }),
        minutes: this.onAir
          ? Math.floor((Date.now() - this.onAir.since) / 60000)
          : 0,
        waiting: this.queue.map((q) => q.dj),
      },
      transport: {
        playing,
        sound: this.host.audio(),
        bar: bar + 1,
        bpm: Math.round(p.bpm * 10) / 10,
        nextPhrase: {
          bar: next + 1,
          inSeconds: playing ? this.secondsTo(next) : null,
        },
        levelDb:
          playing && this.levels.length
            ? Math.round(
                10 *
                  Math.log10(
                    this.levels.reduce((a, b) => a + b) / this.levels.length,
                  ),
              )
            : null,
      },
      person: {
        revision: this.revision,
        secondsSinceLastTouch: this.lastTouch
          ? Math.round((Date.now() - this.lastTouch) / 1000)
          : null,
        fixedTracks: trackIds.filter((_, i) => p.growth?.locks[i]),
      },
      garden: {
        title: book.title,
        key: pitchNames[p.root] + " " + scaleId(p),
        chords: g.useTake ? "a recorded take" : chords.map((c) => c.name),
        chordNow: chords.length
          ? ((((bar - this.chordStart) % chords.length) + chords.length) %
              chords.length) +
            1
          : null,
        melody: p.steps,
        ...(p.print && { harvestedNotes: "playing instead of the pattern" }),
        tracks: trackIds.map((track, i) => ({
          track,
          mode: modeId(g.tracks[i].mode),
          sound: i === 3 ? "kit" : (p.timbres?.[i] ?? "VCO"),
          level: g.tracks[i].mute ? 0 : Math.round(p.levels[i] ?? 46),
          pan: g.tracks[i].pan,
        })),
        drums: Object.fromEntries(
          rowIds.flatMap((row, i) => {
            const steps = p.kit?.rows[i].steps;
            const text = Array.from({ length: size }, (_, s) => {
              if (!p.kit) return p.drums[i] & (1 << s) ? "x" : ".";
              const v = steps?.[s]?.level;
              return !v ? "." : v > 0.9 ? "X" : v > 0.55 ? "x" : "o";
            }).join("");
            return /[xXo]/.test(text)
              ? [[row, p.kit?.rows[i].mute ? "muted " + text : text]]
              : [];
          }),
        ),
        filter: { cutoff: Math.round(p.cutoff), q: p.q },
        space: { echo: Math.round(p.echo), room: Math.round(p.room) },
        turntables: {
          cross: Math.round((p.decks ?? decks()).cross),
          ...Object.fromEntries(
            (p.decks ?? decks()).sides.map((s, i) => ["ab"[i], {
              disc: s.clip?.name ?? null,
              ...(s.clip && {
                bpm: Math.round(bpmOf(s.clip) * 10) / 10,
                beats: s.clip.beats,
                from: Math.round(s.clip.from * 100) / 100,
                to: Math.round(s.clip.to * 100) / 100,
                seconds: Math.round((s.clip.n / s.clip.rate) * 100) / 100,
              }),
              on: s.on,
              level: Math.round(s.level),
              tone: Math.round(s.tone),
              echo: Math.round(s.echo),
              speed: s.sync ? "in time" : s.speed,
            }]),
          ),
        },
        growth: p.growth && {
          ...p.growth,
          locks: undefined,
        },
      },
      gliding: this.ramps.map((r) => ({
        what: called(r.key),
        to: r.to,
        endsAtBar: r.start / 16 + r.bars + 1,
      })),
      plans: this.plans.map((x) => ({
        id: x.id,
        dj: x.dj,
        atBar: x.bar + 1,
        orders: x.actions.map((a) => a.op),
      })),
      motifs: [...this.motifs.keys()],
      crate: this.host.crate().slice(0, 80),
      recent: this.log
        .slice(-10)
        .map(
          (e) =>
            `${e.bar + 1} · ${e.dj} · ${e.failed ? "NOT DONE " : ""}${e.say}`,
        ),
    };
  }
}
