// Where things stand on time: the notes of a pattern, the clips of a song.
// They share their hand. What is taken follows it, freely; a dashed outline
// says where it will land; and nothing changes until it is let go. The host
// hears of it once, and that is one step of undo.
import { useContext, useLayoutEffect, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { FEEL } from "../core/body.ts";
import { click } from "../core/clock.ts";
import { edgeReach, elastic, reachOf, snap, type Limits, type Span } from "../core/time.ts";
import type { View } from "../core/view.ts";
import { Counted } from "./meter.ts";
import { useBody, useDrag, usePlace } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";

/** Something on a board: its row, counted from the top, and what it is called. */
export type Piece = Span & { row: number; label: string; tone?: string; /** 0..1, how strong its ink is. */ force?: number; quiet?: boolean };
export type Tool = "write" | "choose";

/** Ties a surface to a view: `--from` and `--span` follow it, and its wheel moves it. */
export function useSight(view: View, draw?: (width: number) => void) {
  const node = useRef<HTMLDivElement>(null), latest = useRef(draw);
  latest.current = draw;
  useLayoutEffect(() => {
    const n = node.current!;
    const put = () => { const s = view.getSnapshot(); n.style.setProperty("--from", String(s.from)); n.style.setProperty("--span", String(s.span)); latest.current?.(n.clientWidth); };
    const wheel = (e: WheelEvent) => {
      const box = n.getBoundingClientRect(), across = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      if (e.ctrlKey || e.metaKey) view.zoom(Math.exp(clamp(e.deltaY, -60, 60) * 0.008), (e.clientX - box.left) / box.width);
      else if (Math.abs(across) > Math.abs(e.shiftKey ? 0 : e.deltaY)) view.set(view.getSnapshot().from + (across / box.width) * view.getSnapshot().span);
      else return; // the page's own
      e.preventDefault();
    };
    const size = new ResizeObserver(put);
    size.observe(n);
    n.addEventListener("wheel", wheel, { passive: false });
    const off = view.subscribe(put);
    return () => { off(); size.disconnect(); n.removeEventListener("wheel", wheel); };
  }, [view]);
  return node;
}

/** The line where the time is now. Without a source, or while it says null, it is not there. */
export function Now({ at }: { at: LiveValue }) {
  const node = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const put = () => { const t = at.getSnapshot(), n = node.current!; n.hidden = t == null; if (t != null) n.style.setProperty("--at", t.toFixed(2)); };
    put();
    return at.subscribe(put);
  }, [at]);
  return <i ref={node} className="now" aria-hidden="true" />;
}

export type BoardProps<P extends Piece> = {
  label: string;
  view: View;
  pieces: readonly P[];
  rows: number;
  /** A row's height in px. */
  row: number;
  /** Ticks that things land on. With Ctrl or ⌘ held, every tick. */
  grid: number;
  tool?: Tool;
  chosen: readonly string[];
  onChoose: (ids: string[]) => void;
  /** Let go elsewhere: how many ticks and rows. `copy` when Alt was held. */
  onMove: (ids: string[], ticks: number, rows: number, copy: boolean) => void;
  onSize: (ids: string[], edge: "start" | "end", ticks: number) => void;
  onDelete: (ids: string[]) => void;
  onDuplicate?: (ids: string[]) => void;
  /** Written on an empty place. */
  onWrite?: (row: number, start: number, length: number) => void;
  /** How long a new one is, until it is pulled. */
  length?: number;
  /** Tapped twice. */
  onOpen?: (id: string) => void;
  /** A row the hand has just reached, to hear it. */
  onRow?: (row: number, piece?: P) => void;
  limits?: (piece: P) => Limits;
  /** Whether it may stand on that row. */
  fits?: (piece: P, row: number) => boolean;
  draw?: (piece: P) => ReactNode;
  behind?: ReactNode;
  now?: LiveValue;
  className?: string;
};

type Hand = { mode: "move" | "start" | "end"; ids: string[]; dt: number; dr: number; st: number; sr: number; copy: boolean } | { mode: "draw"; row: number; start: number; length: number } | { mode: "gather"; box: [number, number, number, number] };

