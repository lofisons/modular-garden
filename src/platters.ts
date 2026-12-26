/* The sound of the two turntables: what decks.ts plans, on Web Audio. */
import { bytesOf, unsqueeze } from "./bank";
import { gainsOf, paceOf, placeOf, toneOf, type Decks, type Disc } from "./decks";

type Pressed = { buffer: AudioBuffer; back?: AudioBuffer };
const shelf = new Map<string, Pressed>();
function pressed(d: Disc) {
  let disc = shelf.get(d.hash);
  if (!disc) {
    const bytes = bytesOf(d.pcm),
      each = (d.n + 1) >> 1,
      buffer = new AudioBuffer({
        length: d.n,
        sampleRate: d.rate,
        numberOfChannels: 2,
      });
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch),
        raw = unsqueeze(bytes, ch * each, d.n);
      for (let i = 0; i < d.n; i++) data[i] = raw[i] / 32767;
    }
    disc = { buffer };
  }
  // The last ones used stay ready.
  shelf.delete(d.hash);
  shelf.set(d.hash, disc);
  if (shelf.size > 8) shelf.delete(shelf.keys().next().value!);
  return disc;
}
/** Web Audio does not turn backwards, so a hand that pulls has its own copy. */
function backwards(d: Disc) {
  const disc = pressed(d);
  if (!disc.back) {
    disc.back = new AudioBuffer({
      length: d.n,
      sampleRate: d.rate,
      numberOfChannels: 2,
    });
    for (let ch = 0; ch < 2; ch++)
      disc.back
        .getChannelData(ch)
        .set(disc.buffer.getChannelData(ch).slice().reverse());
  }
  return disc.back;
}
const sameDisc = (a: Disc, b: Disc) =>
  a.hash === b.hash && a.from === b.from && a.to === b.to;
