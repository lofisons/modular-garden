import { useEffect, useRef } from "react";
import type { Player } from "./player";
import { Flora, lattice, sandGarden } from "./flora";

export function Monitor({ player }: { player: Player }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext("2d")!;
    const style = getComputedStyle(document.documentElement);
    const color = (name: string) => style.getPropertyValue("--" + name);
    let ink = color("ink"),
      petal = color("petal") || color("ice"),
      scope = color("peach");
    const niwa = () => document.documentElement.dataset.theme === "niwa";
    let raked = niwa();
    const flora = new Flora();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let id = 0,
      visible = true,
      prevWave = -1,
      wasActive = false;
    const repaint = () => {
      ink = color("ink");
      petal = color("petal") || color("ice");
      scope = color("peach");
      raked = niwa();
      prevWave = -1;
    };
    window.addEventListener("garden:paint", repaint);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    observer.observe(canvas);
    function draw() {
      const active = !!player.engine;
      if (
        visible &&
        !document.hidden &&
        !document.querySelector("dialog[open]") &&
        (active || wasActive || prevWave !== player.patch.wave[0])
      ) {
        prevWave = player.patch.wave[0];
        wasActive = active;
        flora.read(player, reduce.matches);
        g.clearRect(0, 0, 900, 540);
        if (raked)
          sandGarden(g, 900, 540, ink, petal, flora.energy, reduce.matches);
        else lattice(g, 0, 0, 900, 540, ink, 45);
        flora.flower(g, 85, 10, 730, 478, 5 + prevWave, ink, petal);
        flora.scope(g, 0, 481, 900, 54, scope, petal, 3);
      }
      id = window.setTimeout(
        draw,
        !visible || !active ? 180 : reduce.matches ? 180 : 40,
      );
    }
    draw();
    return () => {
      clearTimeout(id);
      observer.disconnect();
      window.removeEventListener("garden:paint", repaint);
    };
  }, [player]);
  return (
    <canvas
      width={900}
      height={540}
      ref={ref}
      aria-label="Flor modulada por el nivel de salida y forma de onda del máster"
    />
  );
}
