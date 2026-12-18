import { useLayoutEffect, useRef, useState } from "react";
import lessons from "./lessons.json";
import { Diagram } from "./Diagram";
import { Button } from "./components/lofisounds/react/ui/keys";
import "./manual.css";
const number = (n: number) => String(n + 1).padStart(2, "0");
function line(text: string) {
  return text
    .split("**")
    .map((word, i) => (i % 2 ? <strong key={i}>{word}</strong> : word));
}
export function Lesson({ index }: { index: number }) {
  const l = lessons[index];
  return (
    <div className="lesson">
      <div className="chapter">
        {number(index)} / {l.panel}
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
        <h3>Pruébalo</h3>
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
  visit,
  panel,
}: {
  onClose: () => void;
  visit: (p: string) => void;
  panel: string;
}) {
  const [index, choose] = useState(() => {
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
      className="guideBook"
      ref={ref}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label="Manual de Modular Garden"
    >
      <div className="guideTop">
        <b>Manual</b>
        <select
          aria-label="Tema del manual"
          value={index}
          onChange={(e) => choose(+e.target.value)}
        >
          {lessons.map((l, i) => (
            <option value={i} key={l.key}>
              {number(i)} · {l.title}
            </option>
          ))}
        </select>
        <Button onClick={onClose}>Cerrar</Button>
      </div>
      <div className="guideBody">
        <div className="guideMenu">
          {lessons.map((l, i) => (
            <button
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
          aria-label="Tema anterior"
          onClick={() => choose(index - 1)}
        >
          ←
        </Button>
        <b>
          {number(index)} / {lessons.length}
        </b>
        <Button
          disabled={index === lessons.length - 1}
          aria-label="Tema siguiente"
          onClick={() => choose(index + 1)}
        >
          →
        </Button>
        <Button variant="primary" onClick={() => visit(current.panel)}>
          Ir a {current.panel}
        </Button>
      </div>
    </dialog>
  );
}
