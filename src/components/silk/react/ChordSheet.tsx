// A song's words with its chords over them: Chordination's page. A line wraps
// as any text, and each chord stays on its letter. A chord is pressed to hear
// it and carried to another letter; while it sounds the page follows.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { Register } from "../core/body.ts";
import { click, motion, sleep, wake } from "../core/clock.ts";
import { printed, rechorded, rowsOf, turns, wordsOf, type ChordAt, type Row, type Turn } from "../core/sheet.ts";
import { useDrag } from "./motion.ts";
import { clamp, useGesture, type Gesture, type LiveValue } from "./value.ts";

export type ChordSheetProps = Gesture<string> & {
  label: string;
  /** The song as it is typed: chords over their words, or [Am] inside them. */
  text: string;
  /** Where it goes, in the same ticks as `long`. */
  now: LiveValue;
  /** How long each chord lasts. */
  long: number;
  /** A chord was pressed. */
  onStrike: (turn: Turn) => void;
  /** The one that is looked at. */
  chosen?: { row: number; chord: number } | null;
  /** With a chord's name, a press on a word puts it there. */
  brush?: string | null;
  /** The size of its words, in px. */
  size?: number;
  height?: number | string;
  className?: string;
};
type Letter = { row: number; at: number; x: number; y: number; h: number; first: boolean };

