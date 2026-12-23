import {
  useLayoutEffect,
  useRef,
  useState,
  useMemo,
  type CSSProperties,
} from "react";
import { Button, Dial, Pads, Trimmer, tone } from "./kinu/parts";
import { Accents, StepRow, type Step } from "./kinu/Steps";
import type { PanelProps } from "../kit";
import {
  gm,
  euclid,
  kitFrom,
  readClip,
  unpack,
  sampleRate,
  strike,
  type Kit,
  type Strike,
  type Row,
  type Clip,
} from "../rhythm";
import { empty, gainFor } from "../roots";
import { cellAt } from "../score";

const tones = [
  "peach",
  "ice",
  "mint",
  "lilac",
  "amber",
  "peach",
  "ice",
  "mint",
];
const pads = ["Bombo", "Caja", "Hat", "Open", "Rim", "Palma", "Tom", "Shaker"];

function Sample({ sample, save }: { sample: Clip; save: (c: Clip) => void }) {
  type Cut = { id: "from" | "to"; at: number };
  const [preview, move] = useState<Cut>();
  const latest = useRef<Cut>(undefined);
  const samples = useMemo(() => unpack(sample.pcm), [sample.pcm]);
  const seconds = samples.length / sampleRate;
  const margin = Math.min(0.02, sample.to - sample.from);
  const edge = (id: string, at: number) =>
    id === "from"
      ? Math.min(Math.max(at, 0), Math.max(0, sample.to - margin))
      : Math.max(
          Math.min(seconds, sample.from + margin),
          Math.min(seconds, at),
        );
  const from = preview?.id === "from" ? preview.at : sample.from;
  const to = preview?.id === "to" ? preview.at : sample.to;
  return (
    <Trimmer
      {...{ samples, seconds, from, to }}
      name={sample.name.slice(0, 26)}
      onMove={(id, at) => {
        latest.current = { id, at: edge(id, at) };
        move(latest.current);
      }}
      onDone={() => {
        const cut = latest.current;
        if (cut) save({ ...sample, [cut.id]: cut.at });
        latest.current = undefined;
        move(undefined);
      }}
    />
  );
}

