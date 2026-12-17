// The phrase lane's and the automation lane's numbers.
// Run with `node --test lofisounds/core/*.test.mjs`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { autoAt, autoMove, autoNearest, autoPath, autoValue, phraseKey, phraseShare, phraseText, phraseTies } from "./lanes.ts";

test("a step's pitch sits on its share of the range, held to it", () => {
  assert.equal(phraseShare(0, -12, 24), 1 / 3);
  assert.equal(phraseShare(24, -12, 24), 1);
  assert.equal(phraseShare(40, -12, 24), 1);
  assert.equal(phraseShare(-30, -12, 24), 0);
});

test("a step's note is read with its sign, the minus a real one", () => {
  assert.equal(phraseText(0), "0");
  assert.equal(phraseText(7), "+7");
  assert.equal(phraseText(-5), "−5");
});

test("a tie runs from the step before into a slide, round the end, never from a rest", () => {
  const off = { on: false, note: 0 };
  const on = (note, slide = false) => ({ on: true, note, slide });
  assert.deepEqual(phraseTies([on(0), on(12, true), off, on(3, true)]), [{ from: 0, to: 1 }]);
  assert.deepEqual(phraseTies([on(0, true), off, off, on(5)]), [{ from: 3, to: 0 }]);
});

test("the keys on a step: arrows a semitone (an octave with shift), a and s their marks, Delete a rest", () => {
  const s = { on: true, note: 0, accent: false, slide: false };
  assert.deepEqual(phraseKey(s, "ArrowUp", false, -12, 24), { ...s, note: 1 });
  assert.deepEqual(phraseKey(s, "ArrowDown", true, -12, 24), { ...s, note: -12 });
  assert.deepEqual(phraseKey({ ...s, note: 20 }, "ArrowUp", true, -12, 24), { ...s, note: 24 });
  assert.deepEqual(phraseKey(s, "a", false, -12, 24), { ...s, accent: true });
  assert.deepEqual(phraseKey(s, "s", false, -12, 24), { ...s, slide: true });
  assert.deepEqual(phraseKey(s, "Delete", false, -12, 24), { ...s, on: false });
  assert.equal(phraseKey(s, "q", false, -12, 24), null);
  // a rest's arrows wake it
  assert.deepEqual(phraseKey({ ...s, on: false }, "ArrowUp", false, -12, 24), { ...s, note: 1 });
});

test("automation: straight lines between points, round the loop", () => {
  const pts = [[0, 0], [8, 1]];
  assert.equal(autoValue(pts, 16, 4), 0.5);
  assert.equal(autoValue(pts, 16, 12), 0.5);
  assert.equal(autoValue(pts, 16, 16), 0);
  assert.equal(autoValue([[5, 0.3]], 16, 0), 0.3);
  assert.ok(Number.isNaN(autoValue([], 16, 0)));
});

test("automation's line crosses the whole width, from the loop's value at its start to its end", () => {
  const d = autoPath([[4, 1], [12, 0]], 16, 160, 100);
  assert.ok(d.startsWith("M0 50"), d);
  assert.ok(d.includes("L40 0"), d);
  assert.ok(d.includes("L120 100"), d);
  assert.ok(d.endsWith("L160 50"), d);
});

test("a press finds the point under it, or the step and share where it lands", () => {
  const pts = [[0, 0], [8, 1]];
  assert.equal(autoNearest(pts, 16, 160, 100, 82, 2), 1);
  assert.equal(autoNearest(pts, 16, 160, 100, 40, 50), -1);
  assert.deepEqual(autoAt(43, 25, 16, 160, 100), [4, 0.75]);
  assert.deepEqual(autoAt(500, -20, 16, 160, 100), [15, 1]);
});

test("a point moved keeps the points in order and one to a step: it takes the place of one it lands on", () => {
  const pts = [[0, 0], [4, 0.5], [8, 1]];
  assert.deepEqual(autoMove(pts, 1, [6, 0.2]), { points: [[0, 0], [6, 0.2], [8, 1]], index: 1 });
  assert.deepEqual(autoMove(pts, 0, [8, 0.4]), { points: [[4, 0.5], [8, 0.4]], index: 1 });
});
