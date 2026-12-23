import { tr } from "../language";
import { useLayoutEffect } from "react";
import { gm } from "../rhythm";
import { useRef, useState, useMemo, type CSSProperties } from "react";
import { Button } from "../components/lofisounds/react/ui/keys";
import { StepLane, Pads } from "../components/lofisounds/react/Pads";
import { Waveform } from "../components/lofisounds/react/Waveform";
import { Dial } from "./Dial";
import { type PanelProps } from "../kit";
import {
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
  "orange",
  "sky",
  "green",
  "pink",
  "peach",
  "orange",
  "sky",
  "green",
];
const pads = [
  "Bombo",
  "Caja",
  "Hat",
  "Open",
  "Rim",
  "Palma",
  "Tom",
  "Shaker",
].map((label, id) => ({ id, label, hue: id }));
const ink = (i: number) =>
  ({ "--tone": "var(--" + tones[i] + ")" }) as CSSProperties;

function Sample({ sample, save }: { sample: Clip; save: (c: Clip) => void }) {
  const [preview, move] = useState<{ id: string; at: number }>();
  const { peaks, seconds } = useMemo(() => {
    const a = unpack(sample.pcm),
      peaks = Array.from({ length: 500 }, () => 0);
    a.forEach((n, i) => {
      const x = Math.floor((i * 500) / a.length);
      peaks[x] = Math.max(peaks[x], Math.abs(n));
    });
    return { peaks, seconds: a.length / sampleRate };
  }, [sample.pcm]);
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
    <Waveform
      label={tr("Recortar muestra")}
      seconds={seconds}
      peaks={peaks}
      from={from}
      to={to}
      readings={{
        tl: sample.name.slice(0, 26),
        br: from.toFixed(2) + " – " + to.toFixed(2) + " s",
      }}
      handles={[
        { id: "from", at: from, label: tr("Inicio de muestra") },
        { id: "to", at: to, label: tr("Final de muestra") },
      ]}
      onHandleMove={(id, at) =>
        move(at === null ? undefined : { id, at: edge(id, at) })
      }
      onHandleChange={(id, at) => {
        save({ ...sample, [id]: edge(id, at) });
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
        say(tr("La escena cambió. Elige la muestra de nuevo."));
        return;
      }
      setRow(lane, { clip });
      say(tr("Muestra guardada en la semilla · hasta cuatro segundos."));
    } catch {
      say(tr("No pude abrir el audio. Prueba con un WAV corto de hasta 12 MB."));
    } finally {
      load(false);
    }
  }
  return (
    <article className="rhythm">
      <section className="drumTop">
        <div className="caption">
          <b>{tr("01 / RITMO")}</b>
          <span>RAIN · 1/16</span>
        </div>
        <div className="line">
          <label>
            {tr("Pasos")}
            <select
              aria-label={tr("Pasos de batería")}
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
            {rec ? tr("■ Fin de pads") : tr("● Grabar pads")}
          </Button>
          <Button
            onClick={() =>
              edit({ rows: kit.rows.map((r) => ({ ...r, steps: {} })) })
            }
          >
            {tr("Vaciar patrón")}
          </Button>
          {p.kit && (
            <Button onClick={() => change({ kit: undefined })}>
              {tr("Volver al ritmo de 8")}
            </Button>
          )}
          <span className="aside">
            {!p.kit
              ? tr("Edita un paso para ampliar el ritmo de 8 a 16.")
              : tr("Mantén un golpe para editarlo. Arrastra arriba para acentuar.")}
          </span>
        </div>
        {disabled && (
          <p role="status">
            {tr("Drums está en")} {track.mode} {tr("o silenciado. Revisa la pista en Jardín antes de escuchar el patrón.")}
          </p>
        )}
        <div
          className="beatScroll"
          tabIndex={0}
          aria-label={tr("Cuadrícula de batería")}
        >
          <div
            className="beatGrid"
            style={{ "--count": kit.size } as CSSProperties}
          >
            {kit.rows.map((r, i) => (
              <StepLane
                key={i}
                label={tr(r.name)}
                style={ink(i)}
                active={lane === i}
                muted={r.mute}
                solo={r.solo}
                onMute={() => setRow(i, { mute: !r.mute })}
                onSolo={() => setRow(i, { solo: !r.solo })}
                steps={Array.from({ length: kit.size }, (_, j) => {
                  const x = r.steps[j];
                  return {
                    on: !!x,
                    level: x?.level,
                    maybe: x?.chance < 100 || x?.every > 1,
                    repeat: x?.repeat,
                  };
                })}
                playing={playing}
                picked={lane === i ? index : null}
                onPick={(j) => {
                  choose(i);
                  select(j);
                }}
                onPlay={(v) => tap(i, v)}
                onToggle={(j) =>
                  setHit(i, j, r.steps[j] ? undefined : strike())
                }
                onLevel={(j, v) =>
                  setHit(i, j, { ...(r.steps[j] ?? strike()), level: v })
                }
              />
            ))}
          </div>
        </div>
      </section>
      <div className="drumFoot">
        <section style={ink(lane)}>
          <div className="caption">
            <b>02 / PADS</b>
            <span>Z X C V · A S D F</span>
          </div>
          <Pads
            pads={pads.map((pad, i) => ({
              ...pad,
              label: tr(pad.label),
              used: !!Object.keys(kit.rows[i].steps).length,
            }))}
            computerKeyboard={!locked}
            toneStyle={ink}
            padProps={(pad, i) => ({
              "aria-label":
                String(i + 1).padStart(2, "0") +
                (pad.used ? " · " : " ") +
                pad.label,
            })}
            selected={lane}
            rootProps={{ "data-mg": "drum-pads" }}
            lit={Object.fromEntries(
              player
                .sounding()
                .filter((e) => e.id === 3)
                .map((e) => [e.n, e.v]),
            )}
            onStrike={(id, v) => tap(+id, v)}
          />
          <div className="line">
            <Button onClick={() => file.current?.click()} disabled={loading}>
              {loading ? tr("Leyendo…") : tr("Cargar audio")}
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
                {tr("Usar síntesis")}
              </Button>
            )}
            <span className="aside">{tr(row.name)} {tr("· máx. 4 s")}</span>
          </div>
          {row.clip && (
            <Sample
              key={row.clip.hash}
              sample={row.clip}
              save={(clip) => setRow(lane, { clip })}
            />
          )}
        </section>
        <section>
          <div className="caption">
            <b>
              03 / {tr(row.name).toUpperCase()} {tr("· PASO")} {index + 1}
            </b>
            <Button
              size="sm"
              onClick={() => setHit(lane, index, h ? undefined : strike())}
            >
              {h ? tr("Quitar golpe") : tr("Añadir golpe")}
            </Button>
          </div>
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
              {tr("Cada")}
              <select
                aria-label={tr("Condición del golpe")}
                value={h?.every ?? 1}
                onChange={(e) => adjust({ every: +e.target.value })}
              >
                {[1, 2, 3, 4, 8, 16].map((n) => (
                  <option key={n} value={n}>
                    {n} {tr("comp.", n === 1 ? "bar" : "bars")}
                  </option>
                ))}
              </select>
            </label>
            <span className="aside">
              {h
                ? tr("El ajuste solo afecta a este golpe.")
                : tr("Mueve un control de golpe para crearlo.")}
            </span>
          </div>
          <div className="line euclid">
            <label>
              {tr("Golpes")}
              <select
                value={Math.min(density, kit.size)}
                onChange={(e) => setDensity(+e.target.value)}
              >
                {Array.from({ length: kit.size }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
            <label>
              {tr("Giro")}
              <select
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
              {tr("Repartir fila")}
            </Button>
          </div>
        </section>
      </div>
    </article>
  );
}
