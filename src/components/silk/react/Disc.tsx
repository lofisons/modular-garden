// A disc: an outline with its name over the hub and who it is by under it, in
// katakana. A cover is there if it is asked for. It turns by where its song is,
// so the hand that turns it moves the song, and the light on it stays put.
import { useEffect, useId, useMemo, useRef, type CSSProperties, type PointerEvent } from "react";
import { click, motion, wake } from "../core/clock.ts";
import { RADII, turned } from "../core/disc.ts";
import { FEEL } from "../core/body.ts";
import { katakana } from "../core/kana.ts";
import { usePaint } from "./Curves.tsx";
import { useDrag, usePlace } from "./motion.ts";
import type { LiveValue } from "./value.ts";

/** What a hand on a disc asks of the player: `turn` moves the song by seconds at once. */
export type Hand = { readonly held: boolean; grab: () => void; turn: (seconds: number, dt: number) => void; /** Seconds since it last moved. */ free: (still: number) => void };

/** A hand that turns something round: `around` gives its centre, `pace` the seconds of a turn. A touch that did not turn it is a press. */
export function useTurning(hand: Hand | undefined, pace: () => number, { onPress, back }: { onPress?: () => void; /** Escape: where the song was. */ back?: () => () => void } = {}) {
  return useDrag<HTMLElement>((e: PointerEvent<HTMLElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), cx = b.x + b.width / 2, cy = b.y + b.height / 2, n = e.currentTarget, restore = back?.();
    let { clientX: x, clientY: y, timeStamp: t } = e, gone = 0, on = false;
    if (!hand && !onPress) return null;
    return {
      move(m) {
        if (!hand) return;
        if (!on) {
          if (Math.hypot(m.clientX - x, m.clientY - y) < 4) return;
          on = true; n.dataset.held = ""; click(0.4); hand.grab();
        }
        const by = turned(cx, cy, x, y, m.clientX, m.clientY), s = by * pace();
        gone += s;
        hand.turn(s, (m.timeStamp - t) / 1000);
        ({ clientX: x, clientY: y, timeStamp: t } = m);
      },
      end(off, at) {
        delete n.dataset.held;
        if (!on) { if (!off) onPress?.(); return; }
        if (off) { hand!.free(1); restore ? restore() : hand!.turn(-gone, 1); return; }
        hand!.free((at - t) / 1000);
      },
    };
  });
}

/** Two bands of hairlines, the lamp's: they do not turn. */
const LIGHT = [-52, 128].map((mid) => { let d = ""; for (let a = -15; a <= 15; a += 2.5) { const r = ((mid + a) * Math.PI) / 180, k = 1 - Math.abs(a) / 40, from = 50 * (RADII.mirror + (1 - k) * 0.3), to = 50 * RADII.data * k ** 0.2; d += `M${(50 + Math.cos(r) * from).toFixed(2)} ${(50 + Math.sin(r) * from).toFixed(2)}L${(50 + Math.cos(r) * to).toFixed(2)} ${(50 + Math.sin(r) * to).toFixed(2)}`; } return d; }).join("");

export type DiscProps = {
  title: string; artist?: string;
  /** Its cover, a URL, in place of its words. */
  picture?: string;
  /** Where its song is, in seconds, and how many a turn takes. */
  now?: LiveValue; pace?: number; hand?: Hand;
  /** What it is: another one is laid down in its place. */
  id?: string | number;
  size?: number; className?: string; style?: CSSProperties;
};
export function Disc({ title, artist, picture, now, pace = 3.2, hand, id = title, size, className, style }: DiscProps) {
  const uid = useId(), root = useRef<HTMLDivElement>(null), small = size != null && size < 120, kana = useMemo(() => (artist ? katakana(artist) : ""), [artist]);
  const turn = usePaint<number | null, HTMLDivElement>(now, (n, v) => { n.style.transform = motion.still && !hand?.held ? "" : `rotate(${((((v ?? 0) / pace) % 1) * 360).toFixed(2)}deg)`; });
  const { r, paint } = usePlace(0, (v) => { const n = root.current; if (n) { n.style.setProperty("--up", v.toFixed(4)); n.toggleAttribute("data-landing", v > 0.02); } }, { feel: FEEL.travel });
  const last = useRef(id);
  useEffect(() => { if (last.current === id) return; last.current = id; r.snap(1); r.follow(0); wake(r, paint); }, [id, r, paint]);
  // a long name is written smaller, so that it stays over the hub
  const type = Math.min(5.3, 78 / Math.max(1, title.length)), under = Math.min(5.3, 100 / Math.max(1, kana.length * 1.15));
  return (
    <div ref={root} className={["cd-of", className].filter(Boolean).join(" ")} data-small={small || undefined} role="img" aria-label={artist ? `${title}, ${artist}` : title} style={{ ...(size && { width: size }), ...style } as CSSProperties}>
      <div className="cd-turns" ref={turn}>
        {picture ? <div className="cd-print" style={{ backgroundImage: `url("${picture}")` }} /> : null}
        {!small && <svg viewBox="0 0 100 100" aria-hidden="true">
          <defs><path id={`${uid}t`} d="M18.6 50A31.4 31.4 0 0 1 81.4 50" /><path id={`${uid}k`} d="M11.3 50A38.7 38.7 0 0 0 88.7 50" /><path id={`${uid}c`} d="M50 34.2a15.8 15.8 0 0 1 0 31.6a15.8 15.8 0 0 1 0-31.6" /></defs>
          {picture ? <text className="cd-code"><textPath href={`#${uid}c`} textLength="97">SILK · COMPACT DISC · DIGITAL AUDIO · {(artist ?? "").toUpperCase()} · </textPath></text>
            : <><text className="cd-name" fontSize={type} textAnchor="middle"><textPath href={`#${uid}t`} startOffset="50%">{title}</textPath></text>{kana && <text className="cd-kana" lang="ja" fontSize={under} textAnchor="middle"><textPath href={`#${uid}k`} startOffset="50%">{kana}</textPath></text>}</>}
        </svg>}
      </div>
      <svg className="cd-rings" viewBox="0 0 100 100" aria-hidden="true">
        {!small && picture && <path className="cd-light" d={LIGHT} />}
        <circle cx={50} cy={50} r={50} />{!small && !picture && <circle className="cd-hair" cx={50} cy={50} r={RADII.data * 50} />}<circle className={picture ? undefined : "cd-hair"} cx={50} cy={50} r={RADII.mirror * 50} />
        {!small && [0.295, 0.275, RADII.clear].map((f) => <circle key={f} className="cd-hair" cx={50} cy={50} r={f * 50} />)}<circle cx={50} cy={50} r={RADII.hole * 50} />
      </svg>
    </div>
  );
}
