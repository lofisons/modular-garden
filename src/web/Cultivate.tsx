import { tr } from "../language";
import { useTrace } from "./TracePad";
import { useMemo, useState } from "react";
import { Key, NumberBox } from "../components/silk/react";
import { channel, Dial, list, Page, tone, Turn } from "./parts";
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
const periods = list(1, 2, 4, 8, 16, 32, 64, 128);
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
                    fill={channel(j)}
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
              fill="var(--well)"
            />
            <text x="4" y={j * 37 + 11} fontSize="11" fill="currentColor">
              {tr(name)}
            </text>
          </g>
        ))}
        {tick >= 0 && (
          <path
            d={"M" + (tick % 64) * 12 + " 0v186"}
            stroke="var(--live)"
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
  const trace = useTrace(props);
  const period = (n: number) =>
    n < 16 ? "1/" + 16 / n : n / 16 + tr(" comp.", n === 16 ? "bar" : "bars");
  return (
    <Page
      name="cultivate"
      parts={[
        {
          id: "seed",
          short: tr("Semilla"),
          title: tr("SEMILLA") + " · " + tr("GROW · 4 COMPASES"),
          aside: (
            <div className="keys-row">
              <Key
                size="compact"
                icon="spark"
                pressed={p.evolve}
                onClick={() => change({ evolve: !p.evolve })}
              >
                {p.evolve ? tr("Evolución") : tr("Bucle")}
              </Key>
              <Key
                size="compact"
                icon="dice"
                disabled={state.locks[0]}
                onClick={() =>
                  change(variation(p, p.seed % 4, (p.seed + 1) % 2147483648))
                }
              >
                {tr("Variar motivo")}
              </Key>
            </div>
          ),
          body: (
            <>
              <Forecast p={p} tick={tick} />
              <div className="locks">
                {names.map((name, i) => (
                  <div key={name} style={tone(i)}>
                    <b className="legend">{tr(name)}</b>
                    <span className="says">{g.tracks[i].mode}</span>
                    <Key
                      size="compact"
                      icon={state.locks[i] ? "lock" : undefined}
                      pressed={state.locks[i]}
                      aria-label={
                        (state.locks[i]
                          ? tr("Fijo · Liberar ")
                          : tr("Libre · Fijar ")) + tr(name)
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
                    </Key>
                  </div>
                ))}
              </div>
              <div className="keys-row">
                <NumberBox
                  label={tr("Número")}
                  value={p.seed}
                  min={0}
                  max={2147483647}
                  onGestureStart={begin}
                  onValueCommitted={end}
                  onValueChange={(seed) => change({ seed: Math.round(seed) })}
                />
                <span className="says grow">
                  {tr("Fija una pista para conservar su patrón al crecer.")}
                </span>
              </div>
            </>
          ),
        },
        {
          id: "growth",
          short: tr("Crecer"),
          title: tr("CRECIMIENTO"),
          body: (
            <>
              <div className="dials">
                {fields.map(([key, label]) => (
                  <div
                    key={key}
                    onFocus={() => select(key)}
                    onPointerEnter={() => select(key)}
                    onPointerDown={() => select(key)}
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
                      size={60}
                      set={(n) => set({ [key]: n })}
                    />
                  </div>
                ))}
              </div>
              <p className="says">
                {tr(fields.find((f) => f[0] === current)?.[2] ?? "")}{" "}
                {tr("Los clips que grabaste conservan sus notas.")}
              </p>
            </>
          ),
        },
        {
          id: "links",
          short: tr("Modular"),
          title: tr("MODULACIÓN"),
          aside: (
            <span className="count">
              {Math.round(mod.cutoff)} Hz · {Math.round(mod.echo)}
              {tr("% ECO ·")} {mod.tune.toFixed(1)} ct
            </span>
          ),
          body: (
            <>
              {links.map((link, i) => (
                <div className="cvRow" key={i} style={tone(i)}>
                  <Turn
                    label={tr("Fuente")}
                    options={sources}
                    value={link.source}
                    width={76}
                    set={(source) => update(i, { source })}
                  />
                  <svg
                    viewBox="0 0 192 42"
                    preserveAspectRatio="none"
                    role="img"
                    aria-label={tr(help[link.source])}
                  >
                    <path d="M0 21H192" stroke="var(--edge)" />
                    <polyline
                      fill="none"
                      stroke="var(--tone)"
                      strokeWidth="2"
                      vectorEffect="non-scaling-stroke"
                      points={Array.from({ length: 65 }, (_, j) => {
                        const t = Math.max(0, at - 32) + j;
                        const kick =
                          link.source === "Kick" &&
                          plan(p, t).some((e) => e.id === 3 && e.n === 0);
                        return (
                          j * 3 +
                          "," +
                          (21 -
                            (17 * signal(p, t, link, kick) * link.amount) / 100)
                        );
                      }).join(" ")}
                    />
                    <path
                      d={"M" + Math.min(32, at) * 3 + " 0v42"}
                      stroke="var(--live)"
                      strokeWidth="2"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                  <Turn
                    label={tr("Periodo")}
                    options={periods}
                    value={link.period}
                    format={period}
                    width={88}
                    disabled={link.source === "Pitch" || link.source === "Kick"}
                    begin={begin}
                    end={end}
                    set={(period) => update(i, { period })}
                  />
                  <Dial
                    begin={begin}
                    end={end}
                    size={40}
                    lo={-100}
                    label="Cantidad"
                    value={link.amount}
                    set={(amount) => update(i, { amount })}
                  />
                  <Turn
                    label={tr("Destino")}
                    options={targets}
                    value={link.target}
                    format={(n) => tr(n)}
                    width={112}
                    set={(target) => update(i, { target })}
                  />
                  <Key
                    size="compact"
                    voice="quiet"
                    icon="close"
                    aria-label={tr("Quitar conexión ") + (i + 1)}
                    onClick={() =>
                      change({ links: links.filter((_, j) => j !== i) })
                    }
                  />
                </div>
              ))}
              <div className="keys-row">
                <Key
                  size="compact"
                  icon="cable"
                  disabled={links.length >= 8}
                  onClick={() => change({ links: [...links, makeLink()] })}
                >
                  {tr("Conectar")}
                </Key>
                <Key
                  size="compact"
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
                </Key>
              </div>
              <p className="says">
                {tr("Prueba Orbit → Eco. Conecta una voz al filtro en Sonido para oír el corte.")}
              </p>
            </>
          ),
        },
        trace,
      ]}
    />
  );
}