export function Board<P extends Piece>(props: BoardProps<P>) {
  const { label, view, pieces, rows, row, grid, tool = "choose", chosen, onChoose, onMove, onSize, onDelete, onDuplicate, onWrite, length = grid, onOpen, onRow, limits, fits, draw, behind, now, className } = props;
  const [hand, setHand] = useState<Hand | null>(null);
  const { bar, beat } = useContext(Counted);
  const tap = useRef({ id: "", at: 0 });
  const surface = useSight(view, (w) => {
    // lines too close together say nothing
    const u = w / view.getSnapshot().span, n = surface.current!;
    n.style.setProperty("--cell", String(grid * u >= 7 ? grid : beat * u >= 7 ? beat : bar));
    n.style.setProperty("--beat", String(beat * u >= 7 ? beat : bar));
  });
  useLayoutEffect(() => { const u = surface.current!.clientWidth / view.getSnapshot().span, n = surface.current!; n.style.setProperty("--cell", String(grid * u >= 7 ? grid : beat * u >= 7 ? beat : bar)); n.style.setProperty("--beat", String(beat * u >= 7 ? beat : bar)); }, [grid, view, surface, bar, beat]);
  const of = (ids: readonly string[]) => pieces.filter((p) => ids.includes(p.id));

  const reachRows = (ps: P[], by: number) => {
    const n = clamp(by, -Math.min(...ps.map((p) => p.row)), Math.min(...ps.map((p) => rows - 1 - p.row)));
    return !fits || ps.every((p) => fits(p, p.row + n)) ? n : null;
  };

  const down = useDrag<HTMLDivElement>((e) => {
    const box = surface.current!.getBoundingClientRect(), s = view.getSnapshot(), x0 = e.clientX, y0 = e.clientY, touch = e.pointerType === "touch";
    const tick = (x: number) => s.from + ((x - box.left) / box.width) * s.span, lane = (y: number) => clamp(Math.floor((y - box.top) / row), 0, rows - 1);
    const cell = (e: { ctrlKey: boolean; metaKey: boolean }) => (e.ctrlKey || e.metaKey ? 1 : grid);
    const node = (e.target as Element).closest<HTMLElement>(".piece"), p = node && pieces.find((p) => p.id === node.dataset.id);
    let far = false;
    const moved = (e: { clientX: number; clientY: number }) => (far ||= Math.hypot(e.clientX - x0, e.clientY - y0) > (touch ? 6 : 3));
    view.hold();

    if (p) {
      node.focus({ preventScroll: true });
      if (e.shiftKey) { onChoose(chosen.includes(p.id) ? chosen.filter((c) => c !== p.id) : [...chosen, p.id]); return null; }
      const mine = chosen.includes(p.id), ids = mine ? [...chosen] : [p.id], group = of(ids), b = node.getBoundingClientRect();
      if (!mine) onChoose(ids);
      onRow?.(p.row, p);
      const edge = Math.min(touch ? 16 : 8, b.width / 4), mode = e.clientX > b.right - edge ? "end" : e.clientX < b.left + edge ? "start" : "move";
      const reach = mode === "move" ? reachOf(group, view.total) : edgeReach(group, mode, view.total, limits as (s: Span) => Limits);
      const mark = mode === "end" ? p.start + p.length : p.start;
      let last: Extract<Hand, { ids: string[] }> = { mode, ids, dt: 0, dr: 0, st: 0, sr: 0, copy: false };
      setHand(last);
      click(0.6);
      return {
        move(e) {
          if (!moved(e)) return;
          const raw = ((e.clientX - x0) / box.width) * s.span, g = cell(e);
          let st = clamp(snap(mark + raw, g) - mark, ...reach), sr = last.sr;
          if (Math.abs(raw) * (box.width / s.span) < 3) st = 0;
          if (mode === "move") sr = reachRows(group, lane(e.clientY) - lane(y0)) ?? last.sr;
          if (st !== last.st || sr !== last.sr) click(0.35);
          if (sr !== last.sr) onRow?.(p.row + sr, p);
          const lim: [number, number] = [-Math.min(...group.map((q) => q.row)), Math.min(...group.map((q) => rows - 1 - q.row))];
          last = { mode, ids, dt: elastic(raw, reach), dr: mode === "move" ? elastic((e.clientY - y0) / row, lim) : 0, st, sr, copy: mode === "move" && e.altKey };
          setHand(last);
        },
        end(back) {
          setHand(null);
          if (back) return;
          if (!far) {
            const t = performance.now(), twice = tap.current.id === p.id && t - tap.current.at < 340;
            tap.current = { id: twice ? "" : p.id, at: t };
            if (twice && onOpen) return onOpen(p.id);
            if (mine && chosen.length > 1) onChoose([p.id]); // of several, the one
            return;
          }
          if (!last.st && !last.sr) return;
          click(0.8);
          mode === "move" ? onMove(ids, last.st, last.sr, last.copy) : onSize(ids, mode, last.st);
        },
      };
    }

    surface.current!.focus({ preventScroll: true });
    const r = lane(y0);
    if (tool === "write" && onWrite) {
      const g = cell(e), start = clamp(Math.floor(tick(x0) / g) * g, 0, view.total - g);
      let long = Math.min(length, view.total - start), was = s.from, at = performance.now(), speed = 0, lx = x0;
      const show = () => setHand({ mode: "draw", row: r, start, length: long });
      if (!touch) { show(); onRow?.(r); }
      return {
        move(e) {
          if (!moved(e)) return;
          if (touch) { // a finger on nothing takes the view with it; a tap writes
            const t = performance.now(); speed = speed * 0.6 + (-(e.clientX - lx) / Math.max(1, t - at)) * 400; at = t; lx = e.clientX;
            return view.set(was - ((e.clientX - x0) / box.width) * s.span);
          }
          const to = clamp(Math.ceil(tick(e.clientX) / g) * g, start + g, view.total) - start;
          if (to !== long) { long = to; click(0.35); show(); }
        },
        end(back) {
          setHand(null);
          if (touch && far) { if (!back) view.fling((speed / box.width) * s.span); return; }
          if (back) return;
          if (touch) onRow?.(r);
          click(0.8);
          onWrite(r, start, long);
        },
      };
    }
    const was = e.shiftKey ? [...chosen] : [];
    let ids = was, at = performance.now(), speed = 0, lx = x0;
    return {
      move(e) {
        if (!moved(e)) return;
        if (touch) {
          const t = performance.now(); speed = speed * 0.6 + (-(e.clientX - lx) / Math.max(1, t - at)) * 400; at = t; lx = e.clientX;
          return view.set(s.from - ((e.clientX - x0) / box.width) * s.span);
        }
        const l = Math.min(x0, e.clientX), rr = Math.max(x0, e.clientX), t = Math.min(y0, e.clientY) - box.top, b = Math.max(y0, e.clientY) - box.top;
        const a = tick(l), z = tick(rr);
        ids = [...new Set([...was, ...pieces.filter((p) => p.start < z && p.start + p.length > a && p.row * row < b && (p.row + 1) * row > t).map((p) => p.id)])];
        onChoose(ids);
        setHand({ mode: "gather", box: [a, clamp(t, 0, rows * row), z - a, clamp(b, 0, rows * row) - clamp(t, 0, rows * row)] });
      },
      end(back) {
        setHand(null);
        if (touch && far) { if (!back) view.fling((speed / box.width) * s.span); return; }
        if (back) onChoose([...chosen]);
        else if (!far) {
          if (!e.shiftKey) onChoose([]);
          const t = performance.now(), key = `${r}:${Math.floor(tick(x0) / 48)}`, twice = tap.current.id === key && t - tap.current.at < 340;
          tap.current = { id: twice ? "" : key, at: t };
          if (twice) onWrite?.(r, clamp(Math.floor(tick(x0) / grid) * grid, 0, view.total - grid), length);
        }
      },
    };
  });

  const key = (e: KeyboardEvent<HTMLElement>) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>(".piece")?.dataset.id, cmd = e.ctrlKey || e.metaKey, group = of(chosen), k = e.key;
    const done = () => { e.preventDefault(); e.stopPropagation(); };
    if (cmd && k.toLowerCase() === "a") { onChoose(pieces.map((p) => p.id)); return done(); }
    if (cmd && k.toLowerCase() === "d" && onDuplicate && group.length) { onDuplicate([...chosen]); return done(); }
    if (k === "Escape" && chosen.length && !hand) { onChoose([]); return done(); }
    if ((k === "Delete" || k === "Backspace") && group.length) {
      const order = sorted(pieces), next = order[order.findIndex((p) => p.id === (id ?? chosen[0])) + 1];
      onDelete([...chosen]);
      // the focus goes to what follows, not to the page
      requestAnimationFrame(() => (next && surface.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(next.id)}"]`) || surface.current)?.focus({ preventScroll: true }));
      return done();
    }
    // without a hand: beside what is chosen, or in the middle of what is seen
    if (onWrite && (k === "Insert" || (!id && k === "Enter"))) {
      const last = sorted(group).pop(), port = surface.current!.parentElement!;
      const start = last ? last.start + last.length : Math.ceil(view.getSnapshot().from / grid - 1e-6) * grid, long = Math.min(length, view.total - start);
      if (long > 0) onWrite(last?.row ?? clamp(Math.floor((port.scrollTop + Math.min(port.clientHeight, rows * row) / 2) / row), 0, rows - 1), start, long);
      requestAnimationFrame(() => surface.current?.querySelector<HTMLElement>(".piece[data-chosen]")?.focus({ preventScroll: true }));
      return done();
    }
    if (id && k === "Enter") { onOpen ? onOpen(id) : onChoose([id]); return done(); }
    const side = k === "ArrowRight" ? 1 : k === "ArrowLeft" ? -1 : 0, up = k === "ArrowDown" ? 1 : k === "ArrowUp" ? -1 : 0;
    if (!side && !up) return;
    if (e.altKey || !group.length) {
      const order = sorted(pieces), i = order.findIndex((p) => p.id === id), to = order[i < 0 ? 0 : clamp(i + (side || up), 0, order.length - 1)];
      if (to) { onChoose([to.id]); onRow?.(to.row, to); surface.current!.querySelector<HTMLElement>(`[data-id="${CSS.escape(to.id)}"]`)?.focus(); }
      return done();
    }
    const by = cmd ? 1 : grid;
    if (side && e.shiftKey) { const n = clamp(side * by, ...edgeReach(group, "end", view.total, limits as (s: Span) => Limits)); if (n) onSize([...chosen], "end", n); }
    else if (side) { const n = clamp(side * by, ...reachOf(group, view.total)); if (n) onMove([...chosen], n, 0, false); }
    else { const n = reachRows(group, up * (e.shiftKey ? 12 : 1)); if (n) { onMove([...chosen], 0, n, false); onRow?.(group[0].row + n, group[0]); } }
    done();
  };

  const held = hand && "ids" in hand ? hand : null, first = sorted(pieces).find((p) => chosen.includes(p.id)) ?? sorted(pieces)[0];
  return (
    <div ref={surface} className={className ? `board ${className}` : "board"} role="group" aria-label={label} tabIndex={pieces.length && !onWrite ? -1 : 0} data-tool={tool} data-hand={hand?.mode} style={{ height: rows * row, "--row": `${row}px`, "--bar": bar } as CSSProperties} onPointerDown={down} onKeyDown={key}>
      <div className="lines" aria-hidden="true" />
      {behind}
      {held && (held.st || held.sr || held.copy) ? of(held.ids).map((p) => {
        const s = held.mode === "start" ? held.st : held.mode === "move" ? held.st : 0, l = held.mode === "start" ? -held.st : held.mode === "end" ? held.st : 0;
        return <i key={p.id} className={held.copy ? "landing copy" : "landing"} style={{ "--at": p.start + s, "--long": p.length + l, "--on": p.row + held.sr, ...(p.tone && { "--own": p.tone }) } as CSSProperties} />;
      }) : null}
      {pieces.map((p) => {
        // a copy leaves the one it is made of where it is
        const h = held?.ids.includes(p.id) && !held.copy ? held : null, least = Math.min(6, p.length);
        const at = p.start + (h && h.mode !== "end" ? h.dt : 0), len = p.length + (h?.mode === "end" ? h.dt : h?.mode === "start" ? -h.dt : 0);
        return <PieceView key={p.id} piece={p} at={at} long={Math.max(least, len)} row={p.row + (h?.dr ?? 0)} held={!!h} edge={h?.mode} lifted={h?.mode === "move"} chosen={chosen.includes(p.id)} first={p.id === first?.id} draw={draw as (p: Piece) => ReactNode}
          onSee={() => { if (!chosen.includes(p.id)) onChoose([p.id]); }} />;
      })}
      {hand?.mode === "draw" && <i className="landing writing" style={{ "--at": hand.start, "--long": hand.length, "--on": hand.row } as CSSProperties} />}
      {hand?.mode === "gather" && <i className="gather" style={{ "--at": hand.box[0], "--long": hand.box[2], top: hand.box[1], height: hand.box[3] } as CSSProperties} />}
      {now && <Now at={now} />}
    </div>
  );
}

