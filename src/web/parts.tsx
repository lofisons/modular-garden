import { tr } from "../language";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Knob,
  numbers,
  Picker,
  Reel,
  Segment,
  type HitSource,
  type LiveValue,
} from "../components/silk/react";
import { useLevels, type LevelSource } from "../levels";
import { descriptions, original, sounds, type Timbre } from "../instruments";
import { names } from "../roots";
import type { Player } from "../player";
import type { Gesture, PanelProps } from "../kit";

/* What every panel of the web is made of: its parts, and how the numbers of
   the session reach the pieces of Silk. */

export type Part = {
  id: string;
  /** For the tabs of a phone. */
  short: string;
  title: string;
  aside?: ReactNode;
  body: ReactNode;
  /** Always in sight, over the tabs or under them. */
  fixed?: "top" | "foot";
  /** Without its plate: it is one piece. */
  bare?: boolean;
};
/** The parts of a panel. With room, all of them. On a phone, the fixed ones
    and one more, so that nothing that is being played leaves the screen. */
export function Page({ name, parts, initial }: { name: string; parts: Part[]; initial?: string }) {
  const tabs = parts.filter((p) => !p.fixed);
  const [open, show] = useState(initial ?? tabs[0]?.id);
  const there = tabs.some((p) => p.id === open) ? open : tabs[0]?.id;
  const draw = (p: Part) => (
    <section
      key={p.id}
      className="part-of"
      data-part={p.id}
      data-fixed={p.fixed}
      data-bare={p.bare || undefined}
      data-open={p.id === there || undefined}
      style={{ gridArea: p.id }}
    >
      <header className="part-head">
        <h2 className="legend">
          {!p.fixed && String(tabs.indexOf(p) + 1).padStart(2, "0") + " / "}
          {p.title}
        </h2>
        {p.aside && <div className="part-aside">{p.aside}</div>}
      </header>
      {p.body}
    </section>
  );
  return (
    <article className="page-of" data-page={name}>
      {parts.map((p) => (p.fixed === "top" ? draw(p) : null))}
      {tabs.length > 1 && (
        <Segment
          className="page-tabs"
          label={tr("Partes")}
          options={tabs.map((p) => ({ value: p.id, label: p.short }))}
          value={there}
          onValueChange={show}
        />
      )}
      {parts.map((p) => (p.fixed ? null : draw(p)))}
      {parts.map((p) => (p.fixed === "foot" ? draw(p) : null))}
    </article>
  );
}

type DialProps = Gesture & {
  label: string;
  value: number;
  set: (n: number) => void;
  lo?: number;
  hi?: number;
  step?: number;
  unit?: string;
  size?: number;
  format?: (v: number) => string;
  home?: number;
  scale?: ComponentProps<typeof Knob>["scale"];
  live?: LiveValue;
  style?: CSSProperties;
};
/** A knob of the instrument: a gesture is one step of Undo. */
export function Dial({
  label,
  value,
  set,
  lo = 0,
  hi = 100,
  step = 1,
  unit = "%",
  size = 52,
  begin,
  end,
  format,
  home,
  ...rest
}: DialProps) {
  return (
    <div className="dial-of" data-mg={label}>
      <Knob
        {...rest}
        label={tr(label)}
        value={value}
        min={lo}
        max={hi}
        step={step}
        defaultValue={home}
        anchor={lo < 0 && hi > 0 ? 0 : undefined}
        size={size}
        format={format ?? ((v) => Math.round(v * 100) / 100 + unit)}
        onGestureStart={begin}
        onValueCommitted={end}
        onValueChange={set}
      />
    </div>
  );
}

type TurnProps<T extends string | number> = Partial<Gesture> & {
  label: string;
  options: readonly T[];
  value: T;
  set: (value: T) => void;
  format?: (value: T) => string;
  write?: boolean;
  width?: number;
  disabled?: boolean;
};
/** One of many, by scrolling: a gesture is one step of Undo. */
export function Turn<T extends string | number>({
  begin,
  end,
  set,
  options,
  value,
  format,
  width,
  ...rest
}: TurnProps<T>) {
  // A value from an older garden is kept until another is chosen.
  const all = useMemo(
    () => (options.includes(value) ? options : [value, ...options]),
    [options, value],
  );
  const long = Math.max(
    ...all.map((x) => (format ? format(x) : String(x)).length),
  );
  return (
    <Reel
      {...rest}
      options={all}
      value={value}
      format={format}
      width={width ?? Math.max(58, Math.min(150, long * 10 + 20))}
      onGestureStart={begin}
      onValueCommitted={end && (() => end())}
      onValueChange={set}
    />
  );
}
/** From the lowest at the bottom to the highest at the top. */
export const range = numbers;
/** In the order they were written. */
export const list = <T extends string | number>(...all: T[]) => all;

