import { useEffect, useRef, type CSSProperties } from "react";
import "@lofisons/kinu/pulses.css";

export type Step = {
  on: boolean;
  level?: number;
  /** It may stay silent: a chance or a condition. */
  maybe?: boolean;
  repeat?: number;
};
/** Kinu's step key: a cap in its well, a light and one lamp per repeat. */
function Face({ step }: { step: Step }) {
  return (
    <>
      <span className="kps-well">
        <span className="kps-keytop">
          <i />
        </span>
      </span>
      <span className="kps-lamps" aria-hidden="true">
        {Array.from({ length: Math.max(1, step.repeat ?? 1) }, (_, i) => (
          <i key={i} />
        ))}
      </span>
    </>
  );
}
const face = (step: Step, playing: boolean) => ({
  type: "button" as const,
  className: "kps-step",
  "aria-pressed": step.on,
  "data-playing": playing,
  "data-accepted": !step.maybe,
  style: { "--level": step.level ?? 1 } as CSSProperties,
});

export function StepKey({
  label,
  step,
  playing,
  onClick,
}: {
  label: string;
  step: Step;
  playing: boolean;
  onClick: () => void;
}) {
  return (
    <button {...face(step, playing)} aria-label={label} onClick={onClick}>
      <Face step={step} />
    </button>
  );
}

/** Tap switches, a drag sets the accent, a long press or a right click picks. */
export function StepRow({
  label,
  steps,
  playing,
  picked,
  onToggle,
  onLevel,
  onPick,
  begin,
  end,
}: {
  label: string;
  steps: Step[];
  playing: number;
  picked: number | null;
  onToggle: (i: number) => void;
  onLevel: (i: number, level: number) => void;
  onPick: (i: number) => void;
  begin: () => void;
  end: () => void;
}) {
  const hand = useRef<{
    i: number;
    id: number;
    y: number;
    level: number;
    moved: boolean;
    done: boolean;
    timer: number;
  }>(null);
  function finish(commit: boolean) {
    const g = hand.current;
    if (!g) return;
    clearTimeout(g.timer);
    hand.current = null;
    if (g.moved) end();
    else if (commit && !g.done) onToggle(g.i);
  }
  useEffect(() => () => finish(false), []);
  const level = (s: Step) => Math.min(1, Math.max(0, s.level ?? 1));
  return (
    <div
      className="kps-steps"
      role="group"
      aria-label={"Pasos de " + label}
      onContextMenu={(e) => e.preventDefault()}
    >
      {steps.map((s, i) => (
        <button
          key={i}
          {...face(s, playing === i)}
          aria-current={picked === i ? "step" : undefined}
          aria-label={
            label +
            " " +
            (i + 1) +
            (s.on ? ", acento " + Math.round(level(s) * 100) + " %" : "") +
            (s.on && s.maybe ? ", con condición" : "") +
            (s.on && (s.repeat ?? 1) > 1 ? ", " + s.repeat + " golpes" : "")
          }
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            finish(false);
            const g = {
              i,
              id: e.pointerId,
              y: e.clientY,
              level: level(s),
              moved: false,
              done: false,
              timer: 0,
            };
            if (s.on)
              g.timer = window.setTimeout(() => {
                if (hand.current !== g || g.moved) return;
                g.done = true;
                onPick(i);
              }, 320);
            hand.current = g;
          }}
          onPointerMove={(e) => {
            const g = hand.current;
            if (g?.id !== e.pointerId || g.done || !s.on) return;
            const dy = g.y - e.clientY;
            if (!g.moved && Math.abs(dy) < 4) return;
            if (!g.moved) {
              g.moved = true;
              clearTimeout(g.timer);
              begin();
            }
            onLevel(
              i,
              Math.round(Math.min(1, Math.max(0, g.level + dy / 96)) * 100) /
                100,
            );
          }}
          onPointerUp={(e) => hand.current?.id === e.pointerId && finish(true)}
          onPointerCancel={() => finish(false)}
          onLostPointerCapture={() => finish(false)}
          onContextMenu={(e) => {
            e.preventDefault();
            if (s.on) onPick(i);
          }}
          onClick={(e) => {
            if (!e.detail) onToggle(i);
          }}
          onKeyDown={(e) => {
            if (s.on && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
              e.preventDefault();
              const d = e.key === "ArrowUp" ? 0.05 : -0.05;
              onLevel(
                i,
                Math.round(Math.min(1, Math.max(0, level(s) + d)) * 100) / 100,
              );
            } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              const next =
                e.key === "ArrowLeft"
                  ? e.currentTarget.previousElementSibling
                  : e.currentTarget.nextElementSibling;
              if (next instanceof HTMLElement) next.focus();
            }
          }}
        >
          <Face step={s} />
        </button>
      ))}
    </div>
  );
}

/** The accents of one row, drawn as bars. Swipe across them to shape a phrase. */
export function Accents({
  label,
  steps,
  playing,
  onLevel,
  begin,
  end,
}: {
  label: string;
  steps: Step[];
  playing: number;
  onLevel: (i: number, level: number) => void;
  begin: () => void;
  end: () => void;
}) {
  const down = useRef(false);
  function draw(e: React.PointerEvent<HTMLDivElement>) {
    // Bars keep the wider gaps of the keys above them, so ask each one.
    const bars = [...e.currentTarget.children];
    const i = bars.findIndex((n) => {
      const r = n.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right;
    });
    if (i < 0 || !steps[i].on) return;
    const r = bars[i].getBoundingClientRect();
    const v = Math.min(1, Math.max(0.01, 1 - (e.clientY - r.top) / r.height));
    onLevel(i, Math.round(v * 100) / 100);
  }
  const stop = () => {
    if (!down.current) return;
    down.current = false;
    end();
  };
  return (
    <div
      className="accents"
      role="group"
      aria-label={"Acentos de " + label}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        down.current = true;
        begin();
        draw(e);
      }}
      onPointerMove={(e) => down.current && draw(e)}
      onPointerUp={stop}
      onLostPointerCapture={stop}
    >
      {steps.map((s, i) => (
        <span
          key={i}
          data-on={s.on}
          data-playing={playing === i}
          style={{ "--level": s.on ? (s.level ?? 1) : 0 } as CSSProperties}
        />
      ))}
    </div>
  );
}
