import { useEffect, useState, useRef } from "react";
import { XYPad } from "../components/lofisounds/react/XYPad";
import { Button } from "../components/lofisounds/react/ui/keys";
import { Trace, center, locate, type Point } from "../motion";
import type { PanelProps } from "../kit";
const display = (v: number, unit: string) => (v > 0 ? "+" : "") + v + unit;
export function TracePad({ p, player, change, toggle, tick }: PanelProps) {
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
  return (
    <section className="trace">
      <div className="caption">
        <b>04 / TRAZO X · Y</b>
        <span>VCF × ECHO</span>
      </div>
      <div className="strokeGrid">
        <XYPad
          value={visible}
          label="Movimiento de corte y eco"
          xLabel="Corte"
          yLabel="Eco"
          format={(axis, value) =>
            axis === "x"
              ? display(Math.round((value - 0.5) * 60) / 10, " oct.")
              : display(Math.round((value - 0.5) * 100), "%")
          }
          onValueChange={touch}
          onValueCommitted={() => {
            if (!session.current) {
              player.engine?.touch();
              set(undefined);
            }
          }}
        />
        <div>
          <div className="line">
            <label>
              Compases
              <select
                value={bars}
                aria-label="Duración del trazo"
                disabled={recording}
                onChange={(e) => span(+e.target.value)}
              >
                {[1, 2, 4, 8].map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </label>
            <Button aria-pressed={recording} onClick={arm}>
              {recording ? "■ Terminar trazo" : "● Grabar trazo"}
            </Button>
            {m && !recording && (
              <>
                <Button
                  aria-pressed={m.enabled}
                  onClick={() =>
                    change({ motion: { ...m, enabled: !m.enabled } })
                  }
                >
                  {m.enabled ? "Trazo activo" : "Usar trazo"}
                </Button>
                <Button onClick={() => change({ motion: undefined })}>
                  Borrar trazo
                </Button>
              </>
            )}
          </div>
          <p>
            {recording
              ? "Mueve el cuadro hasta que se llene la barra. Mantén esta vista abierta."
              : "Arrastra el cuadro hacia la derecha para abrir el filtro y hacia arriba para sumar eco. Graba el recorrido para repetirlo al tempo de tu sesión."}
          </p>
          <svg
            viewBox="0 0 480 46"
            aria-label="Movimiento de corte y eco por compás"
            role="img"
          >
            <path d="M0 23H480" stroke="currentColor" opacity=".4" />
            {m &&
              !recording &&
              (["x", "y"] as const).map((key) => (
                <polyline
                  key={key}
                  strokeWidth="1.8"
                  fill="none"
                  stroke={key === "x" ? "currentColor" : "var(--orange)"}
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
              <rect fill="var(--orange)" width={elapsed * 480} height="46" />
            ) : (
              m?.enabled && (
                <path
                  d={"M" + at * 480 + " 0v46"}
                  stroke="currentColor"
                  strokeWidth="2"
                />
              )
            )}
          </svg>
          <span role="status">
            {recording
              ? "Grabando · " + Math.round(elapsed * 100) + "%"
              : m
                ? "Trazo de " +
                  m.bars +
                  " comp. · " +
                  (m.enabled ? "activo" : "en pausa")
                : "El centro conserva los valores de tu panel."}
          </span>
        </div>
      </div>
    </section>
  );
}
