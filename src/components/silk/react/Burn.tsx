// What is burnt in a disc: the groove itself, from the inside out, each song
// as long as it lasts; and the same thing in a line, against what fits.
import { useMemo, useRef, type PointerEvent } from "react";
import { clockOf, RADII, radiusAt, runs, secondAt } from "../core/disc.ts";
import { usePaint } from "./Curves.tsx";
import type { Song } from "./Machines.tsx";
import type { LiveValue } from "./value.ts";

const TURNS = 30, K = 100;
const spiral = (from: number, to: number, capacity: number) => {
  const a = radiusAt(from, capacity), b = radiusAt(to, capacity), pitch = (RADII.data - RADII.mirror) / TURNS;
  if (b - a < 1e-5) return "";
  const n = Math.max(2, Math.ceil(((b - a) / pitch) * 56));
  let d = "";
  for (let i = 0; i <= n; i++) { const r = a + ((b - a) * i) / n, t = ((r - RADII.mirror) / pitch) * 2 * Math.PI - Math.PI / 2; d += `${i ? "L" : "M"}${(K + Math.cos(t) * r * K).toFixed(2)} ${(K + Math.sin(t) * r * K).toFixed(2)}`; }
  return d;
};
export type BurnProps = { songs: readonly Song[]; /** What fits, in seconds. */ capacity?: number; chosen?: Song["id"] | null; onChoose?: (id: Song["id"] | null) => void };
export function Spiral({ songs, capacity = 4800, chosen, onChoose, written, title }: BurnProps & { /** How many seconds are burnt. */ written?: LiveValue; title: string }) {
  const all = useMemo(() => runs(songs), [songs]), gap = capacity * 0.006, root = useRef<SVGSVGElement>(null);
  const paths = useMemo(() => all.map((r) => spiral(r.from + gap / 2, Math.min(r.to, capacity) - gap / 2, capacity)), [all, capacity, gap]);
  // what is burnt turns to ink, and the laser is the one point of colour
  const burnt = usePaint<number | null, SVGGElement>(written, (g, v) => {
    const s = v ?? 0;
    [...g.children].forEach((n, i) => { const r = all[i], share = !r || s <= r.from ? 0 : Math.min(1, (s - r.from) / (r.to - r.from)); if (n.getAttribute("data-at") !== String(share)) { n.setAttribute("data-at", String(share)); n.setAttribute("d", share ? spiral(r.from + gap / 2, r.from + gap / 2 + (Math.min(r.to, capacity) - r.from - gap) * share, capacity) : ""); } });
  });
  const laser = usePaint<number | null, SVGCircleElement>(written, (n, v) => {
    const s = v ?? 0, on = s > 0 && s < Math.min(capacity, all.at(-1)?.to ?? 0), r = radiusAt(s, capacity), t = ((r - RADII.mirror) / (RADII.data - RADII.mirror)) * TURNS * 2 * Math.PI - Math.PI / 2;
    n.style.display = on ? "" : "none"; n.setAttribute("cx", String(K + Math.cos(t) * r * K)); n.setAttribute("cy", String(K + Math.sin(t) * r * K));
  });
  const over = (e: PointerEvent) => { const b = root.current!.getBoundingClientRect(), r = Math.hypot(e.clientX - b.x - b.width / 2, e.clientY - b.y - b.height / 2) / (b.width / 2), s = secondAt(r, capacity); const hit = r > RADII.mirror && r < RADII.data ? all.find((x) => s >= x.from && s < x.to) : null; if ((hit?.song.id ?? null) !== (chosen ?? null)) onChoose?.(hit?.song.id ?? null); };
  return (
    <svg ref={root} className="groove-of" viewBox="0 0 200 200" role="img" aria-label={`${title}: ${songs.length} canciones, ${clockOf(all.at(-1)?.to ?? 0)}`} onPointerMove={over} onPointerDown={over} onPointerLeave={() => onChoose?.(null)}>
      <circle cx={K} cy={K} r={K - 0.6} /><circle className="cd-hair" cx={K} cy={K} r={RADII.mirror * K} /><circle className="cd-hair" cx={K} cy={K} r={RADII.stack * K} /><circle cx={K} cy={K} r={RADII.hole * K} />
      <g className="track-of">{paths.map((d, i) => <path key={all[i].song.id} d={d} data-chosen={all[i].song.id === chosen || undefined} />)}</g>
      <g ref={burnt} className="track-of burnt-of">{all.map((r) => <path key={r.song.id} data-chosen={r.song.id === chosen || undefined} />)}</g>
      <circle ref={laser} className="laser-of" r={2.6} />
    </svg>
  );
}

/** The minutes of a disc, and what of the list goes past them. */
export function Fits({ songs, capacity = 4800, chosen, onChoose }: BurnProps) {
  const all = runs(songs), total = all.at(-1)?.to ?? 0, scale = Math.max(capacity, total), left = capacity - total, out = all.filter((r) => r.to > capacity).length;
  return (
    <div className="fits-of" data-over={left < 0 || undefined}>
      <div className="fits-bar" aria-hidden="true">
        {all.map((r) => <i key={r.song.id} data-chosen={r.song.id === chosen || undefined} data-out={r.to > capacity || undefined} style={{ left: `${(r.from / scale) * 100}%`, width: `calc(${((r.to - r.from) / scale) * 100}% - 2px)` }} onPointerEnter={() => onChoose?.(r.song.id)} onPointerLeave={() => onChoose?.(null)} />)}
        <b style={{ left: `${(capacity / scale) * 100}%` }} />
      </div>
      <p role="status"><span>{clockOf(total)} de {capacity / 60} min</span><span>{left >= 0 ? `Quedan ${clockOf(left)}` : `Sobran ${clockOf(-left)}: ${out === 1 ? "una canción no cabe" : `${out} canciones no caben`}`}</span></p>
    </div>
  );
}
