// Jacks and the cables between them. A cable is taken by its plug: drag it, or
// touch one jack and then the other. It weighs, so it swings and hangs; which
// jacks it joins is the host's at once.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { click, motion, sleep, wake } from "../core/clock.ts";
import { joins, plug, Rope, unplug, type Cable, type End, type Jack } from "../core/rope.ts";
import type { Source } from "./Curves.tsx";
import { say } from "../core/words.ts";

export type SocketKind = "mini" | "jack" | "xlr-in" | "xlr-out" | "din";
const round = (a: number, r: number, y = 0) => ({ cx: 22 + r * Math.cos((a * Math.PI) / 180), cy: 22 + y + r * Math.sin((a * Math.PI) / 180) });
export const Socket = ({ kind = "mini", size = 32 }: { kind?: SocketKind; size?: number }) => (
  <svg className="socket" data-kind={kind} width={size} height={size} viewBox="0 0 44 44" aria-hidden="true">
    <circle className="collar" cx={22} cy={22} r={19} />
    {kind === "mini" && <circle cx={22} cy={22} r={9} />}
    {kind === "jack" && <circle cx={22} cy={22} r={14} />}
    {kind === "din" && <>{[0, 45, 90, 135, 180].map((a) => <circle key={a} {...round(a, 11, -1)} r={1.8} />)}<path d="M18.500 3.500v4h7v-4" /></>}
    {kind === "xlr-in" && <>{[-90, 30, 150].map((a) => <circle key={a} {...round(a, 9)} r={3.2} />)}<path d="M18.500 3.500v3.500h7V3.500" /></>}
    {kind === "xlr-out" && [-90, 30, 150].map((a) => <circle key={a} {...round(a, 9)} r={1.8} />)}
  </svg>
);

export type PatchJack = Jack & { label: string; socket?: SocketKind; /** The colour of the cables that leave it. */ tone?: string };
export type PatchBayProps = {
  label: string; jacks: readonly PatchJack[]; value: readonly Cable[];
  /** Once each time a plug goes in or comes out. */
  onValueChange: (cables: Cable[]) => void;
  /** How strong each output is now, 0 to 1: its cables show it. */
  live?: Source<Readonly<Record<string, number>>>;
  /** What it says while no cable is in the hand. */
  hint?: string;
  /** Px of cable to spare. */
  slack?: number; className?: string; style?: CSSProperties;
};

const NS = "http://www.w3.org/2000/svg", key = (c: Cable) => c.from + "→" + c.to;
/** A cable as it is drawn: its edge, its colour, what runs in it and its two plugs. */
export class Cord {
  rope: Rope;
  private node = document.createElementNS(NS, "g");
  private lines: SVGPathElement[];
  private plugs: SVGGElement[];
  gone = false;
  constructor(at: SVGSVGElement, rope: Rope, readonly from: string, tone: string, plugs = true) {
    this.rope = rope;
    this.node.setAttribute("class", "cord");
    this.node.style.setProperty("--wire", tone);
    this.node.innerHTML = '<path class="gap-of"/><path class="edge-of"/><path class="wire"/><path class="runs"/>' + (plugs ? '<g class="plug"><circle class="plug-foot" r="8"/><circle class="plug-top" r="8"/></g>'.repeat(2) : "");
    at.append(this.node);
    this.lines = [...this.node.querySelectorAll("path")];
    this.plugs = [...this.node.querySelectorAll<SVGGElement>(".plug")];
    this.draw();
  }
  draw = () => {
    const { x, y, path } = this.rope, n = x.length - 1;
    this.lines.forEach((l) => l.setAttribute("d", path));
    this.plugs.forEach((p, i) => p.setAttribute("transform", `translate(${x[i ? n : 0].toFixed(1)} ${(y[i ? n : 0] - (p.dataset.up ? 5 : 0)).toFixed(1)})`));
  };
  run = () => wake(this.rope, this.draw);
  lift(end: End, up: boolean) { const p = this.plugs[end === "a" ? 0 : 1]; up ? (p.dataset.up = "1") : delete p.dataset.up; this.draw(); }
  level(v: number) { this.lines[3].style.opacity = String(Math.min(1, v)); }
  /** It falls, and is gone. */
  fall() {
    this.gone = true;
    if (motion.still) return this.remove();
    this.rope.drop("a"); this.rope.drop("b"); this.run();
    this.node.classList.add("falls");
    setTimeout(() => this.remove(), 420);
  }
  remove() { sleep(this.rope); this.node.remove(); }
}

