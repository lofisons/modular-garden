import { StereoMeter } from "./components/lofisounds/react/StereoMeter";
import { useLevels } from "./levels";
import { VoicePick } from "./kit";
import { original } from "./instruments";
import { useState, useRef, type CSSProperties } from "react";
import { variation, cellAt } from "./score";
import type { PanelProps } from "./kit";
import { Button } from "./components/lofisounds/react/ui/keys";
import { Knob } from "./components/lofisounds/react/Knob";
import { Keys } from "./components/lofisounds/react/Keys";
import { Envelope } from "./components/lofisounds/react/Envelope";
import { Monitor } from "./Monitor";
import { Jack, Lead } from "./PatchLead";
import { inputs, sources, note, phrase, route } from "./music";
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
        <div className="kinuLead" style={tone(0)}>
          <Lead
            from={6.25}
            to={
              drag !== null && chosen === 0
                ? drag
                : routes[0] < 0
                  ? null
                  : (4 + routes[0] + 0.5) * 12.5
            }
            held={drag !== null && chosen === 0}
          />
        </div>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {routes.map((d, i) => {
            if (i === 0) return null;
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
              {c === 0 ? (
                <Jack direction={i < 4 ? "out" : "in"} connected={attached} />
              ) : (
                <i className={attached ? "plug" : ""} />
              )}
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
  dark,
  openDrums,
}: PanelProps & { dark: boolean; openDrums: () => void }) {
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
  return (
    <article>
      <section className="voicingBank">
        {[0, 1, 2, 4].map((id) => (
          <VoicePick key={id} p={p} change={change} id={id} />
        ))}
        <span>La forma de onda elige VCO.</span>
      </section>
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
          <StereoMeter source={output} label="L/R" length="fill" />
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
            <span>1/{16 / (p.garden?.tracks[0]?.division ?? 2)}</span>
          </div>
          <div className="orbit">
            <div className="circle" />
            <div className="tempo">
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
                  className={i === lead ? "active" : ""}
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
        <section className="beats">
          <div className="caption">
            <b>05 / RITMO</b>
            <span>8 STEPS</span>
          </div>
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
              <div key={j} className="lane" style={tone(j)}>
                <b>{["BD", "SD", "HH"][j]}</b>
                {Array.from({ length: 8 }, (_, i) => (
                  <button
                    key={i}
                    aria-label={["Bombo", "Caja", "Hi-hat"][j] + " " + (i + 1)}
                    aria-pressed={!!(mask & (1 << i))}
                    className={drums === i ? "current" : ""}
                    onClick={() =>
                      change({ drums: setAt(p.drums, j, mask ^ (1 << i)) })
                    }
                  />
                ))}
              </div>
            ))
          )}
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
