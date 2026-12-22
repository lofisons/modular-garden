import { useLayoutEffect, useRef } from "react";
import { drawCable, socket } from "@lofisons/kinu/audio";

// Kinu pilot. VCO A's lead and the two jacks it joins. The routes stay in
// music.ts, so these parts only draw what the patch bay already decided.
export function Jack({
  direction,
  connected,
}: {
  direction: "in" | "out";
  connected: boolean;
}) {
  const host = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    host.current!.replaceChildren(
      socket({ direction, connected, finish: "brass", size: 30 }),
    );
  }, [direction, connected]);
  return <span ref={host} className="kinuJack" aria-hidden="true" />;
}

// from and to are percentages of the width, like the SVG leads next to it.
export function Lead({
  from,
  to,
  held,
}: {
  from: number;
  to: number | null;
  held: boolean;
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
      if (to === null || !w) return;
      // The SVG box starts 30 px down, with the jacks centred on its edge.
      const box = h - 30;
      const a: [number, number] = [(from * w) / 100, 30 + box * 0.01],
        b: [number, number] = [
          (to * w) / 100,
          30 + box * (held ? 0.24 : 0.01),
        ];
      // Hang as low as the neighbours. Kinu adds 14.6% of the length itself.
      // The curve drops three quarters of the sag. Leave room for the shadow.
      const sag = Math.min(
        ((71 + (to - from) * 0.54) * box) / 100,
        (h - (a[1] + b[1]) / 2 - 14) / 0.75,
      );
      drawCable(g, a, b, getComputedStyle(canvas).color, {
        width: 6,
        slack: sag - Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.146,
        hanging: true,
        terminals: false,
        ghost: held,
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
  }, [from, to, held]);
  return <canvas ref={ref} aria-hidden="true" />;
}
