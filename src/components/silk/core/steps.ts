// A step and what a hand does to a lane of them. No DOM.

/** `force` 0 is an empty step. `chance` and `repeat` stay when it is emptied, for when it comes back. */
export type Step = { force: number; chance?: number; repeat?: number };

/** What a new step strikes with, and an accented one. */
export const NORMAL = 0.8, ACCENT = 1;
/** The softest a step can be and still be one. */
export const SOFTEST = 0.1;

const near = (v: number) => Math.round(Math.min(1, Math.max(SOFTEST, v)) * 20) / 20;

/** A press: an empty step is inked, one already as asked is emptied. */
export const pressed = (s: Step, accent: boolean): Step => (s.force && (!accent || s.force >= ACCENT) ? { ...s, force: 0 } : { ...s, force: accent ? ACCENT : NORMAL });

/** Up or down from a force, in px: 90 is the whole of it. */
export const pulled = (from: number, px: number) => near((from || NORMAL) + px / 90);

/** One notch, for the keyboard. */
export const nudged = (s: Step, by: 1 | -1): Step => (s.force ? { ...s, force: near(s.force + by * 0.05) } : s);

/** What a sweep from step to step passed over, both ends in: a quick hand jumps some. */
export const swept = (from: number, to: number) => Array.from({ length: Math.abs(to - from) + 1 }, (_, k) => from + Math.sign(to - from) * k);
