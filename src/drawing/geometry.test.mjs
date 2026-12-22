import { test } from "node:test";
import assert from "node:assert/strict";
import { knob, keyboard, keys } from "./geometry.ts";

test("a knob has eleven ticks, three of them long, around its ring", () => {
  const k = knob(44, 0.5);
  assert.equal(k.ticks.length, 11);
  assert.deepEqual(k.ticks.filter((t) => t.long).length, 3);
  assert.equal(knob(32, 0.5).ticks.length, 3, "a small knob keeps its three long ticks");
});

test("a knob (2.0) is a cap inside its ticks, with the travel round the outside", () => {
  const k = knob(56, 0.5);
  assert.equal(k.ring.r, 15, "the cap, outline and all, is the knob less 24 px: room for the ticks and the travel");
  assert.equal(k.arc, 26.5, "the travel runs along the knob's edge");
  for (const t of k.ticks) {
    const far = Math.hypot(t.to[0] - 28, t.to[1] - 28), near = Math.hypot(t.from[0] - 28, t.from[1] - 28);
    assert.ok(near > k.ring.r + 2 && far < k.arc - 1.5, "each tick sits between the cap and the travel");
  }
  assert.match(k.shade, /^M.* A15 15 0 0 1 .*Z$/, "the cap's lower right is shaded, as one flat segment");
  assert.ok(knob(32, 0.5).ring.r >= 7, "a small knob keeps a cap a needle can be read in");
});

test("a knob's ticks are the board's: all eleven as long, 4 px, each a wedge of a degree and a half", () => {
  for (const size of [56, 84, 132]) {
    const k = knob(size, 0.5), c = size / 2;
    for (const t of k.ticks) {
      const far = Math.hypot(t.to[0] - c, t.to[1] - c), near = Math.hypot(t.from[0] - c, t.from[1] - c);
      assert.ok(Math.abs(near - (c - 8.5)) < 1e-9 && Math.abs(far - (c - 4.5)) < 1e-9, `a tick of a ${size} px knob`);
    }
    assert.ok(Math.abs(k.tick - ((c - 6.5) * 1.5 * Math.PI) / 180) < 1e-9, "as wide as its wedge");
  }
  assert.ok(knob(132, 0.5).tick > knob(56, 0.5).tick, "a big knob's ticks are heavier");
  assert.ok(knob(36, 0.5).tick >= 0.5, "never thinner than can be printed");
});

test("under 56 px a knob keeps a cap a hand can read: the cap and the ticks give way together", () => {
  for (const size of [36, 40, 44, 48]) {
    const k = knob(size, 0.5), c = size / 2, pure = c - 13;
    assert.ok(k.ring.r > pure, `a ${size} px knob's cap is bigger than the knob less 24 px`);
    assert.ok(k.ring.r >= 7);
    const near = Math.hypot(k.ticks[3].from[0] - c, k.ticks[3].from[1] - c), far = Math.hypot(k.ticks[3].to[0] - c, k.ticks[3].to[1] - c);
    assert.ok(near - (k.ring.r + 1) >= 2.9, "the ticks clear the cap's hard shadow");
    assert.ok(far - near > 2.49 && Math.abs(far - (c - 4.5)) < 1e-9, "and still end where the travel begins");
  }
  assert.ok(knob(44, 0.5).ring.r > knob(40, 0.5).ring.r - 2 && knob(55, 0.5).ring.r <= knob(56, 0.5).ring.r + 0.6, "with no jump at 56");
});

test("a knob's needle stops a pixel short of the cap's outline; a big knob prints heavier", () => {
  const k = knob(56, 0.5);
  assert.deepEqual(k.needleUp, { from: [28, 28], to: [28, 15] });
  assert.deepEqual([k.needleW, k.shadow], [2.5, 2]);
  const big = knob(132, 0.64);
  assert.equal(big.ring.r, 53);
  assert.deepEqual([big.needleW, big.shadow], [3, 3]);
});

test("the travel grows from the anchor, and is empty at it", () => {
  assert.equal(knob(44, 0).travel, "");
  assert.match(knob(44, 1).travel, /^M.* A20.5 20.5 0 1 1 /, "the whole sweep is the large arc");
  assert.equal(knob(44, 0.5, 0.5).travel, "", "a pan in the middle draws nothing");
  assert.notEqual(knob(44, 0.2, 0.5).travel, "");
});

test("a value outside the travel, or not a number, draws at an end and never breaks the path", () => {
  assert.equal(knob(44, 2).travel, knob(44, 1).travel);
  assert.equal(knob(44, NaN).travel, "");
  assert.ok(!knob(44, NaN, NaN).travel.includes("NaN"));
});

test("a keyboard's black keys sit between their white ones", () => {
  const k = keyboard(48, 1);
  assert.deepEqual(k.whites, [48, 50, 52, 53, 55, 57, 59, 60]);
  assert.deepEqual(k.blacks.map((b) => b.pitch), [49, 51, 54, 56, 58]);
  assert.deepEqual(k.blacks.map((b) => b.at), [1, 2, 4, 5, 6]);
});

test("an 88-key piano runs from A0 to C8, with 52 white keys and 36 black", () => {
  const k = keys(21, 108);
  assert.equal(k.whites.length, 52);
  assert.equal(k.blacks.length, 36);
  assert.equal(k.whites[0], 21);
  assert.equal(k.whites.at(-1), 108);
  assert.deepEqual(k.blacks[0], { pitch: 22, at: 1 }, "A#0 between A0 and B0");
  assert.deepEqual(keyboard(60, 2), keys(60, 84), "a keyboard from C is the keys from C to C");
  assert.equal(keys(61, 63).whites[0], 62, "a black key at an end is left out");
});
