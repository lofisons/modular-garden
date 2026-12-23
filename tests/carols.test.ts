import { expect, test } from "vitest";
import { carolBook, carols, looks, round, wear, worn } from "../src/carols";
import { examples } from "../src/examples";
import { decode, encode } from "../src/project";

test("every carol opens as a song and sings what is written", () => {
  for (const carol of carols) {
    const book = carolBook(carol),
      last = carol.parts.length - 1;
    expect(decode(encode(book))).toEqual(decode(encode(decode(encode(book)))));
    expect(book.scenes.length).toBeLessThanOrEqual(12);
    book.scenes.forEach((scene, k) => {
      const part = carol.parts[k ? ((k - 1) % last) + 1 : 0];
      const sung = Object.entries(scene.patch.garden!.tracks[0].cells).flatMap(
        ([at, hits]) => hits!.map((h) => [+at, h.n, h.len]),
      );
      expect(sung).toEqual(part.lead);
    });
  }
});
test("a look changes the sound and leaves the notes", () => {
  const p = examples[0].patch;
  for (const look of looks) {
    const next = wear(p, look);
    expect(worn(next)).toBe(look);
    expect(next.garden).toBe(p.garden);
    expect([next.steps, next.bpm, next.root]).toEqual([p.steps, p.bpm, p.root]);
    expect(next.kit!.rows[7].clip!.name).toBe("Cascabel");
  }
  expect(p.kit!.rows[7].clip).toBeUndefined();
});
test("a round sings every carol and leaves the new year for the end", () => {
  const list = round();
  expect(new Set(list).size).toBe(carols.length);
  expect(list.at(-1)!.name).toBe("auld-lang-syne");
});
