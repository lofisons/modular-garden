// Steps set round a circle, the first at the top: how far out each stands is its
// note. Without a DOM: places, the line through them, and what a hand asks for.
export type Steps = readonly (number | null)[];
/** From the middle, as a share of the radius: a rest, the lowest and the highest. */
export const OUT = { rest: 0.36, low: 0.46, high: 0.86 };
export const outOf = (v: number | null, range: number) => (v == null ? OUT.rest : OUT.low + ((OUT.high - OUT.low) * v) / range);
/** What a hand this far out asks for: well inside, silence. */
export const stepAt = (out: number, range: number) => (out < (OUT.rest + OUT.low) / 2 ? null : Math.min(range, Math.max(0, Math.round(((out - OUT.low) / (OUT.high - OUT.low)) * range))));
export const angleOf = (step: number, count: number) => (step / count) * Math.PI * 2;
/** On a screen: 0 up, going round as a clock does. */
export const spot = (angle: number, r: number): [number, number] => [r * Math.sin(angle), -r * Math.cos(angle)];

/** How far out the line is at any `at` between steps: it goes through all of them and closes. */
export function between(outs: readonly number[], at: number): number {
  const n = outs.length, i = Math.floor(at), t = at - i, p = (k: number) => outs[(((i + k) % n) + n) % n], [a, b, c, d] = [p(-1), p(0), p(1), p(2)];
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
export function trail(outs: readonly number[], radius: number, fine = 10): string {
  const n = outs.length;
  return Array.from({ length: n * fine }, (_, i) => { const at = i / fine, [x, y] = spot(angleOf(at, n), between(outs, at) * radius); return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; }).join("") + "Z";
}
/** All of them `by` places on: the last goes round to the first. */
export const rolled = <T>(steps: readonly T[], by: number) => steps.map((_, i) => steps[(((i - by) % steps.length) + steps.length) % steps.length]);