export function VoicePick({
  p,
  change,
  id,
  legend,
}: {
  p: PanelProps["p"];
  change: PanelProps["change"];
  id: number;
  legend?: boolean;
}) {
  const voices = p.timbres ?? original;
  return (
    <div className="voice-of" data-voice={id}>
      {legend && (
        <span className="legend" aria-hidden="true">
          {tr(names[id])}
        </span>
      )}
      <Picker
        label={tr("Timbre ") + tr(names[id])}
        legend={false}
        value={voices[id]}
        options={sounds.map((s, i) => ({
          value: s,
          label: tr(s),
          note: tr(descriptions[i]),
        }))}
        onValueChange={(voice: Timbre) =>
          change({ timbres: voices.map((v, i) => (i === id ? voice : v)) })
        }
      />
    </div>
  );
}

/** A number of React, for the pieces that paint outside it. */
export function useLive(value: number | null): LiveValue {
  const now = useRef(value);
  const [source] = useState(() => {
    const heard = new Set<() => void>();
    return {
      tell: () => heard.forEach((f) => f()),
      getSnapshot: () => now.current,
      subscribe(f: () => void) {
        heard.add(f);
        return () => void heard.delete(f);
      },
    };
  });
  useEffect(() => {
    if (now.current === value) return;
    now.current = value;
    source.tell();
  }, [value, source]);
  return source;
}
/** What sounds now, as strikes and releases. */
export function useHits<T extends string | number>(
  sounding: readonly (readonly [T, number])[],
): HitSource<T> {
  const last = useRef(new Map<T, number>());
  const [heard] = useState(() => new Set<(id: T, force: number) => void>());
  useEffect(() => {
    const next = new Map(sounding);
    for (const [id, force] of next)
      if (!last.current.has(id)) heard.forEach((f) => f(id, force));
    for (const id of last.current.keys())
      if (!next.has(id)) heard.forEach((f) => f(id, 0));
    last.current = next;
  });
  return useMemo(
    () => ({
      subscribe(f) {
        heard.add(f);
        return () => void heard.delete(f);
      },
    }),
    [heard],
  );
}
/** How loud a level is, from 0 to 1. */
export function useLoud(source: LevelSource): LiveValue {
  return useMemo(
    () => ({
      getSnapshot() {
        const db = Math.max(...source.getSnapshot().levels);
        return db < -50 ? 0 : Math.min(1, ((db + 50) / 50) ** 2);
      },
      subscribe: source.subscribe,
    }),
    [source],
  );
}
export type Heard = { left: Float32Array; right: Float32Array } | null;
/** The master: its level, how loud it is and its wave. */
export function useMaster(player: Player) {
  const [level] = useLevels(player, "output");
  const loud = useLoud(level);
  const wave = useMemo(() => {
    const all = new Float32Array(2048);
    let heard: Heard = null;
    return {
      getSnapshot: () => heard,
      subscribe: (f: () => void) =>
        level.subscribe(() => {
          const scope = player.engine?.scope;
          if (!scope && !heard) return;
          if (scope) {
            scope.getFloatTimeDomainData(all);
            // From where it rises, so that the wave stands still.
            let at = 0;
            while (at < 1000 && !(all[at] <= 0 && all[at + 1] > 0)) at++;
            const side = all.slice(at, at + 1000).filter((_, i) => i % 4 === 0);
            heard = { left: side, right: side };
          } else heard = null;
          f();
        }),
    };
  }, [level, player]);
  return { level, loud, wave };
}
export const channel = (i: number) => "var(--channel-" + (i % 8) + ")";
export const tone = (i: number) => ({ "--tone": channel(i) }) as CSSProperties;
