import { TracePad } from "./TracePad";
import { useMemo, useState } from "react";
import { Button, Dial, tone } from "./kinu/parts";
import type { PanelProps } from "../kit";
import { growth, type Growth, type Link, type Patch } from "../music";
import { names, empty } from "../roots";
import { plan, signal, variation, modulation } from "../score";

const fields = [
  ["density", "Densidad", "Frecuencia de las notas."],
  ["mutation", "Cambio", "Probabilidad de variar una nota del motivo."],
  ["memory", "Memoria", "Vuelve al motivo inicial al final de una frase."],
  ["drift", "Deriva", "Abre y cierra el filtro lentamente."],
  [
    "tension",
    "Tensión",
    "Lleva las últimas notas de un grupo a un registro más alto.",
  ],
  ["human", "Pulso", "Desplaza el tiempo y la intensidad de las notas."],
  ["pace", "Ciclo", "Compases entre avances de la armonía generada."],
] as const;
const sources: Link["source"][] = ["Orbit", "Kick", "Wind", "Clock", "Pitch"];
const targets: Link["target"][] = [
  "Corte",
  "Eco",
  "Probabilidad",
  "Velocidad",
  "Afinación",
];
const help = {
  Orbit: "Onda lenta y regular",
  Kick: "Golpe de bombo",
  Wind: "Azar suave",
  Clock: "Pulso del reloj",
  Pitch: "Fundamental del acorde",
};
const tones = ["peach", "ice", "lilac", "mint", "amber"];
const makeLink = (): Link => ({
  source: "Orbit",
  target: "Corte",
  amount: 40,
  period: 32,
});