export function Drums({
  locked,
  player,
  p,
  change,
  tick,
  begin,
  end,
  toggle,
  say,
}: PanelProps) {
  const kit = p.kit ?? kitFrom(p.drums);
  const g = p.garden ?? empty(),
    track = g.tracks[3];
  const [lane, choose] = useState(0),
    [step, select] = useState(0);
  const [density, setDensity] = useState(5),
    [rotation, rotate] = useState(0);
  const [loading, load] = useState(false),
    [rec, record] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const row = kit.rows[lane],
    index = Math.min(step, kit.size - 1);
  const h = row.steps[index];
  const playing = tick < 0 ? -1 : cellAt({ ...track, size: kit.size }, tick);
  const gestures = { begin, end };
  const lanes: Step[][] = kit.rows.map((r) =>
    Array.from({ length: kit.size }, (_, j) => {
      const x = r.steps[j];
      return {
        on: !!x,
        level: x?.level,
        maybe: x?.chance < 100 || x?.every > 1,
        repeat: x?.repeat,
      };
    }),
  );
  const accent = (i: number, j: number, level: number) =>
    setHit(i, j, {
      ...((player.patch.kit ?? kit).rows[i].steps[j] ?? strike()),
      level,
    });
  const disabled =
    track.mode === "Loop" || track.mode === "Manual" || !gainFor(g, 3);
  function edit(update: Partial<Kit>) {
    change({ kit: { ...kit, ...update } });
  }
  function setRow(i: number, update: Partial<Row>) {
    const latest = player.patch.kit ?? kit;
    change({
      kit: {
        ...latest,
        rows: latest.rows.map((r, j) => (j === i ? { ...r, ...update } : r)),
      },
    });
  }
  function setHit(i: number, n: number, value?: Strike) {
    const steps = { ...(player.patch.kit ?? kit).rows[i].steps };
    if (value) steps[n] = value;
    else delete steps[n];
    choose(i);
    select(n);
    setRow(i, { steps });
  }
  function adjust(data: Partial<Strike>) {
    setHit(lane, index, { ...(h ?? strike()), ...data });
  }
  function tap(i: number, v: number) {
    player.start().pad(i, v);
    choose(i);
    if (rec && player.timer !== undefined) {
      const n = cellAt(
        { ...track, size: kit.size },
        Math.round(player.position()),
      );
      setHit(i, n, { ...(kit.rows[i].steps[n] ?? strike()), level: v });
    }
  }
  useLayoutEffect(() => {
    player.input = {
      down: (_, n, v) => tap(gm.includes(n) ? gm.indexOf(n) : n % 8, v),
      up: () => {},
      reset: () => {},
    };
    return () => {
      player.input = undefined;
    };
  });
  async function attach(f: File) {
    const original = player.patch;
    load(true);
    try {
      const clip = await readClip(f);
      if (player.patch !== original) {
        say("La escena cambió. Elige la muestra de nuevo.");
        return;
      }
      setRow(lane, { clip });
      say("Muestra guardada en la semilla · hasta cuatro segundos.");
    } catch {
      say("No pude abrir el audio. Prueba con un WAV corto de hasta 12 MB.");
    } finally {
      load(false);
    }
  }
  return (
    <article className="rhythm">
      <section className="ka-rack drumTop">
        <header className="ka-strip">
          <h2>Ritmo</h2>
          <span>1/16</span>
        </header>
        <div className="line">
          <label>
            Pasos
            <select
              className="ka-select"
              aria-label="Pasos de batería"
              value={kit.size}
              onChange={(e) => edit({ size: +e.target.value })}
            >
              {Array.from({ length: 32 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
          <label>
            Swing
            <select
              className="ka-select"
              value={kit.swing}
              onChange={(e) => edit({ swing: +e.target.value })}
            >
              {[0, 5, 10, 15, 20, 25, 33, 40, 50].map((n) => (
                <option key={n} value={n}>
                  {n}%
                </option>
              ))}
            </select>
          </label>
          <Button
            aria-pressed={rec}
            onClick={() => {
              if (!rec && tick < 0) toggle();
              record(!rec);
            }}
          >
            {rec ? "■ Fin de pads" : "● Grabar pads"}
          </Button>
          <Button
            onClick={() =>
              edit({ rows: kit.rows.map((r) => ({ ...r, steps: {} })) })
            }
          >
            Vaciar patrón
          </Button>
          {p.kit && (
            <Button onClick={() => change({ kit: undefined })}>
              Volver al ritmo de 8
            </Button>
          )}
          <span className="aside">
            {!p.kit
              ? "Edita un paso para ampliar el ritmo de 8 a 16."
              : "Mantén un golpe para editarlo. Arrastra arriba para acentuar."}
          </span>
        </div>
        {disabled && (
          <p role="status">
            Drums está en {track.mode} o silenciado. Revisa la pista en Jardín
            antes de escuchar el patrón.
          </p>
        )}
        <div
          className="beatScroll"
          tabIndex={0}
          aria-label="Cuadrícula de batería"
        >
          <div
            className="beatGrid"
            style={{ "--count": kit.size } as CSSProperties}
          >
            {kit.rows.map((r, i) => (
              <div className="beatLane" key={i} style={tone(tones[i])}>
                <div className="laneHead">
                  <Button
                    size="sm"
                    aria-label={r.name + ", tocar"}
                    aria-pressed={lane === i}
                    onPointerDown={(e) => e.button === 0 && tap(i, 0.85)}
                    onClick={(e) => !e.detail && tap(i, 0.85)}
                  >
                    {r.name}
                  </Button>
                  <button
                    type="button"
                    className="km-key"
                    data-key="red"
                    aria-label={"Silenciar " + r.name}
                    aria-pressed={r.mute}
                    onClick={() => setRow(i, { mute: !r.mute })}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    className="km-key"
                    data-key="amber"
                    aria-label={"Solo " + r.name}
                    aria-pressed={r.solo}
                    onClick={() => setRow(i, { solo: !r.solo })}
                  >
                    S
                  </button>
                </div>
                <StepRow
                  {...gestures}
                  label={r.name}
                  steps={lanes[i]}
                  playing={playing}
                  picked={lane === i ? index : null}
                  onPick={(j) => {
                    choose(i);
                    select(j);
                  }}
                  onToggle={(j) =>
                    setHit(i, j, r.steps[j] ? undefined : strike())
                  }
                  onLevel={(j, v) => accent(i, j, v)}
                />
              </div>
            ))}
            <div className="beatLane" style={tone(tones[lane])}>
              <div className="laneHead">
                <small>Acentos · {row.name}</small>
              </div>
              <Accents
                {...gestures}
                label={row.name}
                steps={lanes[lane]}
                playing={playing}
                onLevel={(j, v) => accent(lane, j, v)}
              />
            </div>
          </div>
        </div>
      </section>
      <div className="drumFoot">
        <section className="ka-rack" style={tone(tones[lane])}>
          <header className="ka-strip">
            <h2>Pads</h2>
            <span>Z X C V · A S D F</span>
          </header>
          <Pads
            names={pads}
            tones={tones}
            used={kit.rows.map((r) => !!Object.keys(r.steps).length)}
            letters="zxcvasdf"
            computerKeyboard={!locked}
            selected={lane}
            lit={player
              .sounding()
              .filter((e) => e.id === 3)
              .map((e) => e.n)}
            onStrike={tap}
          />
          <div className="line">
            <Button onClick={() => file.current?.click()} disabled={loading}>
              {loading ? "Leyendo…" : "Cargar audio"}
            </Button>
            <input
              hidden
              type="file"
              ref={file}
              accept="audio/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void attach(f);
                e.target.value = "";
              }}
            />
            {row.clip && (
              <Button onClick={() => setRow(lane, { clip: undefined })}>
                Usar síntesis
              </Button>
            )}
            <span className="aside">{row.name} · máx. 4 s</span>
          </div>
          {row.clip && (
            <Sample
              key={row.clip.hash}
              sample={row.clip}
              save={(clip) => setRow(lane, { clip })}
            />
          )}
        </section>
        <section className="ka-rack" style={tone(tones[lane])}>
          <header className="ka-strip">
            <h2>
              {row.name} · paso {index + 1}
            </h2>
            <Button
              size="sm"
              onClick={() => setHit(lane, index, h ? undefined : strike())}
            >
              {h ? "Quitar golpe" : "Añadir golpe"}
            </Button>
          </header>
          <div className="dials">
            <Dial
              {...gestures}
              label="Nivel fila"
              value={row.volume}
              set={(volume) => setRow(lane, { volume })}
            />
            <Dial
              {...gestures}
              label="Tono fila"
              value={row.pitch}
              lo={-12}
              hi={12}
              unit=" st"
              set={(pitch) => setRow(lane, { pitch })}
            />
            <Dial
              {...gestures}
              label="Acento"
              value={Math.round((h?.level ?? 0.8) * 100)}
              set={(v) => adjust({ level: v / 100 })}
            />
            <Dial
              {...gestures}
              label="Prob."
              value={h?.chance ?? 100}
              set={(chance) => adjust({ chance })}
            />
            <Dial
              {...gestures}
              label="Redoble"
              value={h?.repeat ?? 1}
              lo={1}
              hi={4}
              unit="×"
              set={(repeat) => adjust({ repeat })}
            />
            <Dial
              {...gestures}
              label="Desfase"
              value={h?.nudge ?? 0}
              lo={-25}
              hi={25}
              set={(nudge) => adjust({ nudge })}
            />
            <Dial
              {...gestures}
              label="Tono"
              value={h?.pitch ?? 0}
              lo={-12}
              hi={12}
              unit=" st"
              set={(pitch) => adjust({ pitch })}
            />
            <Dial
              {...gestures}
              label="Cola"
              value={h?.tail ?? 100}
              lo={15}
              hi={200}
              set={(tail) => adjust({ tail })}
            />
          </div>
          <div className="line">
            <label>
              Cada
              <select
                className="ka-select"
                aria-label="Condición del golpe"
                value={h?.every ?? 1}
                onChange={(e) => adjust({ every: +e.target.value })}
              >
                {[1, 2, 3, 4, 8, 16].map((n) => (
                  <option key={n} value={n}>
                    {n} comp.
                  </option>
                ))}
              </select>
            </label>
            <span className="aside">
              {h
                ? "El ajuste solo afecta a este golpe."
                : "Mueve un control de golpe para crearlo."}
            </span>
          </div>
          <div className="line euclid">
            <label>
              Golpes
              <select
                className="ka-select"
                value={Math.min(density, kit.size)}
                onChange={(e) => setDensity(+e.target.value)}
              >
                {Array.from({ length: kit.size }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
            <label>
              Giro
              <select
                className="ka-select"
                value={rotation % kit.size}
                onChange={(e) => rotate(+e.target.value)}
              >
                {Array.from({ length: kit.size }, (_, i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </label>
            <Button
              onClick={() =>
                setRow(lane, {
                  steps: euclid(
                    kit.size,
                    Math.min(density, kit.size),
                    rotation,
                  ),
                })
              }
            >
              Repartir fila
            </Button>
          </div>
        </section>
      </div>
    </article>
  );
}