type Head = {
  disc: Disc;
  source: AudioBufferSourceNode;
  out: GainNode;
  /** It was at `pos` seconds of the disc at the time `at`, turning at `pace`. */
  at: number;
  pos: number;
  pace: number;
  reverse: boolean;
};
export function platters(
  c: BaseAudioContext,
  dry: AudioNode,
  delay: AudioNode,
) {
  const sides = [0, 1].map(() => {
    const low = c.createBiquadFilter(),
      high = c.createBiquadFilter(),
      fader = c.createGain(),
      echo = c.createGain();
    high.type = "highpass";
    fader.gain.value = echo.gain.value = 0;
    low.connect(high).connect(fader).connect(dry);
    fader.connect(echo).connect(delay);
    return {
      low,
      high,
      fader,
      echo,
      head: undefined as Head | undefined,
      held: false,
      bend: 0,
    };
  });
  function where(head: Head, time: number) {
    const { from, to } = head.disc,
      size = to - from,
      gone = head.pos - from + Math.max(0, time - head.at) * head.pace;
    return from + (((gone % size) + size) % size);
  }
  function lay(i: number, disc: Disc, pos: number, pace: number, at: number) {
    const source = c.createBufferSource(),
      out = c.createGain(),
      reverse = pace < 0,
      end = disc.n / disc.rate;
    source.buffer = reverse ? backwards(disc) : pressed(disc).buffer;
    source.loop = true;
    source.loopStart = reverse ? end - disc.to : disc.from;
    source.loopEnd = reverse ? end - disc.from : disc.to;
    source.playbackRate.value = Math.abs(pace);
    out.gain.setValueAtTime(0, at);
    out.gain.linearRampToValueAtTime(1, at + 0.004);
    source.connect(out).connect(sides[i].low);
    source.start(at, Math.max(0, reverse ? end - pos : pos));
    source.onended = () => out.disconnect();
    sides[i].head = { disc, source, out, at, pos, pace, reverse };
  }
  function lift(i: number, at: number, brake = false) {
    const head = sides[i].head;
    if (!head) return;
    const { source, out } = head,
      long = brake ? 0.45 : 0.004;
    if (brake) {
      source.playbackRate.setValueAtTime(Math.abs(head.pace), at);
      source.playbackRate.linearRampToValueAtTime(0.02, at + long);
    }
    out.gain.setValueAtTime(1, at);
    if (brake) out.gain.setValueAtTime(1, at + long * 0.7);
    out.gain.linearRampToValueAtTime(0, at + long);
    source.stop(at + long + 0.01);
    sides[i].head = undefined;
  }
  let plan: Decks | undefined;
  function update(next: Decks | undefined, at: number, initial = false) {
    if (next === plan && !initial) return;
    plan = next;
    if (!plan) return;
    const gains = gainsOf(plan);
    plan.sides.forEach((s, i) => {
      const { low, high, fader, echo } = sides[i],
        tone = toneOf(s.tone);
      const set = (x: AudioParam, v: number) =>
        initial ? (x.value = v) : x.setTargetAtTime(v, at, 0.016);
      set(fader.gain, gains[i]);
      set(echo.gain, s.echo / 100);
      set(low.frequency, tone.high);
      set(high.frequency, tone.low);
    });
  }
  function schedule(tick: number, at: number, bpm: number) {
    for (const i of [0, 1]) {
      const s = plan?.sides[i],
        side = sides[i];
      if (side.held) continue;
      const head = side.head;
      if (!s?.on || !s.clip) {
        lift(i, at, true);
        continue;
      }
      const pace = paceOf(s, bpm),
        disc = s.clip;
      if (!head || !sameDisc(head.disc, disc) || head.reverse) {
        // It comes in on the beat. One that is already turning, at once.
        if (!head && tick % 4) continue;
        const pos = s.sync ? placeOf(disc, tick) : disc.from;
        lift(i, at);
        lay(i, disc, pos, pace, at);
        continue;
      }
      const now = where(head, at),
        size = disc.to - disc.from,
        goal = s.sync ? placeOf(disc, tick) : now,
        gap = Math.abs(now - goal);
      if (Math.min(gap, size - gap) > 0.006 * pace) {
        lift(i, at);
        lay(i, disc, goal, pace, at);
      } else {
        if (pace !== head.pace)
          head.source.playbackRate.setValueAtTime(pace, at);
        Object.assign(head, { at, pos: goal, pace });
      }
    }
  }
  /* A hand on the disc. It moves the sound itself, and when it lets go the
     disc goes back to its place in the music. */
  function grab(i: number) {
    const side = sides[i],
      disc = plan?.sides[i].clip,
      now = c.currentTime;
    if (!disc) return;
    side.held = true;
    const pos = side.head ? where(side.head, now) : disc.from;
    lift(i, now);
    lay(i, disc, pos, 0.0001, now);
  }
  function turn(i: number, seconds: number, dt: number) {
    const side = sides[i],
      disc = plan?.sides[i].clip,
      now = c.currentTime;
    if (!side.held || !disc || !side.head) return;
    const size = disc.to - disc.from,
      pos =
        disc.from +
        ((((side.head.pos - disc.from + seconds) % size) + size) % size);
    const pace = Math.max(-6, Math.min(6, seconds / Math.max(0.004, dt)));
    if (pace < 0 !== side.head.reverse) {
      lift(i, now);
      lay(i, disc, pos, pace, now);
    }
    const rate = side.head.source.playbackRate;
    rate.cancelScheduledValues(now);
    rate.setTargetAtTime(Math.abs(pace), now, 0.008);
    rate.setTargetAtTime(0, now + 0.05, 0.02);
    // The hand says where it is. The sound only follows it.
    Object.assign(side.head, { pos, at: now, pace: 0 });
  }
  function free(i: number, turning: boolean) {
    const side = sides[i],
      now = c.currentTime;
    if (!side.held) return;
    side.held = false;
    const s = plan?.sides[i];
    if (!turning || !s?.on || !side.head) {
      lift(i, now);
      return;
    }
    // Out of time, it goes on from under the hand. In time, the next step
    // takes it to its place.
    if (!s.sync) {
      const pos = side.head.pos;
      lift(i, now);
      lay(i, s.clip!, pos, paceOf(s, 0), now);
    }
  }
  // One of the crate, tried by ear before it goes on a side.
  let trial: { source: AudioBufferSourceNode; at: number; long: number } | undefined;
  function hear(disc?: Disc, done?: () => void) {
    trial?.source.stop();
    trial = undefined;
    if (!disc) return;
    const source = c.createBufferSource(),
      out = c.createGain(),
      long = disc.to - disc.from;
    source.buffer = pressed(disc).buffer;
    out.gain.value = 0.55;
    source.connect(out).connect(dry);
    source.start(0, disc.from, long);
    const own = (trial = { source, at: c.currentTime, long });
    source.onended = () => {
      out.disconnect();
      if (trial === own) {
        trial = undefined;
        done?.();
      }
    };
  }
  return {
    hear,
    /** From 0 to 1, how much of it has been heard. */
    heard: () =>
      trial ? Math.min(1, (c.currentTime - trial.at) / trial.long) : null,
    update,
    schedule,
    grab,
    turn,
    free,
    /** Seconds into the disc, or nothing while it is still. */
    now(i: number, time = c.currentTime) {
      const head = sides[i].head;
      return head && (head.at <= time || sides[i].held)
        ? where(head, time)
        : undefined;
    },
  };
}