const sorted = <P extends Piece>(ps: readonly P[]) => [...ps].sort((a, b) => a.start - b.start || a.row - b.row);

function PieceView({ piece, at, long, row, held, edge, lifted, chosen, first, draw, onSee }: { piece: Piece; at: number; long: number; row: number; held: boolean; edge?: "move" | "start" | "end"; lifted: boolean; chosen: boolean; first: boolean; draw?: (p: Piece) => ReactNode; onSee: () => void }) {
  const node = useRef<HTMLButtonElement>(null), put = (name: string, digits = 3) => (v: number) => node.current?.style.setProperty(name, v.toFixed(digits));
  usePlace(at, put("--at"), { feel: FEEL.travel, held });
  usePlace(long, put("--long"), { feel: FEEL.travel, held });
  usePlace(row, put("--on"), { feel: FEEL.travel, held });
  // while its start is on its way, what is in it hangs from its end
  const by = useRef(edge);
  if (edge) by.current = edge;
  const body = useBody(0, 0, put("--z"));
  useEffect(() => body.stand(lifted ? 5 : 0), [lifted, body]);
  return (
    <button
      ref={node} type="button" className="piece" data-id={piece.id} data-chosen={chosen ? "" : undefined} data-held={held ? "" : undefined} data-lifted={lifted ? "" : undefined} data-quiet={piece.quiet ? "" : undefined} data-by={by.current}
      aria-pressed={chosen} aria-label={piece.label} tabIndex={first ? 0 : -1} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) onSee(); }}
      style={{ ...(piece.tone && { "--own": piece.tone }), "--force": piece.force ?? 1, "--length": piece.length } as CSSProperties}
    >
      <span className="body">{draw?.(piece)}</span>
    </button>
  );
}
