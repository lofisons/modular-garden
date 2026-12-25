// Kinu's fader, printed: a grooved cap on lofisounds' dB law. And its kin that
// runs across: free, as a crossfader, or with places, as an octave switch.
import { useLayoutEffect, useMemo, useRef, type CSSProperties, type RefObject } from "react";
import { dbTaper, dbText, faderMarks } from "../../lofisounds/core/geometry";
import type { LevelSource } from "../../lofisounds/core/level";
import { Fader as F } from "../../lofisounds/primitives/fader/react";
import type { FaderPublicState } from "../../lofisounds/primitives/fader/core";
import type { Touch } from "../../lofisounds/primitives/primitive";
import { FEEL } from "../core/body.ts";
import { lean } from "../core/caps.ts";
import { click } from "../core/clock.ts";
import { Figure } from "./Figure.tsx";
import { Level } from "./Level.tsx";
import { useBody, usePlace } from "./motion.ts";
import { useGesture, type Gesture } from "./value.ts";
import { say } from "../core/words.ts";

export type CapFinish = "grip" | "bone" | "metal";

/** +3 dB at the top, −∞ at the foot. */
const TAPER = dbTaper(1.4125, -60);
const DB: Touch = { fine: 0.2, wheel: "focus", detent: { value: 0, width: 0.008 } };
const inDb = (v: number) => `${dbText(v)} dB`;
const readDb = (s: string) => (/^[-−]?(inf|∞)/i.test(s) ? -60 : null);

export type FaderProps = Gesture<number> & {
  label: string;
  /** In dB, on the taper. */
  value: number;
  defaultValue?: number;
  taper?: ReturnType<typeof dbTaper>;
  /** In its own unit, and what each says when that is not dB. */
  marks?: readonly (number | readonly [at: number, word: string])[];
  /** The live level of what it sets, beside it. */
  level?: LevelSource;
  /** Both sides of it, for a bus or the master. */
  stereo?: boolean;
  /** Its height in px. */
  length?: number;
  finish?: CapFinish;
  format?: (value: number) => string;
  parse?: (text: string) => number | null;
  figure?: boolean;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
};

const MARKS = [3, 0, -5, -10, -20, -60];

export function Fader({ label, value, defaultValue = 0, taper = TAPER, marks = MARKS, level, stereo = false, length = 208, finish = "grip", format = inDb, parse = readDb, figure = true, disabled = false, className, style, ...gesture }: FaderProps) {
  const act = useGesture(gesture);
  const drawn = useMemo(() => faderMarks(taper, marks.map((m) => (typeof m === "number" ? m : m[0]))).map((m, i) => { const own = marks[i]; return typeof own === "number" ? m : { ...m, text: own[1] }; }), [taper, marks]);
  return (
    <F.Root
      className={className ? `strip ${className}` : "strip"}
      style={{ "--tall": `${length}px`, ...style } as CSSProperties}
      orientation="vertical"
      value={value} min={taper.min} max={taper.max} step={0.1} largeStep={3} defaultValue={defaultValue}
      scale={taper.scale} touch={DB} disabled={disabled}
      onValueChange={act.change} onValueCommitted={act.commit}
    >
      {(s: FaderPublicState) => (
        <>
          <div className="pair">
            <div className="fader" data-finish={finish} data-held={s.dragging ? "" : undefined} aria-disabled={disabled || undefined}>
              <div className="groove" />
              <Riding at={s.share} held={s.dragging && s.travel != null} pressed={s.dragging} upright />
              {drawn.map((m) => (
                <span key={m.db} className={m.db === 0 ? "mark zero" : "mark"} aria-hidden="true" style={{ bottom: `calc(23px + (100% - 46px) * ${m.share})` }}>{m.text}</span>
              ))}
              <F.Control className="hit">
                <F.Thumb className="seat" aria-label={label} getAriaValueText={(_: string, v: number) => format(v)} />
              </F.Control>
            </div>
            {level && (stereo ? <><Level source={level} side={0} /><Level source={level} side={1} /></> : <Level source={level} />)}
          </div>
          {figure && <Figure label={`${label}, ${say("valor", "value")}`} value={s.value} min={taper.min} max={taper.max} format={format} parse={parse} disabled={disabled} onValue={act.set} />}
        </>
      )}
    </F.Root>
  );
}

