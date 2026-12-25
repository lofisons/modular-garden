// Many sounds, looked at and listened through. A press hears one, the arrows
// go on from one to the next, and its drawing is taken out by the side to
// wherever it is wanted.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FEEL, Register } from "../core/body.ts";
import { click, sleep, wake } from "../core/clock.ts";
import { dotted, found, type Sound } from "../core/browse.ts";
import { Glyph } from "./Glyph.tsx";
import { useDrag, usePlace } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";
export { dotted, found, type Sound };

/** What a sound plays, drawn: its notes, or its wave. */
export function SoundThumb({ sound, className }: { sound: Sound; className?: string }) {
  const d = useMemo(() => sound.dots
    ? sound.dots.map(([x, w, y]) => `M${(x * 100).toFixed(2)} ${(3 + (1 - y) * 24).toFixed(1)}h${Math.max(1, w * 100 - 0.6).toFixed(2)}v3h-${Math.max(1, w * 100 - 0.6).toFixed(2)}z`).join("")
    : (sound.peaks ?? []).map((p, i, all) => { const w = 100 / all.length, h = Math.max(0.6, p * 14); return `M${(i * w).toFixed(2)} ${(15 - h).toFixed(1)}h${(w * 0.7).toFixed(2)}v${(h * 2).toFixed(1)}h-${(w * 0.7).toFixed(2)}z`; }).join(""), [sound]);
  return <svg className={className ? `sound-thumb ${className}` : "sound-thumb"} viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" style={{ color: `var(--channel-${sound.hue ?? 0})` }}><path d={d} fill="currentColor" /></svg>;
}

