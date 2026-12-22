import { useLayoutEffect, useRef } from "react";
import { drawCable, socket } from "@lofisons/kinu/audio";
import "@lofisons/kinu/socket.css";

/** One plug and one cable colour for each source. */
export const leads = [
  { finish: "brass", tone: "peach" },
  { finish: "ice", tone: "ice" },
  { finish: "lilac", tone: "lilac" },
  { finish: "mint", tone: "mint" },
] as const;

// The routes stay in music.ts, so these parts only draw what the patch bay
// already decided. source is −1 for an empty destination.
export function Jack({
  direction,
  source,
  connected,
}: {
  direction: "in" | "out";
  source: number;
  connected: boolean;
}) {
  const host = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    host.current!.replaceChildren(
      socket({
        direction,
        connected,
        finish: leads[Math.max(0, source)].finish,
        size: 38,
      }),
    );
  }, [direction, source, connected]);
  return <span ref={host} className="jack" aria-hidden="true" />;
}

/** Centre of a jack, in percent of the panel. Sources first. */
const place = (jack: number) => (jack + 0.5) * 12.5;
export function Leads({
  routes,
  held,
}: {
  routes: number[];
  /** The source in hand and where the finger is. */
  held: { source: number; at: number } | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Drawn when something changes. The flower keeps the frame budget.
  useLayoutEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext("2d")!;
    function draw() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        ratio = devicePixelRatio;
      const width = Math.round(w * ratio),
        height = Math.round(h * ratio);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, w, h);
      if (!w) return;
      const style = getComputedStyle(canvas);
      const top = parseFloat(style.getPropertyValue("--jack-y"));
      routes.forEach((route, i) => {
        const moving = held?.source === i;
        if (route < 0 && !moving) return;
        const a: [number, number] = [(place(i) * w) / 100, top],
          b: [number, number] = moving
            ? [(held.at * w) / 100, top + 26]
            : [(place(4 + route) * w) / 100, top];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        // Longer leads hang lower. Kinu adds 14.6% of the length by itself
        // and its curve drops three quarters of the sag.
        const room = (h - top - 14) / 0.75;
        const sag = room * (0.62 + (0.38 * length) / w) - i * 5;
        drawCable(
          g,
          a,
          b,
          (
            style.getPropertyValue("--pastel-" + leads[i].tone) ||
            style.getPropertyValue("--" + leads[i].tone)
          ).trim(),
          {
            width: 6,
            slack: sag - length * 0.146,
            hanging: true,
            terminals: false,
            ghost: moving,
          },
        );
      });
    }
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    window.addEventListener("garden:paint", draw);
    return () => {
      observer.disconnect();
      window.removeEventListener("garden:paint", draw);
    };
  }, [routes, held]);
  return <canvas ref={ref} aria-hidden="true" />;
}
