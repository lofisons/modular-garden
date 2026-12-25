// The step sequencer of LOWKEY-FM, printed: a lane for each sound, sixteen
// keys to a lane. The ink in a key is how hard it strikes; hatched, it may not
// sound; cut, it repeats. Across, the hand paints or rubs out; up and down, it
// inks the key it is on more or less.
import { memo, useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { HitSource } from "../core/held.ts";
import { ACCENT, NORMAL, nudged, pressed, pulled, swept, type Step } from "../core/steps.ts";
import { Key } from "./Key.tsx";
import { useBody, useDrag, type BodyRef } from "./motion.ts";
import type { LiveValue } from "./value.ts";
import { say } from "../core/words.ts";

export type Lane<T extends string | number = string> = { id: T; name: string; steps: readonly Step[]; muted?: boolean; solo?: boolean };
export type StepsProps<T extends string | number> = {
  label: string;
  lanes: readonly Lane<T>[];
  /** Once a gesture, before its first change. */
  onGestureStart?: () => void;
  onStep: (lane: T, index: number, step: Step) => void;
  /** Once, when the hand lets go of what it changed. */
  onStepsCommitted?: () => void;
  /** The lane in hand. Where there is little room, the only one that is open. */
  chosen?: T | null;
  onChoose?: (lane: T) => void;
  /** To hear it: a new step, or the lane's name. */
  onPlay?: (lane: T, force: number) => void;
  onMute?: (lane: T) => void;
  onSolo?: (lane: T) => void;
  /** The step of the lane in hand whose own values are open somewhere. */
  picked?: number | null;
  /** The step a hand has just taken, whether or not it changes it. */
  onPick?: (lane: T, index: number) => void;
  /** The step that is heard now; null when nothing plays. */
  playing?: LiveValue;
  hits?: HitSource<T>;
  disabled?: boolean;
  className?: string;
};

type Cell = { n: HTMLButtonElement; body: BodyRef };
const said = (s: Step) => (s.force ? [`${say("fuerza", "force")} ${Math.round(s.force * 100)}`, (s.chance ?? 1) < 1 && `${say("probabilidad", "chance")} ${Math.round(s.chance! * 100)} %`, (s.repeat ?? 1) > 1 && `${s.repeat} ${say("golpes", "hits")}`].filter(Boolean).join(", ") : say("vacío", "empty"));

export function Steps<T extends string | number>({ label, lanes, onGestureStart, onStep, onStepsCommitted, chosen, onChoose, onPlay, onMute, onSolo, picked, onPick, playing, hits, disabled = false, className }: StepsProps<T>) {
  const root = useRef<HTMLDivElement>(null);
  const cells = useRef(new Map<string, Cell>());
  const latest = useRef(lanes);
  latest.current = lanes;
  const cell = (r: number, i: number) => cells.current.get(`${r}:${i}`);

  useEffect(() => {
    if (!playing) return;
    let now: number | null = null;
    const box = root.current!; // it is still marked as it leaves
    const mark = (i: number | null, on: boolean) => {
      if (i == null) return;
      for (const n of box.querySelectorAll<HTMLElement>(`[data-i="${i}"]`)) on ? (n.dataset.now = "") : delete n.dataset.now;
    };
    const hear = () => {
      const at = playing.getSnapshot();
      if (at === now) return;
      mark(now, false);
      mark((now = at), true);
    };
    hear();
    const off = playing.subscribe(hear);
    return () => { off(); mark(now, false); };
  }, [playing]);
  useEffect(() => hits?.subscribe((id, force) => {
    const at = playing?.getSnapshot(), r = latest.current.findIndex((l) => l.id === id);
    if (at != null && force) cell(r, at)?.body.strike(3 * force);
  }), [hits, playing]);

  const place = (n: Element | null) => {
    const k = n?.closest<HTMLElement>(".step");
    return k && root.current!.contains(k) ? ([Number(k.dataset.r), Number(k.dataset.i)] as const) : null;
  };
  const down = useDrag<HTMLDivElement>((e: PointerEvent<HTMLDivElement>) => {
    const p = disabled ? null : place(e.target as Element);
    if (!p) return null;
    const [r, i] = p, lane = lanes[r], was = lane.steps, now = [...was], it = cell(r, i)!;
    let begun = false, way = "", last = i;
    const put = (k: number, s: Step) => {
      if (now[k].force === s.force) return;
      if (!begun) { begun = true; onGestureStart?.(); }
      now[k] = s;
      onStep(lane.id, k, s);
    };
    const had = was[i].force, after = pressed(was[i], e.shiftKey), rub = !after.force;
    const x = e.clientX, y = e.clientY;
    onChoose?.(lane.id);
    onPick?.(lane.id, i);
    it.n.focus({ preventScroll: true });
    it.body.press();
    it.n.dataset.held = "";
    // what empties a step waits for the hand to say it is not a pull
    if (!rub) { put(i, after); onPlay?.(lane.id, after.force); }
    return {
      move(e) {
        const dx = e.clientX - x, dy = y - e.clientY;
        if (!way && Math.hypot(dx, dy) > 6) way = Math.abs(dx) > Math.abs(dy) ? "paint" : "force";
        if (way === "force") put(i, { ...now[i], force: pulled(had || after.force, dy) });
        if (way !== "paint") return;
        if (rub) put(i, after);
        const o = place(document.elementFromPoint(e.clientX, e.clientY));
        if (!o || o[0] !== r || o[1] === last) return;
        const level = cell(r, last)!.n.offsetTop === cell(r, o[1])!.n.offsetTop;
        for (const k of level ? swept(last, o[1]) : [o[1]]) put(k, { ...now[k], force: rub ? 0 : after.force });
        last = o[1];
      },
      end(back) {
        it.body.release();
        delete it.n.dataset.held;
        if (back) was.forEach((s, k) => put(k, s));
        else if (!way && rub) put(i, after);
        if (begun) onStepsCommitted?.();
      },
    };
  });
  const once = (r: number, i: number, s: Step) => {
    if (s.force === lanes[r].steps[i].force) return;
    onGestureStart?.();
    onStep(lanes[r].id, i, s);
    onStepsCommitted?.();
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const p = place(e.target as Element);
    if (!p || disabled) return;
    const [r, i] = p, s = lanes[r].steps[i];
    const to = { ArrowLeft: [r, i - 1], ArrowRight: [r, i + 1], ArrowUp: [r - 1, i], ArrowDown: [r + 1, i], Home: [r, 0], End: [r, lanes[r].steps.length - 1] }[e.key];
    if (e.shiftKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) once(r, i, nudged(s, e.key === "ArrowUp" ? 1 : -1));
    else if (to) {
      const c = cell(to[0], to[1]);
      if (c?.n.offsetParent) { go(c.n); if (lanes[to[0]].id !== chosen) onChoose?.(lanes[to[0]].id); onPick?.(lanes[to[0]].id, to[1]); }
    } else if (e.key === " " || e.key === "Enter") {
      if (!e.repeat) { const next = pressed(s, e.shiftKey); once(r, i, next); if (next.force) onPlay?.(lanes[r].id, next.force); }
    } else return;
    e.preventDefault();
  };
  // one stop for Tab, wherever the arrows left it
  const go = (n: HTMLElement) => {
    for (const c of root.current!.querySelectorAll<HTMLElement>('.step[tabindex="0"]')) c.tabIndex = -1;
    n.tabIndex = 0;
    n.focus();
  };
  const first = Math.max(0, lanes.findIndex((l) => l.id === chosen)), count = lanes[0]?.steps.length ?? 0;
  useEffect(() => {
    const at = root.current!.querySelector<HTMLElement>('.step[tabindex="0"]');
    if (at?.offsetParent) return;
    if (at) at.tabIndex = -1;
    const c = cell(first, 0);
    if (c) c.n.tabIndex = 0;
  });
  return (
    <div
      ref={root} className={className ? `lanes ${className}` : "lanes"} role="group" aria-label={label} aria-disabled={disabled || undefined} style={{ "--count": count } as CSSProperties}
      onPointerDown={down} onKeyDown={key}
      onClick={(e) => { const p = e.detail === 0 && !disabled && place(e.target as Element); if (p) once(p[0], p[1], pressed(lanes[p[0]].steps[p[1]], false)); }}
    >
      <div className="lane count" aria-hidden="true"><span />{Array.from({ length: count }, (_, i) => <i key={i} data-i={i}>{i + 1}</i>)}</div>
      {lanes.map((l, r) => (
        <div key={l.id} className="lane" data-chosen={l.id === chosen ? "" : undefined} data-muted={l.muted ? "" : undefined}>
          <div className="head">
            <button type="button" className="name" aria-pressed={onChoose ? l.id === chosen : undefined} onClick={() => { onChoose?.(l.id); onPlay?.(l.id, NORMAL); }}>{l.name}</button>
            <span className="mini" aria-hidden="true">{l.steps.map((s, i) => <i key={i} data-i={i} style={{ "--force": s.force } as CSSProperties} />)}</span>
            {onMute && <Key size="compact" className="mute" pressed={!!l.muted} aria-label={`${say("Silenciar", "Mute")} ${l.name}`} onClick={() => onMute(l.id)}>M</Key>}
            {onSolo && <Key size="compact" className="mute" pressed={!!l.solo} aria-label={`Solo ${l.name}`} onClick={() => onSolo(l.id)}>S</Key>}
          </div>
          {l.steps.map((s, i) => <One key={i} r={r} i={i} name={l.name} step={s} picked={picked === i && l.id === chosen} cells={cells.current} />)}
        </div>
      ))}
    </div>
  );
}

const One = memo(function One({ r, i, name, step, picked, cells }: { r: number; i: number; name: string; step: Step; picked: boolean; cells: Map<string, Cell> }) {
  const node = useRef<HTMLButtonElement>(null), { force, chance = 1, repeat = 1 } = step;
  const body = useBody(!force ? 4 : force >= ACCENT ? 0.5 : 1.5, 0, (z) => node.current?.style.setProperty("--z", z.toFixed(3)));
  useEffect(() => {
    const k = `${r}:${i}`;
    cells.set(k, { n: node.current!, body });
    return () => void cells.delete(k);
  }, [r, i, cells, body]);
  return (
    <button
      ref={node} type="button" className="block step" data-r={r} data-i={i} tabIndex={-1} aria-pressed={force > 0}
      aria-label={`${name}, ${say("paso", "step")} ${i + 1}, ${said(step)}`}
      data-maybe={chance < 1 ? "" : undefined} data-picked={picked ? "" : undefined} style={{ "--force": force, "--chance": chance, "--repeat": repeat } as CSSProperties}
    >
      <span className="face">
        <span className="ink" />
        {repeat > 1 && Array.from({ length: repeat - 1 }, (_, k) => <span key={k} className="cut" style={{ left: `${((k + 1) / repeat) * 100}%` }} />)}
        <span className="win" />
      </span>
    </button>
  );
});
