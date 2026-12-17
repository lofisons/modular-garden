import { useEffect, useRef } from "react";
import type { Player } from "./player";
export function Monitor({ player, dark }: { player: Player; dark: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext("2d")!;
    const style = getComputedStyle(document.documentElement);
    const color = (name: string) => style.getPropertyValue("--" + name);
    const ink = "#fff4df";
    const wave = new Float32Array(2048);
    let id = 0,
      angle = 0.12,
      last = performance.now();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function draw() {
      const scope = player.engine?.scope;
      if (scope) scope.getFloatTimeDomainData(wave);
      else wave.fill(0);
      let sum = 0;
      for (let i = 0; i < wave.length; i++) sum += wave[i] * wave[i];
      const energy = Math.min(1, Math.sqrt(sum / wave.length) * 5);
      const now = performance.now();
      if (!still && energy > 0.0001)
        angle += Math.min(60, now - last) * (0.00018 + energy * 0.00054);
      last = now;
      g.clearRect(0, 0, 900, 540);
      g.lineWidth = 1.4;
      g.strokeStyle = ink;
      g.globalAlpha = 0.22;
      g.beginPath();
      for (let x = 45; x < 900; x += 45) {
        g.moveTo(x, 0);
        g.lineTo(x, 540);
      }
      for (let y = 45; y < 540; y += 45) {
        g.moveTo(0, y);
        g.lineTo(900, y);
      }
      g.stroke();
      g.globalAlpha = 0.58;
      for (let x = 10; x < 900; x += 10)
        ((g.fillStyle = ink), g.fillRect(x, 266, 1, 9));
      for (let y = 10; y < 540; y += 10) g.fillRect(446, y, 9, 1);
      const petals = 5 + player.patch.wave[0];
      for (let trail = 6; trail >= 0; trail--) {
        const phi = angle + trail * 0.051;
        g.strokeStyle = trail === 0 ? ink : color("sky");
        g.lineWidth = trail ? 2.15 : 4;
        g.globalAlpha = 1 - trail * 0.118;
        g.beginPath();
        for (let i = 0; i <= 960; i++) {
          const t = (i * Math.PI) / 480;
          const r =
            158 + 23 * energy + (56 + energy * 6) * Math.cos(petals * t + phi);
          const a = t + 0.39 * Math.sin(petals * t - phi * 0.7) + phi * 0.32;
          const x = 450 + 1.35 * r * Math.cos(a),
            y = 270 + r * Math.sin(a);
          g.lineTo(x, y);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
      g.strokeStyle = color("orange");
      g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i < 900; i++)
        g.lineTo(i, 509 - Math.min(26, Math.max(-26, wave[i] * 72)));
      g.stroke();
      id = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(id);
  }, [player, dark]);
  return (
    <canvas
      width={900}
      height={540}
      ref={ref}
      aria-label="Flor modulada por el nivel de salida y forma de onda del máster"
    />
  );
}