export type SoundsProps = {
  label: string;
  sounds: readonly Sound[];
  chosen: string | null;
  onChoose: (id: string) => void;
  /** The one that is heard, to try it. */
  hearing: string | null;
  onHear: (id: string | null) => void;
  /** How far it is, from 0 to 1. */
  now: LiveValue;
  /** It was left on an element with `data-takes`: here is what that says. */
  onTake?: (id: string, where: string) => void;
  height?: number | string;
  /** What it says when there are none. */
  empty?: ReactNode;
  className?: string;
};
const ROW = 54;
export function Sounds({ label, sounds, chosen, onChoose, hearing, onHear, now, onTake, height = 380, empty = "No hay ninguno así. Prueba con otra palabra.", className }: SoundsProps) {
  const box = useRef<HTMLDivElement>(null), slab = useRef<HTMLElement>(null), [seen, see] = useState([0, 14]), [fly, setFly] = useState<{ sound: Sound; w: number; h: number } | null>(null), flying = useRef<HTMLDivElement>(null), at = useRef({ x: 0, y: 0 });
  const index = sounds.findIndex((s) => s.id === chosen);
  usePlace(Math.max(0, index), (i) => { if (slab.current) slab.current.style.transform = `translateY(${(i * ROW).toFixed(2)}px)`; }, { feel: FEEL.travel });
  const look = () => { const b = box.current!, a = Math.max(0, Math.floor(b.scrollTop / ROW) - 4), z = Math.ceil((b.scrollTop + b.clientHeight) / ROW) + 4; see((s) => (s[0] === a && s[1] === z ? s : [a, z])); };
  useLayoutEffect(() => { look(); const o = new ResizeObserver(look); o.observe(box.current!); return () => o.disconnect(); }, []);
  // another list begins where the chosen one is, if it still has it
  useLayoutEffect(() => { const b = box.current!; b.scrollTop = index > 2 ? (index - 2) * ROW : 0; look(); }, [sounds]);
  useLayoutEffect(() => {
    const put = () => { const n = box.current?.querySelector<HTMLElement>(".sound-of[data-hearing] .sound-now"); if (n) n.style.left = `${clamp(now.getSnapshot() ?? 0) * 100}%`; };
    put();
    return now.subscribe(put);
  }, [now, hearing]);
  const reach = (i: number) => { const b = box.current!, y = i * ROW; if (y < b.scrollTop) b.scrollTop = y; else if (y + ROW > b.scrollTop + b.clientHeight) b.scrollTop = y + ROW - b.clientHeight; };
  const back = useMemo(() => new Register(0, FEEL.travel), []);
  useEffect(() => () => sleep(back), [back]);
  const press = (s: Sound) => { click(0.6); onChoose(s.id); onHear(hearing === s.id ? null : s.id); };
  const down = useDrag<HTMLDivElement>((e) => {
    const row = (e.target as Element).closest<HTMLElement>(".sound-of"), s = sounds.find((s) => s.id === row?.dataset.id);
    if (!row || !s) return null;
    const pic = row.querySelector(".sound-pic")!.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, own = !!(e.target as Element).closest(".sound-pic"), dx = own ? pic.left - x0 : -pic.width / 2, dy = own ? pic.top - y0 : -pic.height / 2;
    box.current!.focus({ preventScroll: true });
    let went = false, over: HTMLElement | null = null;
    const put = (x: number, y: number) => { at.current = { x, y }; if (flying.current) flying.current.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; };
    return {
      move(e) {
        if (!went) { if (!onTake || Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return; went = true; sleep(back); click(0.5); setFly({ sound: s, w: pic.width, h: pic.height }); }
        put(e.clientX + dx, e.clientY + dy);
        const to = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-takes]") ?? null;
        if (to !== over) { over?.removeAttribute("data-over"); to?.setAttribute("data-over", ""); over = to; if (to) click(0.4); }
      },
      end(cancel) {
        over?.removeAttribute("data-over");
        if (!went) { if (!cancel) press(s); return; }
        if (over && !cancel) { click(1); setFly(null); onChoose(s.id); onTake!(s.id, over.dataset.takes!); return; }
        // nobody took it: it goes back to its row
        const { x, y } = at.current;
        back.snap(1); back.follow(0);
        wake(back, () => { put(pic.left + (x - pic.left) * back.at, pic.top + (y - pic.top) * back.at); if (back.resting) setFly(null); });
      },
    };
  });
  const key = (e: KeyboardEvent) => {
    const i = Math.max(0, index), to = { ArrowDown: index < 0 ? 0 : i + 1, ArrowUp: i - 1, Home: 0, End: sounds.length - 1, PageDown: i + 6, PageUp: i - 6 }[e.key];
    if (e.key === "Enter" || e.key === " ") { if (sounds[index]) press(sounds[index]); }
    else if (to != null && sounds.length) { const n = clamp(to, 0, sounds.length - 1); if (n !== index) { click(0.3); onChoose(sounds[n].id); reach(n); if (hearing) onHear(sounds[n].id); } }
    else return;
    e.preventDefault();
  };
  return (
    <div ref={box} className={className ? `sounds ${className}` : "sounds"} style={{ height }} role="listbox" aria-label={label} tabIndex={0} aria-activedescendant={index >= seen[0] && index < seen[1] ? `sound-${chosen}` : undefined} onScroll={look} onKeyDown={key} onPointerDown={down}>
      <div className="sounds-all" style={{ height: sounds.length * ROW }}>
        <i ref={slab} className="sound-slab" hidden={index < 0} />
        {sounds.slice(seen[0], seen[1]).map((s, k) => {
          const i = seen[0] + k, on = hearing === s.id;
          return (
            <div key={s.id} id={`sound-${s.id}`} className="sound-of" role="option" aria-selected={s.id === chosen} aria-posinset={i + 1} aria-setsize={sounds.length} data-id={s.id} data-hearing={on ? "" : undefined} data-gone={fly?.sound.id === s.id ? "" : undefined} style={{ top: i * ROW }}>
              <span className="sound-ear" aria-hidden="true"><Glyph name={on ? "stop" : "play"} /></span>
              <span className="sound-pic"><SoundThumb sound={s} />{on && <i className="sound-now" />}</span>
              <span className="sound-name"><b>{s.name}</b><small>{s.aside}</small></span>
              {s.bars && <span className="sound-long">{s.bars}<span> {s.bars === 1 ? "compás" : "compases"}</span></span>}
            </div>
          );
        })}
      </div>
      {!sounds.length && <p className="sounds-none">{empty}</p>}
      {fly && createPortal(<div ref={(n) => { flying.current = n; if (n) n.style.transform = `translate(${at.current.x}px, ${at.current.y}px)`; }} className="sound-fly" style={{ width: fly.w, height: fly.h } as CSSProperties} aria-hidden="true"><SoundThumb sound={fly.sound} /></div>, document.body)}
    </div>
  );
}
