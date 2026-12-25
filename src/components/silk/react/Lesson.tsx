// A lesson that is done on the instrument itself. It says one step, marks the
// part it speaks of with the printer's corners, and goes on when the step has
// been done, not when it has been read. It never covers nor blocks anything.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FEEL, Register } from "../core/body.ts";
import { click, sleep, wake } from "../core/clock.ts";
import { Glyph } from "./Glyph.tsx";
import { Key } from "./Key.tsx";

export type LessonStep = { say: ReactNode; /** What it marks: a selector. */ at?: string };
export type LessonProps = {
  title: string;
  steps: readonly LessonStep[];
  step: number;
  /** Has this step been done? The app knows. */
  done: boolean;
  onStep: (step: number) => void;
  /** Left, or finished. */
  onClose: () => void;
  /** How long it stays on a step that is done before the next, in ms. */
  pause?: number;
  className?: string;
};
export function Lesson({ title, steps, step, done, onStep, onClose, pause = 900, className }: LessonProps) {
  const last = step === steps.length - 1, s = steps[step], next = useRef(onStep);
  next.current = onStep;
  useEffect(() => {
    if (!done) return;
    click(1);
    if (last) return;
    const t = setTimeout(() => next.current(step + 1), pause);
    return () => clearTimeout(t);
  }, [done, step, last, pause]);
  const all = done && last;
  return (
    <section className={className ? `lesson ${className}` : "lesson"} aria-label={title} data-done={done ? "" : undefined}>
      <ol aria-hidden="true">{steps.map((_, i) => <li key={i} data-is={i < step || (i === step && done) ? "done" : i === step ? "now" : undefined} />)}</ol>
      <span className="legend">{title}<b>{step + 1} de {steps.length}</b></span>
      <p role="status" key={step}>{done && <Glyph name="check" />}<span>{s.say}</span></p>
      <div className="pair"><Key icon="rewind" aria-label="Paso anterior" size="compact" voice="quiet" disabled={!step} onClick={() => onStep(step - 1)} />{all ? <Key size="compact" voice="primary" onClick={onClose}>Listo</Key> : <><Key icon="forward" aria-label="Saltar este paso" size="compact" voice="quiet" disabled={last} onClick={() => onStep(step + 1)} /><Key icon="close" aria-label="Dejar la lección" size="compact" voice="quiet" onClick={onClose} /></>}</div>
      {s.at && !all && <Corners at={s.at} done={done} />}
    </section>
  );
}
/** Four corners round a part of the page, that go from one to the next. */
export function Corners({ at, done = false, out = 7 }: { at: string; done?: boolean; out?: number }) {
  const node = useRef<HTMLDivElement>(null), rs = useMemo(() => [0, 1, 2, 3].map(() => new Register(0, { ...FEEL.travel, omega: 19 })), []), first = useRef(true), [host, setHost] = useState<Element | null>(null);
  useLayoutEffect(() => setHost(document.body), []);
  useLayoutEffect(() => {
    const n = node.current;
    if (!n) return;
    const draw = () => { const [x, y, w, h] = rs.map((r) => r.at); n.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; n.style.width = `${Math.max(0, w).toFixed(1)}px`; n.style.height = `${Math.max(0, h).toFixed(1)}px`; };
    // the page moves it at once; only another part makes it travel
    const put = (go: boolean) => {
      const e = document.querySelector(at), r = e?.getBoundingClientRect();
      n.hidden = !r || !r.width;
      if (!r) return;
      [r.left - out, r.top - out, r.width + out * 2, r.height + out * 2].forEach((v, i) => { const s = rs[i]; if (go) { s.follow(v); wake(s, draw); } else if (s.resting) s.snap(v); else s.follow(v); });
      draw();
    };
    put(!first.current);
    first.current = false;
    const e = document.querySelector(at), follow = () => put(false), o = new ResizeObserver(follow);
    if (e) o.observe(e);
    o.observe(document.body);
    addEventListener("scroll", follow, { capture: true, passive: true });
    addEventListener("resize", follow);
    return () => { o.disconnect(); removeEventListener("scroll", follow, true); removeEventListener("resize", follow); rs.forEach(sleep); };
  }, [at, host, out, rs]);
  return host && createPortal(<div ref={node} className="corners-of" data-done={done ? "" : undefined} aria-hidden="true"><i /><i /><i /><i /></div>, host);
}