function Forecast({ p, tick }: { p: Patch; tick: number }) {
  const start = Math.max(0, Math.floor(tick / 64) * 64);
  const events = useMemo(
    () => Array.from({ length: 64 }, (_, i) => plan(p, start + i)),
    [p, start],
  );
  return (
    <div className="forecast">
      <svg
        viewBox="0 0 768 186"
        role="img"
        aria-label="Notas programadas para cuatro compases"
      >
        {Array.from({ length: 65 }, (_, i) => (
          <path
            key={i}
            d={"M" + i * 12 + " 0v186"}
            stroke="currentColor"
            opacity={i % 16 === 0 ? 0.8 : i % 4 === 0 ? 0.35 : 0.1}
          />
        ))}
        {names.map((name, j) => (
          <g key={j}>
            <path
              d={"M0 " + j * 37 + "h768"}
              stroke="currentColor"
              opacity={0.2}
            />
            {events.map((events, i) =>
              events.map((e, k) =>
                e.id === j ? (
                  <rect
                    key={i + "." + k}
                    x={12 * (i + e.at)}
                    y={j * 37 + 26 - (j === 3 ? e.n * 3 : e.n % 24)}
                    width={Math.max(2, 12 * e.len - 1)}
                    height={5}
                    fill={"var(--" + tones[j] + ")"}
                    opacity={0.55 + e.v * 0.45}
                  />
                ) : null,
              ),
            )}
            <rect
              x="2"
              y={j * 37 + 1}
              width="41"
              height="13"
              fill="var(--face)"
            />
            <text x="4" y={j * 37 + 11} fontSize="11" fill="currentColor">
              {name}
            </text>
          </g>
        ))}
        {tick >= 0 && (
          <path
            d={"M" + (tick % 64) * 12 + " 0v186"}
            stroke="var(--ink)"
            strokeWidth="2"
          />
        )}
      </svg>
    </div>
  );
}
export function Cultivate(props: PanelProps) {
  const { p, tick, change, begin, end } = props;
  const state = p.growth ?? growth();
  const links = p.links ?? [];
  const [current, select] = useState<keyof Omit<Growth, "locks">>("density");
  const set = (patch: Partial<Growth>) =>
    change({ growth: { ...state, ...patch } });
  const update = (i: number, patch: Partial<Link>) =>
    change({
      links: links.map((link, j) => (i === j ? { ...link, ...patch } : link)),
    });
  const at = Math.max(0, tick);
  const events = plan(p, at);
  const mod = modulation(p, at, events);
  const g = p.garden ?? empty();
  return (
    <article className="cultivate">
      <section className="ka-rack">
        <header className="ka-strip">
          <h2>Semilla</h2>
          <span>4 compases</span>
        </header>
        <div className="line">
          <label>
            Número
            <input
              className="ka-input"
              type="number"
              value={p.seed}
              min="0"
              max="2147483647"
              onChange={(e) =>
                change({
                  seed: Math.min(
                    2147483647,
                    Math.max(0, Math.round(+e.target.value)),
                  ),
                })
              }
            />
          </label>
          <Button
            aria-pressed={p.evolve}
            onClick={() => change({ evolve: !p.evolve })}
          >
            {p.evolve ? "● Evolución" : "○ Bucle"}
          </Button>
          <Button
            disabled={state.locks[0]}
            onClick={() =>
              change(variation(p, p.seed % 4, (p.seed + 1) % 2147483648))
            }
          >
            Variar motivo
          </Button>
          <span className="aside">
            Fija una pista para conservar su patrón al crecer.
          </span>
        </div>
        <div className="cultGrid">
          <Forecast p={p} tick={tick} />
          <div className="locks">
            {names.map((name, i) => (
              <div key={name} style={tone(tones[i])}>
                <b>{name}</b>
                <span>{g.tracks[i].mode}</span>
                <Button
                  size="sm"
                  aria-pressed={state.locks[i]}
                  aria-label={
                    (state.locks[i] ? "Fijo · Liberar " : "Libre · Fijar ") +
                    name
                  }
                  onClick={() =>
                    set({
                      locks: state.locks.map((lock, j) =>
                        j === i ? !lock : lock,
                      ),
                    })
                  }
                >
                  {state.locks[i] ? "Fijo" : "Libre"}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="ka-rack">
        <header className="ka-strip">
          <h2>Crecimiento</h2>
          <span>Pistas en Grow</span>
        </header>
        <div className="dials">
          {fields.map(([key, label]) => (
            <div
              key={key}
              onFocus={() => select(key)}
              onPointerEnter={() => select(key)}
            >
              <Dial
                begin={begin}
                end={end}
                label={label}
                value={state[key]}
                home={growth()[key]}
                lo={key === "pace" ? 1 : 0}
                hi={key === "pace" ? 16 : 100}
                unit={key === "pace" ? " comp." : "%"}
                set={(n) => set({ [key]: n })}
              />
            </div>
          ))}
        </div>
        <p>
          {fields.find((f) => f[0] === current)?.[2]} Los clips que grabaste
          conservan sus notas.
        </p>
      </section>
      <section className="ka-rack">
        <header className="ka-strip">
          <h2>Modulación</h2>
          <span>
            {Math.round(mod.cutoff)} Hz · {Math.round(mod.echo)}% eco ·{" "}
            {mod.tune.toFixed(1)} ct
          </span>
        </header>
        {links.map((link, i) => (
          <div className="cvRow" key={i} style={tone(tones[i % 5])}>
            <label>
              Fuente
              <select
                className="ka-select"
                value={link.source}
                onChange={(e) =>
                  update(i, { source: e.target.value as Link["source"] })
                }
              >
                {sources.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <svg viewBox="0 0 192 42" role="img" aria-label={help[link.source]}>
              <path d="M0 21H192" stroke="currentColor" opacity=".3" />
              <polyline
                fill="none"
                stroke="var(--tone)"
                strokeWidth="1.6"
                points={Array.from({ length: 65 }, (_, j) => {
                  const t = Math.max(0, at - 32) + j;
                  const kick =
                    link.source === "Kick" &&
                    plan(p, t).some((e) => e.id === 3 && e.n === 0);
                  return (
                    j * 3 +
                    "," +
                    (21 - (17 * signal(p, t, link, kick) * link.amount) / 100)
                  );
                }).join(" ")}
              />
              <path
                d={"M" + Math.min(32, at) * 3 + " 0v42"}
                stroke="var(--ink)"
                strokeWidth="1.5"
              />
            </svg>
            <label>
              Periodo
              <select
                className="ka-select"
                value={link.period}
                disabled={link.source === "Pitch" || link.source === "Kick"}
                onChange={(e) => update(i, { period: +e.target.value })}
              >
                {[1, 2, 4, 8, 16, 32, 64, 128].map((n) => (
                  <option key={n} value={n}>
                    {n < 16 ? "1/" + 16 / n : n / 16 + " comp."}
                  </option>
                ))}
              </select>
            </label>
            <Dial
              begin={begin}
              end={end}
              size={48}
              lo={-100}
              label="Cantidad"
              value={link.amount}
              set={(amount) => update(i, { amount })}
            />
            <label>
              Destino
              <select
                className="ka-select"
                value={link.target}
                onChange={(e) =>
                  update(i, { target: e.target.value as Link["target"] })
                }
              >
                {targets.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <Button
              size="sm"
              aria-label={"Quitar conexión " + (i + 1)}
              onClick={() => change({ links: links.filter((_, j) => j !== i) })}
            >
              ×
            </Button>
          </div>
        ))}
        <div className="line">
          <Button
            disabled={links.length >= 8}
            onClick={() => change({ links: [...links, makeLink()] })}
          >
            ＋ Conectar
          </Button>
          <Button
            disabled={links.length >= 8}
            onClick={() =>
              change({
                links: [
                  ...links,
                  { ...makeLink(), source: "Kick", amount: -55 },
                ],
              })
            }
          >
            Bombo → corte
          </Button>
          <span className="aside">
            Prueba Orbit → Eco. Conecta una voz al filtro en Sonido para oír el
            corte.
          </span>
        </div>
      </section>
      <TracePad {...props} />
    </article>
  );
}
