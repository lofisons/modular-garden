import { useState, useRef } from "react";
import { variation, cellAt } from "../score";
import { useLevels } from "../levels";
import { VoicePick, type PanelProps } from "../kit";
import { original } from "../instruments";
import { Button, Dial, Envelope, Piano, StereoMeter, tone } from "./kinu/parts";
import { Jack, Leads, leads } from "./kinu/PatchLead";
import { StepKey } from "./kinu/Steps";
import { Monitor } from "./Monitor";
import { inputs, sources, note, phrase, route } from "../music";

const hue = (i: number) => (i < 0 ? undefined : tone(leads[i].tone));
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
    <section className="ka-rack bay">
      <header className="ka-strip">
        <h2>Patch bay</h2>
        <span aria-live="polite">
          {chosen === null
            ? "Elige una fuente y un destino. Repite para soltar."
            : chosen < 4
              ? sources[chosen] + " → elige destino"
              : "Elige fuente → " + inputs[chosen - 4]}
        </span>
      </header>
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
        <Leads
          routes={routes}
          held={
            drag !== null && chosen !== null && chosen < 4
              ? { source: chosen, at: drag }
              : null
          }
        />
        {[...sources, ...inputs].map((name, i) => {
          const c = i < 4 ? i : routes.indexOf(i - 4),
            attached = i < 4 ? routes[i] !== -1 : c !== -1;
          return (
            <button
              key={name}
              data-jack={i}
              style={hue(c)}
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
              <Jack
                direction={i < 4 ? "out" : "in"}
                source={c}
                connected={attached}
              />
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function Sound({
  locked,
  p,
  player,
  tick: index,
  change,
  begin,
  end,
  openDrums,
}: PanelProps & { openDrums: () => void }) {
  const [output] = useLevels(player, "output");
  const running = index >= 0;
  const trackPosition = (id: number) => {
    if (!running || p.print) return -1;
    const t = p.garden?.tracks[id];
    if (!t) return Math.floor(index / 2) % 8;
    if (t.mode === "Manual" || t.mode === "Loop") return -1;
    return cellAt(t, Math.floor(index / t.division)) % 8;
  };
  const lead = trackPosition(0),
    drums = trackPosition(3);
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
      <Dial
        {...{ begin, end, label, value, set, format, step }}
        lo={min}
        hi={max}
        log={min === 100}
      />
    );
  }
  return (
    <article className="sound">
      <section className="ka-rack voicingBank">
        {[0, 1, 2, 4].map((id) => (
          <VoicePick key={id} p={p} change={change} id={id} />
        ))}
        <span>La forma de onda elige VCO.</span>
      </section>
      <div className="rack">
        <section className="ka-rack voice">
          <header className="ka-strip">
            <h2>Voces</h2>
          </header>
          {[0, 1].map((i) => (
            <div key={i} style={hue(i)} className="osc">
              <button
                className="wave"
                aria-label={
                  sources[i] + " " + labels[p.wave[i]] + " › cambiar onda"
                }
                onClick={() =>
                  change({
                    wave: setAt(p.wave, i, (p.wave[i] + 1) % 4),
                    timbres: (p.timbres ?? original).map((t, j) =>
                      i === j ? "VCO" : t,
                    ),
                  })
                }
              >
                <b>{sources[i]} </b>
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
          <Envelope
            {...{ begin, end }}
            value={p.env}
            set={(env) => change({ env })}
          />
        </section>
        <section className="ka-rack center">
          <header className="ka-strip">
            <h2>Flora</h2>
          </header>
          <div className="scope">
            <div className="display">
              <Monitor player={player} />
              <span className="lamp" data-lit={running}>
                {running ? "Sonando" : "Listo"}
              </span>
            </div>
            <StereoMeter source={output} />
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
        <section className="ka-rack seq">
          <header className="ka-strip">
            <h2>Secuencia</h2>
            <span>1/{16 / (p.garden?.tracks[0]?.division ?? 2)}</span>
          </header>
          <div className="ka-orbit orbit">
            <div className="ka-orbit-center">
              {dial(
                "Tempo",
                p.bpm,
                (v) => change({ bpm: v }),
                48,
                180,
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
                  type="button"
                  aria-current={i === lead ? "step" : undefined}
                  data-rest={pitch === null}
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
                  <b>{pitch === null ? "—" : note(pitch)}</b>
                  <small>{i + 1}</small>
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
              disabled={!!p.growth?.locks[0]}
              onClick={() =>
                change({
                  ...variation(p, 0, (p.seed + 1) % 2147483648),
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
        <section className="ka-rack beats">
          <header className="ka-strip">
            <h2>Ritmo</h2>
          </header>
          {p.kit ? (
            <>
              <p>
                Rain controla las ocho voces de batería. Las máscaras de ocho
                pasos se conservan por separado.
              </p>
              <Button onClick={openDrums}>Editar batería</Button>
            </>
          ) : (
            p.drums.map((mask, j) => (
              <div key={j} className="kps-steps lane" style={hue(j)}>
                <b>{["BD", "SD", "HH"][j]}</b>
                {Array.from({ length: 8 }, (_, i) => (
                  <StepKey
                    key={i}
                    label={["Bombo", "Caja", "Hi-hat"][j] + " " + (i + 1)}
                    step={{ on: !!(mask & (1 << i)) }}
                    playing={drums === i}
                    onClick={() =>
                      change({ drums: setAt(p.drums, j, mask ^ (1 << i)) })
                    }
                  />
                ))}
              </div>
            ))
          )}
        </section>
        <section className="ka-rack hand">
          <header className="ka-strip">
            <h2>Teclado</h2>
            <span>A W S E D F T G Y H U J K</span>
          </header>
          <div className="manual">
            {[2, 3].map((i) => (
              <div key={i} style={hue(i)}>
                {dial(sources[i], p.levels[i], (v) =>
                  change({ levels: setAt(p.levels, i, v) }),
                )}
              </div>
            ))}
            <Piano
              low={48}
              name={note}
              held={player
                .sounding()
                .filter((e) => e.id === 0)
                .map((e) => e.n)}
              computerKeyboard={!locked}
              onNoteOn={(n, v) => player.start().play(n, v)}
              onNoteOff={(n) => player.engine?.release(n)}
            />
          </div>
        </section>
      </div>
    </article>
  );
}
