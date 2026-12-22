import { it, expect } from "vitest";
import { midi } from "../src/exports";
import { examples } from "../src/examples";
import { defaults, type Printed } from "../src/music";

async function decode(data: Blob) {
  const bytes = new Uint8Array(await data.arrayBuffer()),
    d = new DataView(bytes.buffer);
  const tracks: number[][][] = [];
  let i = 14;
  for (let count = 0; count < d.getUint16(10); count++) {
    const end = i + 8 + d.getUint32(i + 4);
    i += 8;
    let t = 0;
    const events: number[][] = [];
    function vlq() {
      let v = 0;
      do {
        v = (v << 7) | (bytes[i] & 127);
      } while (bytes[i++] & 128);
      return v;
    }
    while (i < end) {
      t += vlq();
      const code = bytes[i++];
      if (code === 255) {
        i++;
        const length = vlq();
        i += length;
      } else events.push([t, code, bytes[i++], bytes[i++]]);
    }
    expect(i).toBe(end);
    tracks.push(events);
  }
  expect(i).toBe(bytes.length);
  return tracks;
}
it("keeps the intro pad by itself, then brings drums into the second section on ch. 10", async () => {
  const [, lead, pad, bass, drums, air] = await decode(
    midi(examples[0].scenes),
  );
  expect(pad[0][0]).toEqual(0);
  for (const track of [lead, bass, drums])
    expect(track[0][0]).toBeGreaterThanOrEqual(3840);
  expect(drums[0].slice(1, 3)).toEqual([153, 36]);
  expect(air).toEqual([]);
});
it("closes repeated unisons in time order, even when their original order differs", async () => {
  const events: Printed[] = [3, 0, 0].map((at, i) => ({
    at,
    len: 4,
    id: 0,
    n: 60,
    v: i === 1 ? 1 : 0.6,
  }));
  const patch = {
    ...defaults,
    print: { bars: 1, events: events.sort((a, b) => a.at - b.at) },
  };
  const [, lead] = await decode(
    midi([{ title: "A", bars: 1, repeats: 1, patch }]),
  );
  expect(lead).toEqual([
    [0, 144, 60, 127],
    [360, 128, 60, 0],
    [360, 144, 60, 76],
    [840, 128, 60, 0],
  ]);
});
