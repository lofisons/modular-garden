// A wheel seen from the front: its ridges crowd together towards the edges,
// because they go round. Angles in degrees, 0 facing the hand, up positive.

/** How far a wheel turns from one end to the other. */
export const TURN = 110;
const EVERY = 9, SEEN = 82;

/** Where something at `angle` is seen, from the middle, on a wheel of radius `r`: up is negative, as on a screen. */
export const seen = (angle: number, r: number) => -r * Math.sin((Math.min(90, Math.max(-90, angle)) * Math.PI) / 180);

/** The angle of the mark at a share of the travel. */
export const mark = (share: number) => (share - 0.5) * TURN;

/** The ridges in sight with the wheel at `share`. Always as many or one fewer than `RIDGES`. */
export function ridges(share: number, r: number): number[] {
  const out: number[] = [], turn = mark(share), first = Math.ceil((-SEEN - turn) / EVERY);
  // the mark takes the place of ridge 0
  for (let k = first; k * EVERY + turn <= SEEN; k++) if (k) out.push(seen(k * EVERY + turn, r));
  return out;
}
export const RIDGES = Math.floor((2 * SEEN) / EVERY) + 1;
