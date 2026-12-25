// Cases that stand together, and the leads that go from one to another. The
// leads show how they are joined; what may be patched by hand is a PatchBay.
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Rope } from "../core/rope.ts";
import type { Source } from "./Curves.tsx";
import { Cord } from "./Patch.tsx";

/** `from` and `to` are the ids of two ports. */
export type Lead = { from: string; to: string; tone?: string };
export function Rack({ label, leads, live, slack = 34, children, className, style }: { label: string; leads: readonly Lead[]; /** How strong each port is, by its id, 0 to 1. */ live?: Source<Readonly<Record<string, number>>>; slack?: number; children: ReactNode; className?: string; style?: CSSProperties }) {
  const box = useRef<HTMLElement>(null), art = useRef<SVGSVGElement>(null), all = useRef<Cord[]>([]);
  const set = leads.map((l) => `${l.from}>${l.to}>${l.tone ?? ""}`).join(" ");
  useEffect(() => {
    const spot = (id: string) => { const n = box.current!.querySelector<HTMLElement>(`[data-port="${CSS.escape(id)}"]`), b = box.current!.getBoundingClientRect(), r = n?.getBoundingClientRect(); return r?.width ? ([(n!.dataset.side === "right" ? r.right : r.left) - b.x, r.y - b.y + r.height / 2] as const) : null; };
    const place = () => leads.forEach((l, i) => {
      const a = spot(l.from), b = spot(l.to), c = all.current[i];
      if (!a || !b) { c?.remove(); delete all.current[i]; return; }
      if (!c) { (all.current[i] = new Cord(art.current!, new Rope(...a, ...b, slack, 13), l.from, l.tone ?? `var(--channel-${i % 8})`, false)).run(); return; }
      c.rope.hold("a", ...a); c.rope.hold("b", ...b); c.run();
    });
    place();
    const o = new ResizeObserver(place);
    o.observe(box.current!);
    for (const n of box.current!.querySelectorAll(".casing")) o.observe(n);
    return () => { o.disconnect(); all.current.forEach((c) => c.remove()); all.current = []; };
  }, [set, slack]);
  useEffect(() => {
    if (!live) return;
    const put = () => { const v = live.getSnapshot(); all.current.forEach((c) => c.level(v[c.from] ?? 0)); };
    put();
    return live.subscribe(put);
  }, [live, set]);
  return <section ref={box} className={className ? `rack-of ${className}` : "rack-of"} aria-label={label} style={style}>{children}<svg ref={art} className="cords" aria-hidden="true" /></section>;
}
