import { expect, it } from "vitest";
import { BarClock, toStep } from "../src/barClock";
import { Memory, captureWave } from "../src/harvest";
function bar(clock: BarClock, at: number, bpm: number) {
  const dt = 15 / bpm;
  for (let i = 0; i < 16; i++) clock.pulse(i, at + i * dt, dt);
  return at + dt * 16;
}
it("never cuts through a bar or includes a future downbeat", () => {
  const clock = new BarClock();
  let t = bar(clock, 0.09, 120);
  expect(clock.cut(1, t - 0.01, 0)).toBeUndefined();
  t = bar(clock, t, 60);
  bar(clock, t, 90);
  const cut = clock.cut(8, t + 0.5, 0)!;
  expect(cut.bars).toBe(2);
  expect(cut.from).toBe(0.09);
  expect(cut.to).toBeCloseTo(6.09);
  expect(toStep(cut, 3.215)).toBeCloseTo(20.5);
  expect(toStep(cut, 6.09)).toBe(32);
  expect(clock.cut(8, t + 0.5, 1)?.bars).toBe(1);
});
it("starts a new span after a mid-bar launch or a missing beat", () => {
  const clock = new BarClock();
  bar(clock, 0, 120);
  for (let i = 0; i < 4; i++) clock.pulse(i, 2 + i * 0.125, 0.125);
  bar(clock, 2.5, 120);
  expect(clock.cut(8, 4.5, 0)?.bars).toBe(1);
  expect(clock.cut(8, 4.5, 0)?.from).toBe(2.5);
  for (let i = 0; i < 16; i++)
    if (i !== 4) clock.pulse(i, 4.5 + i * 0.125, 0.125);
  expect(clock.cut(8, 6.5, 0)?.to).toBe(4.5);
});
it("keeps the last 32 full bars after a long repeating set", () => {
  const clock = new BarClock();
  let t = 0;
  for (let i = 0; i < 10000; i++) t = bar(clock, t, 76);
  const end = t;
  bar(clock, t, 76);
  const cut = clock.cut(32, end + 0.03, 0)!;
  expect(cut.bars).toBe(32);
  expect(cut.to - cut.from).toBeCloseTo((240 * 32) / 76);
});
it("maps note lengths across tempo changes and keeps held notes without future or muted attacks", () => {
  const m = new Memory();
  bar(m.clock, 0.1, 120);
  bar(m.clock, 2.1, 60);
  const play = (at: number, end: number, n: number, audible = true) =>
    m.add({ id: 0, at, end, n, v: 0.7, audible });
  play(0, 0.35, 48);
  play(1.85, 2.6, 60);
  play(2.1, 2.4, 72, false);
  play(3.225, 4.1, 73);
  play(5.85, 8.5, 76);
  play(6.1, 7, 64);
  m.close(6.8);
  const cut = m.lastBars(8)!;
  const result = m.print(8, 94, undefined, cut)!;
  expect(result.bars).toBe(2);
  expect(result.events.map((e) => [e.n, e.at, e.len])).toEqual([
    [48, 0, 2],
    [60, 14, 4],
    [73, 20.5, 3.5],
    [76, 31, 1],
  ]);
  expect(m.print(1, 120)?.events.some((e) => e.n === 64)).toBe(true);
  expect(() => m.audio(8, cut)).toThrow(/Falta audio/);
});
it("slices successive stereo blocks on sample boundaries, down to the last frame", async () => {
  const m = new Memory();
  const context = {
    state: "running",
    sampleRate: 1000,
    currentTime: 0,
    createScriptProcessor: () => tap,
  } as unknown as AudioContext;
  const tap = {
    onaudioprocess: null as
      | null
      | ((
          e: Pick<AudioProcessingEvent, "inputBuffer" | "playbackTime">,
        ) => void),
    connect: () => {},
    disconnect: () => {},
  };
  const node = {
    connect: () => tap,
    disconnect: () => {},
  } as unknown as AudioNode;
  await m.connect(context, node);
  for (let i = 0; i < 6; i++) {
    const l = new Float32Array(500),
      r = new Float32Array(500);
    for (let j = 0; j < 500; j++) {
      l[j] = (i * 500 + j) / 32767;
      r[j] = -l[j];
    }
    tap.onaudioprocess!({
      playbackTime: i * 0.5,
      inputBuffer: {
        getChannelData: (channel: number) => (channel ? r : l),
      } as AudioBuffer,
    });
  }
  bar(m.clock, 0.101, 120);
  m.close(2.4);
  const bytes = await m.audio(0, m.lastBars(1)).blob.arrayBuffer();
  const data = new DataView(bytes);
  expect(bytes.byteLength).toBe(44 + 2000 * 4);
  expect(data.getInt16(44, true)).toBe(101);
  expect(data.getInt16(bytes.byteLength - 2, true)).toBe(-2100);
});

const packet = (at: number, length = 100) => ({
  at,
  left: new Float32Array(length).fill(0.6),
  right: new Float32Array(length).fill(-0.3),
});
it("keeps every frame when one packet's clock is off between matching neighbours", async () => {
  const { blob, missingMs } = captureWave(
    [packet(0), packet(120), packet(200)],
    10000,
    0,
    300,
  );
  expect(missingMs).toBe(0);
  const data = new DataView(await blob.arrayBuffer());
  for (let i = 0; i < 300; i++)
    expect(data.getInt16(44 + i * 4, true)).toBe(Math.round(0.6 * 32767));
});
it("keeps the beat across dropouts and fades only the edges without changing the source", async () => {
  const source = [packet(0), packet(130), packet(230)];
  const { blob, missingMs } = captureWave(source, 10000, 0, 330);
  expect(missingMs).toBe(3);
  const data = new DataView(await blob.arrayBuffer());
  expect(data.byteLength).toBe(44 + 330 * 4);
  const left = (i: number) => data.getInt16(44 + i * 4, true);
  expect(left(79)).toBe(Math.round(0.6 * 32767));
  expect(left(90)).toBeLessThan(left(80));
  expect(left(90)).toBeGreaterThan(left(99));
  for (let i = 99; i <= 130; i++) expect(left(i)).toBe(0);
  expect(left(150)).toBe(left(79));
  expect(source[0].left[99]).toBeCloseTo(0.6);
  expect(data.getInt16(46 + 150 * 4, true)).toBe(Math.round(-0.3 * 32767));
});
it("cuts rests without confusing a note's silence with a lost block", () => {
  const block = packet(0);
  block.left.fill(0);
  block.right.fill(0);
  expect(captureWave([block], 10000, 12, 51).missingMs).toBe(0);
  expect(() => captureWave([block], 10000, 105, 117)).toThrow(/No hay audio/);
});

it("keeps the order of successive quanta stamped with the same device time", async () => {
  const frames = [
    packet(0, 3712),
    packet(3584, 128),
    packet(3584, 128),
    packet(3968, 4096),
  ];
  frames[1].left.fill(0.25);
  frames[2].left.fill(-0.5);
  const { blob, missingMs } = captureWave(frames, 44100, 3712, 4096);
  const view = new DataView(await blob.arrayBuffer());
  expect(missingMs).toBe(0);
  expect(view.getInt16(44, true)).toBe(Math.round(0.25 * 32767));
  expect(view.getInt16(44 + 128 * 4, true)).toBe(Math.round(-0.5 * 32767));
  expect(view.getInt16(44 + 256 * 4, true)).toBe(Math.round(0.6 * 32767));
  expect(
    captureWave(
      frames.filter((_, i) => i !== 2),
      44100,
      3712,
      4096,
    ).missingMs,
  ).toBe(Math.ceil(128000 / 44100));
});
