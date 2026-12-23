import { tr } from "../language";
import { TracePad } from "./TracePad";
import { useMemo, useState } from "react";
import { Button } from "../components/lofisounds/react/ui/keys";
import { Dial } from "./Dial";
import { type PanelProps } from "../kit";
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
const tones = ["orange", "sky", "green", "pink", "peach"];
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
        aria-label={tr("Notas programadas para cuatro compases")}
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
                    stroke="currentColor"
                    strokeWidth={0.65}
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
              fill="var(--ground)"
            />
            <text x="4" y={j * 37 + 11} fontSize="11" fill="currentColor">
              {tr(name)}
            </text>
          </g>
        ))}
        {tick >= 0 && (
          <path
            d={"M" + (tick % 64) * 12 + " 0v186"}
            stroke="var(--orange)"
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
      <section>
        <div className="caption">
          <b>{tr("01 / SEMILLA")}</b>
          <span>{tr("GROW · 4 COMPASES")}</span>
        </div>
        <div className="line">
          <label>
            {tr("Número")}
            <input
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
            {p.evolve ? tr("● Evolución") : tr("○ Bucle")}
          </Button>
          <Button
            disabled={state.locks[0]}
            onClick={() =>
              change(variation(p, p.seed % 4, (p.seed + 1) % 2147483648))
            }
          >
            {tr("Variar motivo")}
          </Button>
          <span className="aside">
            {tr("Fija una pista para conservar su patrón al crecer.")}
          </span>
        </div>
        <div className="cultGrid">
          <Forecast p={p} tick={tick} />
          <div className="locks">
            {names.map((name, i) => (
              <div key={name}>
                <b>{tr(name)}</b>
                <span>{g.tracks[i].mode}</span>
                <Button
                  size="sm"
                  aria-pressed={state.locks[i]}
                  aria-label={
                    (state.locks[i] ? tr("Fijo · Liberar ") : tr("Libre · Fijar ")) +
                    tr(name)
                  }
                  onClick={() =>
                    set({
                      locks: state.locks.map((lock, j) =>
                        j === i ? !lock : lock,
                      ),
                    })
                  }
                >
                  {state.locks[i] ? tr("Fijo") : tr("Libre")}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section>
        <div className="caption">
          <b>{tr("02 / CRECIMIENTO")}</b>
          <span>{tr("POR PISTA · GROW")}</span>
        </div>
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
                unit={key === "pace" ? tr(" comp.") : "%"}
                set={(n) => set({ [key]: n })}
              />
            </div>
          ))}
        </div>
        <p>
          {tr(fields.find((f) => f[0] === current)?.[2] ?? "")} {tr("Los clips que grabaste conservan sus notas.")}
        </p>
      </section>
      <section>
        <div className="caption">
          <b>{tr("03 / MODULACIÓN")}</b>
          <span>
            {Math.round(mod.cutoff)} Hz · {Math.round(mod.echo)}{tr("% ECO ·")}{" "}
            {mod.tune.toFixed(1)} ct
          </span>
        </div>
        {links.map((link, i) => (
          <div className="cvRow" key={i}>
            <label>
              {tr("Fuente")}
              <select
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
            <svg viewBox="0 0 192 42" role="img" aria-label={tr(help[link.source])}>
              <path d="M0 21H192" stroke="currentColor" opacity=".3" />
              <polyline
                fill="none"
                stroke="currentColor"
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
                stroke="var(--orange)"
                strokeWidth="2"
              />
            </svg>
            <label>
              {tr("Periodo")}
              <select
                value={link.period}
                disabled={link.source === "Pitch" || link.source === "Kick"}
                onChange={(e) => update(i, { period: +e.target.value })}
              >
                {[1, 2, 4, 8, 16, 32, 64, 128].map((n) => (
                  <option key={n} value={n}>
                    {n < 16 ? "1/" + 16 / n : n / 16 + tr(" comp.", n === 16 ? "bar" : "bars")}
                  </option>
                ))}
              </select>
            </label>
            <Dial
              begin={begin}
              end={end}
              size={39}
              lo={-100}
              label="Cantidad"
              value={link.amount}
              set={(amount) => update(i, { amount })}
            />
            <label>
              {tr("Destino")}
              <select
                value={link.target}
                onChange={(e) =>
                  update(i, { target: e.target.value as Link["target"] })
                }
              >
                {targets.map((n) => (
                  <option key={n} value={n}>
                    {tr(n)}
                  </option>
                ))}
              </select>
            </label>
            <Button
              size="sm"
              aria-label={tr("Quitar conexión ") + (i + 1)}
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
            {tr("＋ Conectar")}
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
            {tr("Bombo → corte")}
          </Button>
          <span className="aside">
            {tr("Prueba Orbit → Eco. Conecta una voz al filtro en Sonido para oír el corte.")}
          </span>
        </div>
      </section>
      <TracePad {...props} />
    </article>
  );
}