// a glide spans the way and carries its rider at one end: across, the far one, so it never reaches past the page
const PX = { up: 46, across: 30 };
/** The cap, its foot and its second ink, on the way to where they are. */
function Riding({ at, ink = at, held, pressed, upright = false }: { at: number; ink?: number; held: boolean; pressed: boolean; upright?: boolean }) {
  const cap = useRef<HTMLDivElement>(null), slip = useRef<HTMLDivElement>(null), run = useRef<HTMLDivElement>(null), rider = useRef<HTMLDivElement>(null);
  const move = (n: RefObject<HTMLDivElement | null>, p: number) => {
    if (n.current) n.current.style.transform = upright ? `translateY(calc(${(-p).toFixed(5)} * (100% - ${PX.up}px)))` : `translateX(calc(${(p - 1).toFixed(5)} * (100% - ${PX.across}px)))`;
  };
  const body = useBody(5, 1, (z) => rider.current?.style.setProperty("--z", z.toFixed(3)));
  useLayoutEffect(() => (pressed ? body.press() : body.release()), [pressed, body]);
  usePlace(at, (p) => move(cap, p), { feel: FEEL.travel, held });
  usePlace(ink, (p, slipping) => {
    move(slip, p);
    if (slip.current) slip.current.style.visibility = slipping ? "" : "hidden";
    if (run.current) run.current.style.transform = `scaleY(${Math.min(1, Math.max(0, p)).toFixed(4)})`;
  });
  return (
    <>
      {upright && <div className="run" ref={run} />}
      <div className="glide" ref={cap}>
        <div className="rider" ref={rider}>
          <div className="foot" />
          <div className="cap" />
        </div>
      </div>
      <div className="glide" ref={slip}>
        <div className="rider"><div className="ghost" /></div>
      </div>
    </>
  );
}

const CROSS: Touch = { fine: 0.2, wheel: "focus", detent: { value: 0, width: 0.012 } };
const PLACES: Touch = { reset: false, wheel: "focus" };
const TENTHS = Array.from({ length: 11 }, (_, i) => i / 10);

type Shared = { label: string; finish?: CapFinish; disabled?: boolean; className?: string; style?: CSSProperties };
export type CrossfaderProps = Shared & Gesture<number> & {
  /** From −50 (all the first) to 50 (all the second). It stops a moment at 0. */
  value: number;
  format?: (value: number) => string;
};

export function Crossfader({ label, value, format = String, finish = "grip", disabled = false, className, style, ...gesture }: CrossfaderProps) {
  const act = useGesture(gesture);
  return (
    <F.Root
      className={className ? `slide ${className}` : "slide"} data-finish={finish} style={style} orientation="horizontal"
      value={value} min={-50} max={50} step={1} largeStep={10} defaultValue={0} touch={CROSS} disabled={disabled}
      onValueChange={act.change} onValueCommitted={act.commit}
    >
      {(s: FaderPublicState) => <Across s={s} label={label} at={s.share} ticks={TENTHS} long={(i) => i % 5 === 0} say={format} held={s.dragging && s.travel != null} />}
    </F.Root>
  );
}

export type SlideProps<T extends string> = Shared & Gesture<T> & { options: readonly T[]; value: T; defaultValue?: T };

/** A cap with places: it leans to the hand and clicks into the next. */
export function Slide<T extends string>({ label, options, value, defaultValue, finish = "grip", disabled = false, className, style, ...gesture }: SlideProps<T>) {
  const act = useGesture(gesture), last = options.length - 1;
  const ticks = useMemo(() => options.map((_, i) => i / last), [options, last]);
  return (
    <F.Root
      className={className ? `slide stepped ${className}` : "slide stepped"} data-finish={finish} style={style} orientation="horizontal"
      value={options.indexOf(value)} min={0} max={last} step={1} largeStep={1}
      defaultValue={defaultValue == null ? 0 : options.indexOf(defaultValue)} touch={PLACES} disabled={disabled}
      onValueChange={(i: number) => { click(1); act.change(options[i]); }}
      onValueCommitted={(i: number) => act.commit(options[i])}
    >
      {(s: FaderPublicState) => (
        <Across s={s} label={label} at={s.dragging && s.travel != null ? lean(s.travel * last, options.length, 0.5).drawn / last : s.share} ticks={ticks} long={() => true} say={(i) => options[Math.round(i)]} held={false} />
      )}
    </F.Root>
  );
}

function Across({ s, label, at, ticks, long, say, held }: { s: FaderPublicState; label: string; at: number; ticks: readonly number[]; long: (i: number) => boolean; say: (v: number) => string; held: boolean }) {
  return (
    <>
      <div className="ticks" aria-hidden="true">{ticks.map((t, i) => <i key={t} className={long(i) ? "long" : undefined} style={{ left: `${t * 100}%` }} />)}</div>
      <div className="groove" />
      <div className="way"><Riding at={at} held={held} pressed={s.dragging} /></div>
      <F.Control className="hit">
        <F.Thumb className="seat" aria-label={label} getAriaValueText={(_: string, v: number) => say(v)} />
      </F.Control>
    </>
  );
}
