import { Bloom } from "./Bloom";
import { useState, useEffect, useRef, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "./components/lofisounds/react/ui/keys";
import { Knob } from "./components/lofisounds/react/Knob";
import { Keys } from "./components/lofisounds/react/Keys";
import { Envelope } from "./components/lofisounds/react/Envelope";
import { Monitor } from "./Monitor";
import { Player } from "./player";
import {
  defaults,
  presets,
  inputs,
  sources,
  notes,
  scales,
  note,
  phrase,
  route,
  bounce,
  wav,
  type Patch,
} from "./engine";
import "@fontsource/dela-gothic-one/latin.css";
import "@fontsource-variable/geist-mono";
import "@fontsource-variable/geist";
import "./styles/theme-plain.css";
import "./styles/scale.css";
import "./styles/colors.css";
import "./components/lofisounds/lofisounds.css";
import "./components/lofisounds/ui.css";
import "./style.css";

const hues = ["orange", "sky", "pink", "green"];
const tone = (i: number) =>
  ({ "--tone": "var(--" + hues[i] + ")" }) as CSSProperties;
const setAt = (values: number[], i: number, v: number) =>
  values.map((x, j) => (i === j ? v : x));
const labels = ["Seno", "Triángulo", "Sierra", "Cuadrada"];
const shapes = [
  "M0 13 Q9 -7 18 13 T36 13 T54 13 T72 13",
  "M0 13 L9 3 27 23 45 3 63 23 72 13",
  "M0 23 L24 3 24 23 48 3 48 23 72 3",
  "M0 23 V3 H18 V23 H36 V3 H54 V23 H72",
];
const fmt = (v: number) => Math.round(v) + "%";
function Patchbay({
  routes,
  change,
}: {
  routes: number[];
  change: (r: number[]) => void;
}) {
  const [chosen, choose] = useState<number | null>(null);
  const down = useRef<{ index: number; x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const zone = useRef<HTMLDivElement>(null);
  const [drag, move] = useState<number | null>(null);
  function plug(index: number) {
    if (chosen === null) {
      choose(index);
      return;
    }
    if (index === chosen) {
      choose(null);
      return;
    }
    if (chosen < 4 !== index < 4) {
      change(
        route(routes, Math.min(chosen, index), Math.max(chosen, index) - 4),
      );
      choose(null);
    } else choose(index);
  }
  return (
    <section className="bay">
      <div className="caption">
        <b>04 / PATCH BAY</b>
        <span aria-live="polite">
          {chosen === null
            ? "Elige una fuente y un destino. Repite para soltar."
            : chosen < 4
              ? sources[chosen] + " → elige destino"
              : "Elige fuente → " + inputs[chosen - 4]}
        </span>
      </div>
      <div
        className="jacks"
        ref={zone}
        onPointerMove={(e) => {
          const start = down.current;
          if (
            !start ||
            Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5
          )
            return;
          dragged.current = true;
          choose(start.index);
          const rect = zone.current!.getBoundingClientRect();
          move(
            Math.max(
              1,
              Math.min(99, (100 * (e.clientX - rect.left)) / rect.width),
            ),
          );
        }}
        onPointerUp={(e) => {
          if (dragged.current && down.current) {
            const target = document
              .elementFromPoint(e.clientX, e.clientY)
              ?.closest<HTMLElement>("[data-jack]");
            if (target && Number(target.dataset.jack) >= 4)
              change(
                route(
                  routes,
                  down.current.index,
                  Number(target.dataset.jack) - 4,
                ),
              );
            move(null);
            choose(null);
          }
          down.current = null;
        }}
        onPointerCancel={() => {
          down.current = null;
          move(null);
          choose(null);
        }}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {routes.map((d, i) => {
            const moving = drag !== null && chosen === i;
            if (d < 0 && !moving) return null;
            const x = (i + 0.5) * 12.5,
              y = moving ? drag! : (4 + d + 0.5) * 12.5;
            const sag = 71 + (y - x) * 0.54;
            return (
              <g key={i} style={tone(i)}>
                {["var(--ground)", "var(--ink)", "var(--tone)"].map(
                  (stroke, k) => (
                    <path
                      key={k}
                      vectorEffect="non-scaling-stroke"
                      stroke={stroke}
                      strokeWidth={[11, 8, 5][k]}
                      fill="none"
                      d={`M${x} 1 C ${x} ${sag}, ${y} ${sag}, ${y} ${moving ? 24 : 1}`}
                    />
                  ),
                )}
              </g>
            );
          })}
        </svg>
        {[...sources, ...inputs].map((name, i) => {
          const c = i < 4 ? i : routes.indexOf(i - 4),
            attached = i < 4 ? routes[i] !== -1 : c !== -1;
          return (
            <button
              key={name}
              data-jack={i}
              style={tone(c)}
              aria-pressed={chosen === i}
              aria-label={
                name +
                (attached
                  ? " conectado a " + (i < 4 ? inputs[routes[i]] : sources[c])
                  : " libre")
              }
              onPointerDown={(e) => {
                dragged.current = false;
                if (i < 4) {
                  down.current = { index: i, x: e.clientX, y: e.clientY };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
              }}
              onClick={(e) => {
                if (e.detail === 0 || !dragged.current) plug(i);
              }}
            >
              {name}
              <i className={attached ? "plug" : ""} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
function load(): Patch {
  try {
    const saved =
      localStorage.getItem("mg-patch-2") ?? localStorage.getItem("mg-patch-1");
    if (saved) return JSON.parse(saved);
  } catch {}
  return defaults;
}
function App() {
  const [bars, setBars] = useState(8);
  const [studio, view] = useState(false);
  const [p, set] = useState(load),
    [running, run] = useState(false),
    [index, tick] = useState(-1),
    [dark, theme] = useState(false),
    [busy, wait] = useState(false),
    [status, say] = useState("");
  const [player] = useState(() => new Player(p));
  const length = p.garden?.chords.length ?? 0;
  useEffect(() => {
    if (length > bars) setBars(length <= 12 ? 12 : 16);
  }, [length]);
  const [history, remember] = useState<Patch[]>([]);
  const playing = index >= 0 ? phrase(p, Math.floor(index / 2)) : null;
  const preset = presets.find(
    (x) => JSON.stringify(x.patch) === JSON.stringify(p),
  );
  const gesture = useRef(false);
  function begin() {
    remember((h) => [...h.slice(-99), p]);
    gesture.current = true;
  }
  function end() {
    gesture.current = false;
  }
  function dial(
    label: string,
    value: number,
    set: (n: number) => void,
    min = 0,
    max = 100,
    format = fmt,
    step = 1,
  ) {
    return (
      <Knob
        onGestureStart={begin}
        onValueCommitted={end}
        label={label}
        value={value}
        size={51}
        min={min}
        max={max}
        step={step}
        scale={min === 100 ? "log" : "linear"}
        format={format}
        showValue
        onValueChange={set}
      />
    );
  }
  function change(edit: Partial<Patch>) {
    if (!gesture.current) remember((h) => [...h.slice(-99), p]);
    const next = { ...p, ...edit };
    player.patch = next;
    set(next);
    say("");
  }
  useEffect(() => {
    player.set(p);
    try {
      localStorage.setItem("mg-patch-2", JSON.stringify(p));
    } catch {
      say("Almacenamiento local no disponible");
    }
  }, [p, player]);
  useEffect(() => {
    document.documentElement.className = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => () => player.stop(), [player]);
  function toggle() {
    if (running) {
      player.stop();
      tick(-1);
    } else player.run(tick);
    run(!running);
  }
  async function save() {
    wait(true);
    try {
      const blob = wav(await bounce(p, bars)),
        url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = "Modular-Garden-" + p.bpm + "bpm.wav";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      say("WAV · " + bars + " compases + cola de efectos");
    } catch {
      say("No se pudo crear el WAV");
    } finally {
      wait(false);
    }
  }
  return (
    <main>
      <header>
        <div className="title">
          <svg viewBox="-35 -35 70 70" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <ellipse
                key={i}
                rx="10"
                ry="16"
                cy="-16"
                transform={`rotate(${i * 45})`}
                stroke="currentColor"
                strokeWidth="2.3"
                fill="none"
              />
            ))}
            <circle
              r="6"
              fill="var(--orange)"
              stroke="currentColor"
              strokeWidth={2}
            />
          </svg>
          <h1>Modular Garden</h1>
        </div>
        <div className="brand">
          モジュラーガーデン <b>lofisons</b>
        </div>
        <div className="actions">
          <Button onClick={() => theme(!dark)}>
            {dark ? "Papel" : "Ultramar"}
          </Button>
          <select
            aria-label="Compases para exportar"
            value={bars}
            onChange={(e) => setBars(+e.target.value)}
          >
            {[1, 2, 4, 8, 12, 16, 24, 32].map((n) => (
              <option key={n} value={n}>
                {n} comp.
              </option>
            ))}
          </select>
          <Button onClick={save} disabled={busy}>
            {busy ? "Render…" : "↓ WAV"}
          </Button>
        </div>
      </header>
      <div className="bar">
        <Button variant="primary" size="lg" onClick={toggle}>
          {running ? "■ Detener" : "▶ Tocar"}
        </Button>
        <label>
          PATCH
          <select
            value={preset?.name ?? ""}
            onChange={(e) =>
              change({
                ...presets.find((x) => x.name === e.target.value)!.patch,
                garden: undefined,
              })
            }
          >
            {!preset && (
              <option disabled value="">
                Personalizado
              </option>
            )}
            {presets.map((x) => (
              <option key={x.name}>{x.name}</option>
            ))}
          </select>
        </label>
        <label>
          RAÍZ
          <select
            value={p.root}
            onChange={(e) => change({ root: +e.target.value })}
          >
            {notes.map((n, i) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          ESCALA
          <select
            value={p.scale}
            onChange={(e) =>
              change({ scale: e.target.value as Patch["scale"] })
            }
          >
            {Object.keys(scales).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <Button
          disabled={!history.length}
          onClick={() => {
            set(history.at(-1)!);
            remember(history.slice(0, -1));
          }}
        >
          ↶ Deshacer
        </Button>
        <Button
          onClick={() => {
            player.engine?.releaseAll();
            view(!studio);
          }}
        >
          {studio ? "← Bloom" : "Panel de sonido"}
        </Button>
        <div className="count">
          {String(Math.floor(Math.max(0, index) / 16) + 1).padStart(3, "0")} · 0
          {(playing?.step ?? 0) + 1}
        </div>
      </div>
      {!studio ? (
        <Bloom
          p={p}
          player={player}
          dark={dark}
          tick={index}
          change={change}
          toggle={toggle}
          begin={begin}
          end={end}
        />
      ) : (
        <article>
          <div className="rack">
            <section className="voice">
              <div className="caption">
                <b>01 / VOCES</b>
                <span>DUAL VCO</span>
              </div>
              {[0, 1].map((i) => (
                <div key={i} style={tone(i)} className="osc">
                  <button
                    className="wave"
                    aria-label={
                      sources[i] + " cambiar onda " + labels[p.wave[i]]
                    }
                    onClick={() =>
                      change({ wave: setAt(p.wave, i, (p.wave[i] + 1) % 4) })
                    }
                  >
                    <b>{sources[i]}</b>
                    <svg viewBox="0 0 72 26">
                      <path
                        d={shapes[p.wave[i]]}
                        stroke="currentColor"
                        strokeWidth="2"
                        fill="none"
                      />
                    </svg>
                    <small>{labels[p.wave[i]]} ›</small>
                  </button>
                  {dial("Nivel " + (i ? "B" : "A"), p.levels[i], (v) =>
                    change({ levels: setAt(p.levels, i, v) }),
                  )}
                  {i === 0
                    ? dial(
                        "Corte",
                        p.cutoff,
                        (v) => change({ cutoff: v }),
                        100,
                        10000,
                        (v) =>
                          v > 999 ? (v / 1000).toFixed(1) + " kHz" : v + " Hz",
                        10,
                      )
                    : dial(
                        "Afinación",
                        p.tune,
                        (v) => change({ tune: v }),
                        -35,
                        35,
                        (v) => v + " ct",
                      )}
                </div>
              ))}
              <div className="env">
                <Envelope
                  onGestureStart={begin}
                  onValueCommitted={end}
                  label="ADSR"
                  value={p.env}
                  onValueChange={(env) => change({ env })}
                  format={(s, v) =>
                    s === "sustain"
                      ? fmt(v * 100)
                      : Math.round(
                          1000 *
                            (s === "attack"
                              ? 0.006 + 0.95 * v * v
                              : s === "decay"
                                ? 0.01 + 0.55 * v * v
                                : 0.05 + 2.3 * v * v),
                        ) + " ms"
                  }
                />
              </div>
            </section>
            <section className="center">
              <div className="caption">
                <b>02 / FLORA</b>
                <span>VECTOR · X/Y</span>
              </div>
              <div className="display">
                <Monitor player={player} dark={dark} />
                <span>{running ? "● PLAY" : "○ READY"}</span>
                <span>MG–01</span>
              </div>
              <div className="mix">
                {dial(
                  "Res",
                  p.q,
                  (v) => change({ q: v }),
                  0.1,
                  12,
                  (v) => v.toFixed(1),
                  0.1,
                )}
                {dial("Eco", p.echo, (v) => change({ echo: v }))}
                {dial("Sala", p.room, (v) => change({ room: v }))}
                {dial("Máster", p.volume, (v) => change({ volume: v }))}
              </div>
            </section>
            <section className="seq">
              <div className="caption">
                <b>03 / SECUENCIA</b>
                <span>1/8</span>
              </div>
              <div className="orbit">
                <div className="circle" />
                <div className="tempo">
                  {dial(
                    "Tempo",
                    p.bpm,
                    (v) => change({ bpm: v }),
                    48,
                    146,
                    (v) => v + " BPM",
                  )}
                </div>
                {p.steps.map((degree, i) => {
                  const pitch = phrase(
                    p,
                    Math.floor(Math.max(0, index) / 16) * 8 + i,
                  ).lead;
                  const shift = (delta: number) =>
                    change({
                      steps: setAt(
                        p.steps,
                        i,
                        ((degree + 1 + delta + 11) % 11) - 1,
                      ),
                    });
                  return (
                    <button
                      key={i}
                      className={i === playing?.step ? "active" : ""}
                      style={{
                        left: 50 + 38 * Math.sin((i * Math.PI) / 4) + "%",
                        top: 50 - 38 * Math.cos((i * Math.PI) / 4) + "%",
                      }}
                      title="Clic para subir, Mayús para bajar"
                      onClick={(e) => shift(e.shiftKey ? -1 : 1)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        shift(-1);
                      }}
                    >
                      <small>0{i + 1}</small>
                      {pitch === null ? "—" : note(pitch)}
                    </button>
                  );
                })}
              </div>
              <div className="seqButtons">
                <Button
                  aria-pressed={p.evolve}
                  onClick={() => change({ evolve: !p.evolve })}
                >
                  {p.evolve ? "● Evolución" : "○ Bucle"}
                </Button>
                <Button
                  onClick={() =>
                    change({
                      steps: p.steps.map(
                        () => Math.floor(Math.random() * 11) - 1,
                      ),
                      seed: p.seed + 1,
                    })
                  }
                >
                  ↻ Variar
                </Button>
              </div>
            </section>
          </div>
          <Patchbay routes={p.routes} change={(routes) => change({ routes })} />
          <div className="lower">
            <section className="beats">
              <div className="caption">
                <b>05 / RITMO</b>
                <span>8 STEPS</span>
              </div>
              {p.drums.map((mask, j) => (
                <div key={j} className="lane" style={tone(j)}>
                  <b>{["BD", "SD", "HH"][j]}</b>
                  {Array.from({ length: 8 }, (_, i) => (
                    <button
                      key={i}
                      aria-label={
                        ["Bombo", "Caja", "Hi-hat"][j] + " " + (i + 1)
                      }
                      aria-pressed={!!(mask & (1 << i))}
                      className={playing?.step === i ? "current" : ""}
                      onClick={() =>
                        change({ drums: setAt(p.drums, j, mask ^ (1 << i)) })
                      }
                    />
                  ))}
                </div>
              ))}
            </section>
            <section className="piano">
              <div className="caption">
                <b>06 / TECLADO</b>
                <span>A W S E D F T G Y H U J K</span>
              </div>
              <div className="manual">
                <div className="levels">
                  {[2, 3].map((i) => (
                    <div key={i} style={tone(i)}>
                      {dial(sources[i], p.levels[i], (v) =>
                        change({ levels: setAt(p.levels, i, v) }),
                      )}
                    </div>
                  ))}
                </div>
                <Keys
                  low={48}
                  octaves={2}
                  held={playing?.lead ? [playing.lead] : []}
                  computerKeyboard
                  onNoteOn={(n, v) => player.start().play(n, v)}
                  onNoteOff={(n) => player.engine?.release(n)}
                />
              </div>
            </section>
          </div>
        </article>
      )}
      <footer>
        <span>
          {status ||
            (studio
              ? "Clic en una nota para subirla, Mayús + clic para bajarla."
              : "Prueba Capturar → 6 · 4 · 1 · 5 → Terminar → Tocar. Elige una pista en el mezclador para tocar encima.")}
        </span>
        <b>ROOTS / 0.2</b>
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
