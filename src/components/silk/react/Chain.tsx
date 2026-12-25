// What a sound goes through, in order. A row is carried by its grip: it comes
// off the plate, the others make room for it, and it lands where they did.
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Switch } from "@ui-sdk/react/switch";
import { chainDrop } from "../../lofisounds/core/geometry";
import { FEEL } from "../core/body.ts";
import { click } from "../core/clock.ts";
import { room } from "../core/meter.ts";
import { Glyph } from "./Glyph.tsx";
import { useBody, useDrag, usePlace } from "./motion.ts";

export type Link<T extends string | number = string> = { id: T; name: string; on: boolean; /** What it says beside its name: its reduction, its state in a few words. */ aside?: ReactNode };
export type ChainProps<T extends string | number> = {
  label: string;
  links: readonly Link<T>[];
  /** The one that is open. */
  chosen?: T | null;
  onChoose?: (id: T) => void;
  onToggle: (id: T, on: boolean) => void;
  /** Let go in another place. */
  onMove: (from: number, to: number) => void;
  onRemove?: (id: T) => void;
  /** What it says when nothing is in it. */
  empty?: ReactNode;
  className?: string;
};

/** From one row to the next, in px. */
const ROW = 50;

export function Chain<T extends string | number>({ label, links, chosen, onChoose, onToggle, onMove, onRemove, empty, className }: ChainProps<T>) {
  const [carry, setCarry] = useState<{ id: T; from: number; at: number; to: number } | null>(null);
  const root = useRef<HTMLUListElement>(null), latest = useRef(links);
  latest.current = links;
  const move = (from: number, to: number) => { if (to === from || to < 0 || to >= links.length) return false; click(0.8); onMove(from, to); return true; };
  if (!links.length) return <div className="chain empty">{empty}</div>;
  return (
    <ul ref={root} className={className ? `chain ${className}` : "chain"} aria-label={label} style={{ height: links.length * ROW }}>
      {links.map((l, i) => (
        <Row
          key={l.id} link={l} number={i + 1} count={links.length} chosen={l.id === chosen}
          at={carry ? (carry.id === l.id ? carry.at : room(i, carry.from, carry.to)) : i} held={carry?.id === l.id}
          onChoose={onChoose && (() => onChoose(l.id))} onToggle={(on) => onToggle(l.id, on)} onRemove={onRemove && (() => onRemove(l.id))}
          onKey={(e) => { if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); move(i, i + (e.key === "ArrowUp" ? -1 : 1)); } }}
          grab={(y) => {
            let to = i;
            setCarry({ id: l.id, from: i, at: i, to: i });
            return {
              move(e) {
                const dy = e.clientY - y, next = chainDrop(i, dy, ROW, links.length);
                if (next !== to) click(0.5);
                to = next;
                setCarry({ id: l.id, from: i, at: Math.min(links.length - 0.7, Math.max(-0.3, i + dy / ROW)), to });
              },
              end(back) { setCarry(null); if (!back && latest.current[i]?.id === l.id) move(i, to); },
            };
          }}
        />
      ))}
    </ul>
  );
}

type Grab = (y: number) => { move: (e: globalThis.PointerEvent) => void; end: (back: boolean) => void };
function Row<T extends string | number>({ link, number, count, chosen, at, held, onChoose, onToggle, onRemove, onKey, grab }: { link: Link<T>; number: number; count: number; chosen: boolean; at: number; held: boolean; onChoose?: () => void; onToggle: (on: boolean) => void; onRemove?: () => void; onKey: (e: KeyboardEvent) => void; grab: Grab }) {
  const node = useRef<HTMLLIElement>(null);
  const body = useBody(3, 0, (z) => node.current?.style.setProperty("--z", z.toFixed(3)));
  usePlace(at, (p) => { if (node.current) node.current.style.transform = `translateY(${(p * ROW).toFixed(2)}px)`; }, { feel: FEEL.travel, held });
  useLayoutEffect(() => body.stand(held ? 9 : 3), [held, body]);
  const down = useDrag<HTMLButtonElement>((e) => (count > 1 ? grab(e.clientY) : null));
  return (
    <li ref={node} className="link" data-on={link.on ? "" : undefined} data-chosen={chosen ? "" : undefined} data-carried={held ? "" : undefined} onKeyDown={onKey}>
      <div className="face">
        <button type="button" className="grip" aria-label={`Mover ${link.name}, puesto ${number} de ${count}`} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" onPointerDown={(e) => { e.currentTarget.focus({ preventScroll: true }); down(e); }}>{number}</button>
        <Switch className="lamp-key" aria-label={link.name} checked={link.on} onCheckedChange={(on: boolean) => { click(0.8); onToggle(on); }}><i /></Switch>
        <button type="button" className="name" aria-pressed={onChoose ? chosen : undefined} onClick={onChoose}>{link.name}</button>
        {link.aside}
        {onRemove && <button type="button" className="drop" aria-label={`Quitar ${link.name}`} onClick={onRemove}><Glyph name="close" /></button>}
      </div>
    </li>
  );
}
