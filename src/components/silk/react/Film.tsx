// A song as a film: the sheet, its instruments and its camera, drawn at the second that is heard.
import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { motion } from "../core/clock.ts";
import { Film as Reel, type Cue, type Music, type Shot } from "../core/film.ts";
import type { MachineId } from "../film/machines.ts";
import { inksAt, inksOf, type Faces } from "../film/pen.ts";
import { drawFilm, FORMATS, type Format, type Look } from "../film/stage.ts";
import type { Palette } from "../core/palettes.ts";
import type { LiveValue } from "./value.ts";

export type FilmProps = {
  music: Music;
  /** The second that is heard. */
  now: LiveValue;
  format?: Format; machine?: MachineId | readonly { at: number; id: MachineId }[]; camera?: "auto" | Shot | readonly Cue[];
  /** Its own palette, and which of its accents. Without it, the page's. */
  palette?: Pick<Palette, "tokens" | "channels" | "accents" | "dark">; accent?: string;
  /** The grain of the paper, as a risograph print has it. */
  paper?: boolean;
  /** The words and the picture of the disc. */
  disc?: Look["disc"]; count?: string;
  faces?: Faces; brand?: Look["brand"]; className?: string; style?: CSSProperties;
};
export function Film({ music, now, format = "16:9", machine = "patchbay", camera = "auto", palette, accent, paper = true, disc, count, faces, brand, className, style }: FilmProps) {
  const canvas = useRef<HTMLCanvasElement>(null), reel = useMemo(() => new Reel(music), [music]), sheet = FORMATS[format], ask = useRef<() => void>(() => {});
  const latest = useRef<Omit<Look, "inks">>(null!); latest.current = { format, machine, camera, paper, disc, count, faces, brand };
  useEffect(() => {
    const n = canvas.current!, g = n.getContext("2d", { alpha: false })!;
    let raf = 0, inks = palette ? inksOf(palette, accent) : inksAt(n);
    const draw = () => { raf = 0; if (n.width) drawFilm(g, n.width, n.height, reel, now.getSnapshot() ?? 0, { ...latest.current, paper: latest.current.paper && !("paper" in document.documentElement.dataset), inks, still: motion.still }); };
    const run = (ask.current = () => { raf ||= requestAnimationFrame(draw); });
    const size = new ResizeObserver(() => { const w = Math.min(sheet.w * 1.5, Math.round(n.clientWidth * (devicePixelRatio || 1))); if (w && w !== n.width) { n.width = w; n.height = Math.round((w * sheet.h) / sheet.w); draw(); } }); size.observe(n);
    // (where the whole page is on paper, the film is not given a second one)
    const dress = () => { if (!palette) inks = inksAt(n); run(); }, worn = new MutationObserver(dress); worn.observe(document.documentElement, { attributes: true }); worn.observe(document.body, { attributes: true });
    const look = matchMedia("(prefers-color-scheme: dark)"); look.addEventListener("change", dress);
    // letters on a canvas are not waited for by the page
    void Promise.all(["400 20px Dela", '400 20px "Dela Kana"', '400 20px "Geist Pixel"', '600 20px "Geist Mono"'].map((f) => document.fonts.load(f, "Aガモ"))).then(run, run);
    const off = now.subscribe(run); run();
    return () => { off(); size.disconnect(); worn.disconnect(); look.removeEventListener("change", dress); cancelAnimationFrame(raf); ask.current = () => {}; };
  }, [reel, now, palette, accent, sheet]);
  useEffect(() => ask.current(), [machine, camera, paper, disc, count, faces, brand]);
  return <canvas ref={canvas} className={className ? `film-of ${className}` : "film-of"} role="img" aria-label={[music.title, music.artist].filter(Boolean).join(", ")} style={{ aspectRatio: `${sheet.w} / ${sheet.h}`, ...style }} />;
}