type Hand = { cord: Cord; fixed: PatchJack; end: End; was?: Cable; from: [number, number]; moved: boolean; kept: boolean; near: PatchJack | null; key?: boolean };

export function PatchBay({ label, jacks, value, onValueChange, live, hint, slack = 24, className, style }: PatchBayProps) {
  const box = useRef<HTMLDivElement>(null), art = useRef<SVGSVGElement>(null), cords = useRef(new Map<string, Cord>()), hand = useRef<Hand | null>(null);
  const [carried, setCarried] = useState<PatchJack | null>(null), [word, setWord] = useState("");
  const now = useRef({ jacks, value, onValueChange }); now.current = { jacks, value, onValueChange };
  const find = (id: string) => now.current.jacks.find((j) => j.id === id)!;
  const tone = (id: string) => { const outs = now.current.jacks.filter((j) => j.side === "out"), i = outs.findIndex((j) => j.id === id); return outs[i]?.tone ?? `var(--channel-${Math.max(0, i) % 8})`; };
  const spot = (id: string): [number, number] => { const b = box.current!.getBoundingClientRect(), n = box.current!.querySelector(`[data-jack="${CSS.escape(id)}"] .socket`)!.getBoundingClientRect(); return [n.x - b.x + n.width / 2, n.y - b.y + n.height / 2]; };

  useEffect(() => setWord(""), [hint]); // what the host has to say now is newer
  // the cables there should be: a new one starts taut and drops, one that is not there any more falls
  useLayoutEffect(() => {
    const all = cords.current, want = new Set(value.map(key));
    for (const [k, c] of all) if (!want.has(k)) { all.delete(k); if (hand.current?.cord !== c) c.fall(); }
    for (const c of value) {
      if (all.has(key(c)) || !find(c.from) || !find(c.to)) continue;
      const cord = new Cord(art.current!, new Rope(...spot(c.from), ...spot(c.to), slack), c.from, tone(c.from));
      all.set(key(c), cord);
      cord.run();
    }
  }, [value, slack]);
  useEffect(() => {
    const place = () => { for (const c of now.current.value) { const cord = cords.current.get(key(c)); if (cord) { cord.rope.hold("a", ...spot(c.from)); cord.rope.hold("b", ...spot(c.to)); cord.run(); } } };
    const o = new ResizeObserver(place);
    o.observe(box.current!);
    document.fonts?.ready.then(() => box.current && place());
    return () => { o.disconnect(); for (const c of cords.current.values()) c.remove(); cords.current.clear(); hand.current?.cord.remove(); hand.current = null; };
  }, []);
  useEffect(() => {
    if (!live) return;
    const put = () => { const v = live.getSnapshot(); for (const c of cords.current.values()) c.level(v[c.from] ?? 0); hand.current?.cord.level(v[hand.current.cord.from] ?? 0); };
    put();
    return live.subscribe(put);
  }, [live]);

  const at = (e: { clientX: number; clientY: number }): [number, number] => { const b = box.current!.getBoundingClientRect(); return [e.clientX - b.x, e.clientY - b.y]; };
  const aim = (x: number, y: number) => { const h = hand.current; if (!h) return; h.cord.rope.hold(h.end, x, y); h.cord.run(); };
  const mark = (j: PatchJack | null) => { const h = hand.current; if (h) h.near = j; for (const n of box.current!.querySelectorAll<HTMLElement>("[data-jack]")) j?.id === n.dataset.jack ? (n.dataset.near = "") : delete n.dataset.near; };
  /** The jack under the hand, with room around it. */
  const under = (x: number, y: number) => { let best: PatchJack | null = null, d = 32; for (const j of now.current.jacks) { const s = spot(j.id), r = Math.hypot(s[0] - x, s[1] - y); if (r < d) { d = r; best = j; } } return best; };

  const grab = (j: PatchJack, from: [number, number], byKey = false) => {
    const was = j.side === "in" ? now.current.value.find((c) => c.to === j.id) : undefined, fixed = was ? find(was.from) : j;
    let cord: Cord;
    if (was) { cord = cords.current.get(key(was))!; }
    else { const s = spot(j.id); cord = new Cord(art.current!, new Rope(...s, ...s, slack), j.id, j.side === "out" ? tone(j.id) : "var(--soft)"); }
    const end: End = was || j.side === "out" ? "b" : "a";
    hand.current = { cord, fixed, end, was, from, moved: false, kept: false, near: null, key: byKey };
    cord.lift(end, true);
    click(0.5);
    setCarried(fixed);
    setWord(say(`Cable en la mano desde ${fixed.label}. Elige una ${fixed.side === "out" ? "entrada" : "salida"}, o Escape para dejarlo.`, `Cable in hand from ${fixed.label}. Choose an ${fixed.side === "out" ? "input" : "output"}, or Escape to leave it.`));
  };
  const let_go = () => { hand.current = null; mark(null); setCarried(null); for (const n of box.current?.querySelectorAll<HTMLElement>("[data-jack]") ?? []) delete n.dataset.near; };
  /** Plugs it into `j`, or lets it fall. */
  const finish = (j: PatchJack | null) => {
    const h = hand.current;
    if (!h) return;
    if (j && !joins(h.fixed, j)) {
      setWord(j.side === h.fixed.side ? say(`${j.label} también es una ${j.side === "in" ? "entrada" : "salida"}`, `${j.label} is an ${j.side === "in" ? "input" : "output"} too`) : say(`${h.fixed.label} lleva ${h.fixed.kind}; ${j.label} es de ${j.kind}`, `${h.fixed.label} carries ${h.fixed.kind}; ${j.label} takes ${j.kind}`));
      j = null;
    } else setWord("");
    let all = now.current.value as Cable[];
    if (h.was) all = unplug(all, h.was);
    h.cord.lift(h.end, false);
    if (h.was) cords.current.delete(key(h.was));
    if (j) {
      const c = h.fixed.side === "out" ? { from: h.fixed.id, to: j.id } : { from: j.id, to: h.fixed.id };
      const old = cords.current.get(key(c));
      all = plug(all, c);
      if (old) { h.cord.remove(); }
      else if (h.fixed.side === "in") h.cord.remove(); // it takes the colour of the output it came to
      else { cords.current.set(key(c), h.cord); h.cord.rope.hold("b", ...spot(j.id)); h.cord.run(); }
      click(1);
      setWord(`${find(c.from).label} ${say("conectado a", "connected to")} ${find(c.to).label}`);
    } else { h.cord.fall(); click(0.4); }
    let_go();
    const was = now.current.value;
    if (all.length !== was.length || all.some((c) => !was.some((o) => key(o) === key(c)))) now.current.onValueChange(all);
  };
  const back = () => {
    const h = hand.current;
    if (!h) return;
    h.cord.lift(h.end, false);
    if (h.was && cords.current.has(key(h.was))) { h.cord.rope.hold("b", ...spot(h.was.to)); h.cord.run(); } else h.cord.fall();
    let_go();
    setWord("");
  };
  const acts = useRef({ finish, back, aim, mark, under, at }); acts.current = { finish, back, aim, mark, under, at };
  useEffect(() => {
    if (!carried) return;
    const move = (e: globalThis.PointerEvent) => {
      const h = hand.current, a = acts.current; if (!h) return;
      const p = a.at(e);
      if (Math.hypot(p[0] - h.from[0], p[1] - h.from[1]) > 6) h.moved = true;
      if (!h.moved) return;
      const j = a.under(...p), good = j && joins(h.fixed, j) ? j : null;
      a.mark(good);
      good ? a.aim(...spot(good.id)) : a.aim(...p);
    };
    const up = (e: globalThis.PointerEvent) => { const h = hand.current; if (!h || h.key) return; if (h.moved && !h.kept) acts.current.finish(acts.current.under(...acts.current.at(e))); else if (!h.kept) { h.kept = true; h.from = acts.current.at(e); h.moved = false; } };
    const down = (e: globalThis.PointerEvent) => { const h = hand.current; if (!h?.kept && !h?.key) return; if (!(e.target as Element).closest?.("[data-jack]") || !box.current!.contains(e.target as Node)) acts.current.finish(null); };
    const lost = () => acts.current.back();
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key !== "Escape") return; e.preventDefault(); e.stopPropagation(); acts.current.back(); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", lost); addEventListener("pointerdown", down); addEventListener("blur", lost); addEventListener("keydown", esc, true);
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", lost); removeEventListener("pointerdown", down); removeEventListener("blur", lost); removeEventListener("keydown", esc, true); };
  }, [carried]);

  const press = (e: PointerEvent, j: PatchJack) => {
    if (e.button) return;
    if ((e.target as Element).hasPointerCapture?.(e.pointerId)) (e.target as Element).releasePointerCapture(e.pointerId);
    if (hand.current) { hand.current.fixed.id === j.id && !hand.current.was ? finish(null) : finish(j); return; }
    grab(j, at(e));
  };
  const keys = (e: KeyboardEvent, j: PatchJack) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (e.repeat) return;
      if (hand.current) return hand.current.fixed.id === j.id && !hand.current.was ? finish(null) : finish(j);
      grab(j, spot(j.id), true);
      const s = spot(j.id); aim(s[0] + 14, s[1] + 46);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      if (hand.current) return back();
      const left = now.current.value.filter((c) => c.from !== j.id && c.to !== j.id);
      if (left.length !== now.current.value.length) { click(0.5); setWord(`${j.label} ${say("sin cables", "without cables")}`); now.current.onValueChange(left); }
    } else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const row = [...now.current.jacks].sort((a, b) => (a.side === b.side ? 0 : a.side === "out" ? -1 : 1)), i = row.indexOf(j), side = row.filter((o) => o.side === j.side), other = row.filter((o) => o.side !== j.side);
      const to = e.key === "ArrowRight" ? row[i + 1] : e.key === "ArrowLeft" ? row[i - 1] : other[Math.min(side.indexOf(j), other.length - 1)];
      if (to) box.current!.querySelector<HTMLElement>(`[data-jack="${CSS.escape(to.id)}"]`)?.focus();
    }
  };
  const reach = (j: PatchJack) => { const h = hand.current; if (!h?.key || h.fixed.id === j.id) return; const s = spot(j.id), good = joins(h.fixed, j); mark(good ? j : null); aim(s[0] - 12, s[1] + 26); };
  const jack = (j: PatchJack) => {
    const joined = value.filter((c) => c.from === j.id || c.to === j.id).map((c) => find(c.from === j.id ? c.to : c.from)?.label), fits = !carried || carried.id === j.id || joins(carried, j);
    return (
      <button key={j.id} type="button" className="jack-of" data-jack={j.id} data-side={j.side} data-dim={fits ? undefined : ""}
        aria-label={`${j.label}, ${j.side === "out" ? say("salida", "output") : say("entrada", "input")}${j.kind ? ` ${j.kind}` : ""}, ${joined.length ? `${say("con cable a", "connected to")} ${joined.join(say(" y ", " and "))}` : say("libre", "free")}`}
        onPointerDown={(e) => press(e, j)} onKeyDown={(e) => keys(e, j)} onFocus={() => reach(j)}>
        <b>{j.label}</b><Socket kind={j.socket} />
      </button>
    );
  };
  return (
    <div role="group" aria-label={label} className={className ? `bay ${className}` : "bay"} data-carrying={carried ? "" : undefined} style={style}>
      <p className="over-of"><span className="legend">{label}</span><span className="bay-word" role="status">{word || hint}</span></p>
      <div ref={box} className="jacks">
        {(["out", "in"] as const).map((side) => <div key={side} className="jack-row" data-side={side} style={{ gridTemplateColumns: `repeat(${jacks.filter((j) => j.side === side).length}, minmax(0, 1fr))` }}><span className="legend" aria-hidden="true">{side === "out" ? say("Salen", "Out") : say("Entran", "In")}</span>{jacks.filter((j) => j.side === side).map(jack)}</div>)}
        <svg ref={art} className="cords" aria-hidden="true" />
      </div>
    </div>
  );
}