export function ChordSheet({ label, text, now, long, onStrike, chosen, brush = null, size = 18, height, className, ...gesture }: ChordSheetProps) {
  const g = useGesture(gesture), box = useRef<HTMLDivElement>(null), rows = useMemo(() => rowsOf(text), [text]), all = useMemo(() => turns(rows, long), [rows, long]), [carry, setCarry] = useState<{ row: number; chord: number; name: string } | null>(null);
  const flying = useRef<HTMLElement>(null), mark = useRef<HTMLElement>(null), used = useRef(0);

  // ---- the page goes with the music
  const roll = useMemo(() => new Register(0, { omega: 9, zeta: 1 }), []), away = useRef(0), line = useRef(-1);
  const follow = (row: number) => {
    const b = box.current!, n = b.querySelector<HTMLElement>(`[data-row="${row}"]`);
    if (!n || performance.now() < away.current || b.scrollHeight <= b.clientHeight + 1) return;
    const to = clamp(n.offsetTop - b.clientHeight * 0.32, 0, b.scrollHeight - b.clientHeight);
    if (motion.still) { b.scrollTop = to; return; }
    if (roll.resting) roll.snap(b.scrollTop);
    roll.follow(to);
    wake(roll, () => { b.scrollTop = roll.at; });
  };
  useLayoutEffect(() => {
    let on: HTMLElement | null = null, last: Turn | undefined;
    line.current = -1;
    const put = () => {
      const t = now.getSnapshot(), turn = t == null ? undefined : all.find((x) => t >= x.from && t < x.to), b = box.current!;
      if (turn !== last) {
        last = turn;
        on?.removeAttribute("data-now"); on = turn && turn.chord >= 0 ? b.querySelector<HTMLElement>(`button[data-row="${turn.row}"][data-chord="${turn.chord}"]`) : null; on?.setAttribute("data-now", "");
        if (turn?.row !== line.current) { b.querySelectorAll("p[data-now]").forEach((n) => n.removeAttribute("data-now")); if (turn) { b.querySelector(`p[data-row="${turn.row}"]`)?.setAttribute("data-now", ""); follow(turn.row); } line.current = turn?.row ?? -1; }
      }
      if (on && turn) on.style.setProperty("--done", clamp((t! - turn.from) / (turn.to - turn.from)).toFixed(3));
    };
    put();
    const off = now.subscribe(put);
    return () => { off(); box.current?.querySelectorAll("[data-now]").forEach((n) => n.removeAttribute("data-now")); };
  }, [now, all]);
  useEffect(() => () => sleep(roll), [roll]);
  // a hand that looks for another line has the page for a while
  const look = () => { sleep(roll); roll.settle(); away.current = performance.now() + 4000; };

  // ---- a chord goes from letter to letter
  const letters = (): Letter[] => {
    const b = box.current!, r0 = b.getBoundingClientRect(), out: Letter[] = [], range = document.createRange();
    for (const n of b.querySelectorAll<HTMLElement>("[data-at]")) {
      const t = n.firstChild as Text | null, row = Number(n.dataset.line), from = Number(n.dataset.at);
      if (!t?.data) continue;
      for (let i = 0; i < t.data.length; i++) {
        const words = (rows[row] as Row & { kind: "sung" }).words, k = from + i;
        if (!words[k]?.trim() && k < words.length) continue;
        range.setStart(t, i); range.setEnd(t, i + 1);
        const r = range.getBoundingClientRect();
        out.push({ row, at: k, x: r.left - r0.left + b.scrollLeft, y: r.top - r0.top + b.scrollTop, h: r.height, first: k === 0 || !words[k - 1]?.trim() });
      }
    }
    return out;
  };
  const nearest = (list: Letter[], x: number, y: number) => { let best: Letter | null = null, least = Infinity; for (const l of list) { const d = Math.abs(l.y + l.h / 2 - y) * 4 + Math.abs(l.x - x) - (l.first ? 7 : 0); if (d < least) { least = d; best = l; } } return best; };
  const sung = (row: number) => rows[row] as Row & { kind: "sung" };
  const moved = (from: { row: number; chord: number }, to: { row: number; at: number }) => {
    const c = sung(from.row).chords[from.chord], left = sung(from.row).chords.filter((_, i) => i !== from.chord), put = (l: ChordAt[]) => [...l.filter((x) => x.at !== to.at), { at: to.at, name: c.name }];
    if (from.row === to.row) return rechorded(text, rows[from.row], put(left));
    // the lower one first: the other keeps its place in the text
    const jobs: [number, ChordAt[]][] = [[from.row, left], [to.row, put(sung(to.row).chords)]];
    return jobs.sort((a, b) => b[0] - a[0]).reduce((t, [r, l]) => rechorded(t, rows[r], l), text);
  };
  const down = useDrag<HTMLDivElement>((e) => {
    const n = (e.target as Element).closest<HTMLElement>("button[data-chord]");
    if (!n) return null;
    const row = Number(n.dataset.row), chord = Number(n.dataset.chord), b = box.current!, r0 = b.getBoundingClientRect(), own = n.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, c = sung(row).chords[chord], lift = e.pointerType === "touch" ? 30 : 0;
    n.focus({ preventScroll: true });
    used.current = performance.now();
    click(0.6);
    let list: Letter[] | null = null, to: Letter | null = null;
    return {
      move(e) {
        if (!list) { if (Math.hypot(e.clientX - x0, e.clientY - y0) < 5) return; list = letters(); setCarry({ row, chord, name: c.name }); }
        const dx = own.left - x0, dy = own.top - y0, x = e.clientX + dx - r0.left, y = e.clientY + dy - lift - r0.top + b.scrollTop, was = to;
        to = nearest(list, x, y + own.height * 1.35);
        if (to !== was) click(0.3);
        requestAnimationFrame(() => {
          if (flying.current) flying.current.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
          if (mark.current && to) { mark.current.style.transform = `translate(${to.x.toFixed(1)}px, ${to.y.toFixed(1)}px)`; mark.current.style.height = `${to.h}px`; }
        });
      },
      end(back) {
        used.current = performance.now();
        setCarry(null);
        if (!list) { if (!back) onStrike(all.find((t) => t.row === row && t.chord === chord)!); return; }
        if (back || !to || (to.row === row && to.at === c.at)) return;
        g.set(moved({ row, chord }, to));
      },
    };
  });
  const reach = (row: number, at: number) => requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`button[data-row="${row}"][data-letter="${at}"]`)?.focus({ preventScroll: true }));
  const key = (e: KeyboardEvent) => {
    const n = e.target as HTMLElement, row = Number(n.dataset.row), chord = Number(n.dataset.chord);
    if (n.dataset.word != null && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); return put(Number(n.dataset.word), Number(n.dataset.start)); }
    if (n.dataset.chord == null) return;
    const r = sung(row), c = r.chords[chord], way = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (way) {
      // from word to word; with Shift, from letter to letter
      let at = c.at + way;
      while (at > 0 && at < r.words.length && (!r.words[at].trim() || (!e.shiftKey && r.words[at - 1].trim()))) at += way;
      if (at < 0 || at >= Math.max(1, r.words.length) || r.chords.some((x) => x.at === at)) return e.preventDefault();
      g.set(moved({ row, chord }, { row, at }));
      reach(row, at);
    } else if (e.key === "Delete" || e.key === "Backspace") { g.set(rechorded(text, r, r.chords.filter((_, i) => i !== chord))); const to = r.chords[chord + 1] ?? r.chords[chord - 1]; if (to) reach(row, to.at); }
    else if (e.key === "Enter" || e.key === " ") onStrike(all.find((t) => t.row === row && t.chord === chord)!);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const put = (row: number, at: number) => { if (!brush) return; click(0.8); g.set(rechorded(text, rows[row], [...sung(row).chords.filter((c) => c.at !== at), { at, name: brush }])); reach(row, at); };
  const press = (e: MouseEvent) => {
    if (!brush || performance.now() - used.current < 400 || !(e.target as Element).closest("[data-word]")) return;
    const r0 = box.current!.getBoundingClientRect(), l = nearest(letters(), e.clientX - r0.left - 5, e.clientY - r0.top + box.current!.scrollTop);
    if (l) put(l.row, l.at);
  };
  return (
    <div ref={box} className={className ? `chord-sheet ${className}` : "chord-sheet"} role="group" aria-label={label} style={{ height, "--size": `${size}px` } as CSSProperties} data-brush={brush ? "" : undefined} onWheel={look} onTouchMove={look} onPointerDown={down} onClick={press} onKeyDown={key}>
      {rows.map((r, i) => r.kind === "empty" ? <div key={i} className="gap-of" /> : r.kind === "part" ? <h4 key={i}>{r.name}</h4> : (
        <p key={i} data-row={i} data-over={r.chords.length ? "" : undefined}>
          {wordsOf(r).map((w, k) => (
            <span key={k} className="word-of" {...(brush && { "data-word": i, "data-start": w[0].at + (/^\s*/.exec(w[0].text)![0].length % Math.max(1, w[0].text.length)), role: "button", tabIndex: 0, "aria-label": `Poner ${printed(brush)} en ${w.map((b) => b.text).join("").trim() || "el final"}` })}>
              {w.map((b, j) => {
                const c = b.chord != null ? r.chords[b.chord] : null, on = c && chosen?.row === i && chosen.chord === b.chord;
                return <span key={j} className="bit-of">{c && <button type="button" data-row={i} data-chord={b.chord} data-letter={c.at} data-on={on ? "" : undefined} data-gone={carry?.row === i && carry.chord === b.chord ? "" : undefined} aria-label={`${printed(c.name)}${r.words ? `, en ${r.words.slice(c.at).trim().split(/\s/)[0] || "el final"}` : ""}`}>{printed(c.name)}</button>}<span data-line={i} data-at={b.at}>{b.text}</span></span>;
              })}
            </span>
          ))}
        </p>
      ))}
      {carry && <><b ref={flying} className="flying-of" aria-hidden="true">{printed(carry.name)}</b><i ref={mark} className="letter-of" aria-hidden="true" /></>}
    </div>
  );
}
