import { tr } from "../language";
import { useEffect, useState, useRef } from "react";
import { Key, XY } from "../components/silk/react";
import { list, Turn, type Part } from "./parts";
import { Trace, center, locate, type Point } from "../motion";
import type { PanelProps } from "../kit";
const display = (v: number, unit: string) => (v > 0 ? "+" : "") + v + unit;
const spans = list(1, 2, 4, 8);
/** A way of the hand over the filter and the echo, as a part of its panel. */
export function useTrace({
  p,
  player,
  change,
  toggle,
  tick,
}: PanelProps): Part {
  const m = p.motion;
  const [bars, span] = useState(m?.bars ?? 2);
  const [held, set] = useState<Point>();
  const [elapsed, advance] = useState(-1);
  const [position, cursor] = useState(0);
  const session = useRef<
    { path: Trace; touched: boolean; value: Point } | undefined
  >(undefined);
  const recording = elapsed >= 0;
  const clock = tick >= 0;
  const state = useRef({ p, change });
  state.current = { p, change };
  function save() {
    const capture = session.current;
    if (!capture) return;
    session.current = undefined;
    advance(-1);
    set(undefined);
    player.engine?.touch();
    if (capture.touched && player.patch === state.current.p)
      state.current.change({ motion: capture.path.finish() });
  }
  function arm() {
    if (recording) {
      save();
      return;
    }
    if (!clock) toggle();
    const now = player.position(),
      start = locate(m, now);
    session.current = {
      path: new Trace(bars, now, start),
      touched: false,
      value: start,
    };
    advance(0);
  }
  function touch(value: Point) {
    const active = session.current;
    if (active) {
      active.path.update(player.position(), value);
      active.touched = true;
      active.value = value;
    }
    player.engine?.touch(value);
    set(value);
  }
  /** Without a take, the hand leaves and the panel's own values come back. */
  function leave() {
    if (session.current) return;
    player.engine?.touch();
    set(undefined);
  }
  useEffect(() => {
    if (!clock && !recording) return;
    const poll = () => {
      const active = session.current,
        now = player.position();
      if (active) {
        active.path.update(now);
        if (active.path.progress === 1 || player.timer === undefined) {
          save();
          return;
        }
        advance(active.path.progress);
      }
      if (m?.enabled) cursor(now);
    };
    const id = window.setInterval(poll, 40);
    return () => clearInterval(id);
  }, [player, clock, recording, m]);
  useEffect(
    () => () => {
      player.engine?.touch();
      session.current = undefined;
    },
    [player],
  );
  const visible =
    session.current?.value ?? held ?? (clock ? locate(m, position) : center);
  const at =
    m?.enabled && clock ? (position % (16 * m.bars)) / (16 * m.bars) : 0;
  return {
    id: "trace",
    short: tr("Trazo"),
    title: tr("TRAZO X · Y") + " · VCF × ECHO",
    aside: (
      <Key
        size="compact"
        icon={recording ? "stop" : "rec"}
        pressed={recording}
        onClick={arm}
      >
        {recording ? tr("Terminar trazo") : tr("Grabar trazo")}
      </Key>
    ),
    body: (
      <div className="strokeGrid">
        <XY
          label={tr("Movimiento de corte y eco")}
          across={tr("Corte")}
          up={tr("Eco")}
          value={visible}
          format={(v) =>
            display(Math.round((v.x - 0.5) * 60) / 10, " oct.") +
            ", " +
            display(Math.round((v.y - 0.5) * 100), "%")
          }
          trace={recording ? undefined : m?.path}
          onValueChange={touch}
          onValueCommitted={leave}
          onHold={(down) => !down && leave()}
        />
        <div className="stack">
          <div className="keys-row">
            <Turn
              label={tr("Duración del trazo")}
              options={spans}
              value={bars}
              format={(n) => n + " " + tr("comp.", n === 1 ? "bar" : "bars")}
              disabled={recording}
              set={span}
            />
            {m && !recording && (
              <>
                <Key
                  size="compact"
                  pressed={m.enabled}
                  onClick={() =>
                    change({ motion: { ...m, enabled: !m.enabled } })
                  }
                >
                  {m.enabled ? tr("Trazo activo") : tr("Usar trazo")}
                </Key>
                <Key
                  size="compact"
                  icon="bin"
                  onClick={() => change({ motion: undefined })}
                >
                  {tr("Borrar trazo")}
                </Key>
              </>
            )}
          </div>
          <svg
            className="motion-of"
            viewBox="0 0 480 46"
            preserveAspectRatio="none"
            aria-label={tr("Movimiento de corte y eco por compás")}
            role="img"
          >
            <path d="M0 23H480" stroke="var(--edge)" />
            {m &&
              !recording &&
              (["x", "y"] as const).map((key) => (
                <polyline
                  key={key}
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                  stroke={key === "x" ? "var(--ink)" : "var(--tone)"}
                  opacity={m.enabled ? 1 : 0.55}
                  points={m.path
                    .map(
                      (p, i) =>
                        (i * 480) / m.path.length + "," + (44 - 42 * p[key]),
                    )
                    .join(" ")}
                />
              ))}
            {recording ? (
              <rect fill="var(--tone)" width={elapsed * 480} height="46" />
            ) : (
              m?.enabled && (
                <path
                  d={"M" + at * 480 + " 0v46"}
                  stroke="var(--live)"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              )
            )}
          </svg>
          <b role="status" className="legend">
            {recording
              ? tr("Grabando · ") + Math.round(elapsed * 100) + "%"
              : m
                ? tr("Trazo de ") +
                  m.bars +
                  tr(" comp. · ", m.bars === 1 ? "bar ·" : "bars ·") +
                  (m.enabled ? tr("activo") : tr("en pausa"))
                : tr("El centro conserva los valores de tu panel.")}
          </b>
          <p className="says">
            {recording
              ? tr("Mueve el cuadro hasta que se llene la barra. Mantén esta vista abierta.")
              : tr("Arrastra el cuadro hacia la derecha para abrir el filtro y hacia arriba para sumar eco. Graba el recorrido para repetirlo al tempo de tu sesión.")}
          </p>
        </div>
      </div>
    ),
  };
}
