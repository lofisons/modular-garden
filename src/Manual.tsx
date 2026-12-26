import { tr } from "./language";
import { useLayoutEffect, useRef, useState } from "react";
import { Button, Diagram, lessons as book } from "#face";
const number = (n: number) => String(n + 1).padStart(2, "0");
function line(text: string) {
  return text
    .split("**")
    .map((word, i) => (i % 2 ? <strong key={i}>{word}</strong> : word));
}
export function Lesson({ index }: { index: number }) {
  const l = book()[index];
  return (
    <div className="lesson">
      <div className="chapter">
        {number(index)} / {tr(l.panel)}
      </div>
      <h2>{l.title}</h2>
      <p className="intro">{line(l.intro)}</p>
      <Diagram name={l.key} />
      <dl>
        {l.items.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{line(v)}</dd>
          </div>
        ))}
      </dl>
      <div className="try">
        <h3>{tr("Pruébalo")}</h3>
        <ol>
          {l.steps.map((s, i) => (
            <li key={i}>{line(s)}</li>
          ))}
        </ol>
      </div>
      <p className="advice">{line(l.tip)}</p>
    </div>
  );
}
export function Manual({
  onClose,
  exercise,
  visit,
  panel,
}: {
  onClose: () => void;
  exercise?: number;
  visit: (p: string, index: number) => void;
  panel: string;
}) {
  const lessons = book();
  const [index, choose] = useState(() => {
    if (exercise !== undefined) return exercise;
    const n = lessons.findIndex((l) => l.panel === panel);
    return panel === "Bloom en vivo" || n < 0 ? 0 : n;
  });
  const ref = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [index]);
  const current = lessons[index];
  return (
    <dialog
      className="lf-dialog guideBook"
      ref={ref}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label={tr("Manual de Modular Garden")}
    >
      <div className="guideTop">
        <h2>{tr("Manual")}</h2>
        <select
          className="select-of"
          aria-label={tr("Tema del manual")}
          value={index}
          onChange={(e) => choose(+e.target.value)}
        >
          {lessons.map((l, i) => (
            <option value={i} key={l.key}>
              {number(i)} · {l.title}
            </option>
          ))}
        </select>
        <Button onClick={onClose}>{tr("Cerrar")}</Button>
      </div>
      <div className="guideBody">
        <div className="guideMenu">
          {lessons.map((l, i) => (
            <button
              type="button"
              aria-current={index === i ? "page" : undefined}
              key={l.key}
              onClick={() => choose(i)}
            >
              <span>{number(i)}</span>
              {l.title}
            </button>
          ))}
        </div>
        <div className="guidePage" ref={body} tabIndex={0}>
          <Lesson index={index} />
        </div>
      </div>
      <div className="guideBottom">
        <Button
          disabled={index === 0}
          aria-label={tr("Tema anterior")}
          onClick={() => choose(index - 1)}
        >
          ←
        </Button>
        <b>
          {number(index)} / {lessons.length}
        </b>
        <Button
          disabled={index === lessons.length - 1}
          aria-label={tr("Tema siguiente")}
          onClick={() => choose(index + 1)}
        >
          →
        </Button>
        <Button variant="primary" onClick={() => visit(current.panel, index)}>
          {tr("Ir a")} {tr(current.panel)}
        </Button>
      </div>
    </dialog>
  );
}

// Tuck the current instruction into the instrument. Turning the page never
// changes a patch, starts audio or records a note for the player.
export function Exercise({
  index,
  read,
  close,
}: {
  index: number;
  read: () => void;
  close: () => void;
}) {
  const [step, choose] = useState(0);
  const lesson = book()[index];
  const done = step === lesson.steps.length - 1;
  return (
    <aside className="lf-notice exercise" aria-label={tr("Ejercicio del manual")}>
      <button
        className="exerciseTitle"
        onClick={read}
        title={tr("Abrir esta página del manual")}
      >
        {number(index)} / {lesson.title}
      </button>
      <p aria-live="polite" aria-atomic="true">
        <b>
          {step + 1}/{lesson.steps.length}
        </b>{" "}
        {line(lesson.steps[step])}
      </p>
      <div>
        <Button
          disabled={step === 0}
          aria-label={tr("Paso anterior")}
          onClick={() => choose(step - 1)}
        >
          ←
        </Button>
        <Button
          aria-label={done ? tr("Completar ejercicio") : tr("Paso siguiente")}
          onClick={done ? close : () => choose(step + 1)}
        >
          {done ? tr("Listo") : "→"}
        </Button>
        <Button aria-label={tr("Cerrar ejercicio")} onClick={close}>
          ×
        </Button>
      </div>
    </aside>
  );
}
