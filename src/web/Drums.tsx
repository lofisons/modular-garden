import { tr, language } from "../language";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { outline, path } from "../components/silk/core/time";
import { gm } from "../rhythm";
import {
  Key,
  Pads,
  Picker,
  Steps,
  View,
  Wave,
  type Cut,
} from "../components/silk/react";
import { kitClips, kits, loadBank } from "../bank";
import {
  Dial,
  list,
  Page,
  range,
  tone,
  Turn,
  useHits,
  useLive,
} from "./parts";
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

const sizes = range(1, 32);
const swings = list(0, 5, 10, 15, 20, 25, 33, 40, 50);
const everies = list(1, 2, 3, 4, 8, 16);

/** A sample and the part of it that sounds. */
function Sample({
  sample,
  save,
  begin,
  end,
}: {
  sample: Clip;
  save: (c: Clip) => void;
  begin: () => void;
  end: () => void;
}) {
  const data = useMemo(() => unpack(sample.pcm), [sample.pcm]);
  const view = useMemo(() => new View(data.length, 200), [data]);
  const still = useLive(null);
  const at = (seconds: number) =>
    Math.min(data.length, Math.round(seconds * sampleRate));
  const cut = {
    from: at(sample.from),
    to: at(sample.to),
    fadeIn: 0,
    fadeOut: 0,
  };
  return (
    <>
      <Wave
        className="no-fades"
        label={tr("Recortar muestra")}
        data={data}
        rate={sampleRate}
        view={view}
        value={cut}
        now={still}
        height={130}
        onGestureStart={begin}
        onValueCommitted={end}
        onValueChange={(c: Cut) =>
          save({ ...sample, from: c.from / sampleRate, to: c.to / sampleRate })
        }
      />
      <p className="says">
        {sample.name.slice(0, 26)} · {sample.from.toFixed(2)} –{" "}
        {sample.to.toFixed(2)} s
      </p>
    </>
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
    p.decks?.mix !== "pads" && p.decks?.mix !== "decks" &&
    (track.mode === "Loop" || track.mode === "Manual" || !gainFor(g, 3));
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
  /** A kit that comes with the instrument. The pattern stays. */
  async function dress(name: string) {
    try {
      await loadBank();
    } catch {
      return;
    }
    const clips = kitClips(name),
      latest = player.patch.kit ?? kit;
    edit({ rows: latest.rows.map((r, i) => ({ ...r, clip: clips[i] })) });
  }
  const worn = kits.find((k) =>
    kit.rows.every((r) => r.clip?.name.startsWith(k.name + " · ")),
  );
  const now = useLive(playing < 0 ? null : playing);
  const hits = useHits(
    player
      .sounding()
      .filter((e) => e.id === 3)
      .map((e) => [e.n, e.v] as const),
  );
  const named = tr(row.name);
  const recordButton = (
    <Key
      size="compact"
      icon={rec ? "stop" : "rec"}
      pressed={rec}
      onClick={() => {
        if (!rec && tick < 0) toggle();
        record(!rec);
      }}
    >
      {rec ? tr("Fin de pads") : tr("Grabar pads")}
    </Key>
  );
  // Decoding all eight clips on every tick would interrupt a live performance.
  const locale = language();
  const pads = useMemo(() => kit.rows.map((r, i) => {
    const pad = { id: i, label: tr(r.name) };
    if (!r.clip) return pad;
    const { pcm, from, to } = r.clip;
    const points = outline(unpack(pcm), from * sampleRate, to * sampleRate, 80);
    const peak = Math.max(0.05, ...points.map(([, v]) => Math.abs(v)));
    return { ...pad, waveform: path(points.map(([x, v]) => [x, v / peak]), 16) };
  }), [kit.rows, locale]);
  return (
    <Page
      name="rhythm"
      initial={p.decks?.mix === "pads" ? "pads" : undefined}
      parts={[
        {
          id: "pattern",
          short: tr("Patrón"),
          title: tr("RITMO") + " · RAIN 1/16",
          aside: recordButton,
          body: (
            <>
              {disabled && (
                <p role="status" className="says">
                  {tr("Drums está en")} {track.mode}{" "}
                  {tr("o silenciado. Revisa la pista en Jardín antes de escuchar el patrón.")}
                </p>
              )}
              <Steps
                label={tr("Cuadrícula de batería")}
                lanes={kit.rows.map((r, i) => ({
                  id: i,
                  name: tr(r.name),
                  muted: r.mute,
                  solo: r.solo,
                  steps: Array.from({ length: kit.size }, (_, j) => {
                    const x = r.steps[j];
                    return {
                      force: x?.level ?? 0,
                      chance: x ? (x.every > 1 ? 0.5 : x.chance / 100) : 1,
                      repeat: x?.repeat,
                    };
                  }),
                }))}
                onGestureStart={begin}
                onStepsCommitted={end}
                onStep={(i, j, { force }) => {
                  const old = (player.patch.kit ?? kit).rows[i].steps[j];
                  setHit(
                    i,
                    j,
                    force ? { ...(old ?? strike()), level: force } : undefined,
                  );
                }}
                chosen={lane}
                onChoose={choose}
                picked={index}
                onPick={(i, j) => {
                  choose(i);
                  select(j);
                }}
                onPlay={(i, v) => {
                  player.start().pad(i, v);
                }}
                onMute={(i) => setRow(i, { mute: !kit.rows[i].mute })}
                onSolo={(i) => setRow(i, { solo: !kit.rows[i].solo })}
                playing={now}
                hits={hits}
              />
              <div className="reels-row">
                <Turn
                  label={tr("Pasos de batería")}
                  options={sizes}
                  value={kit.size}
                  write
                  begin={begin}
                  end={end}
                  set={(size) => edit({ size })}
                />
                <Turn
                  label="Swing"
                  options={swings}
                  value={kit.swing}
                  format={(n) => n + "%"}
                  begin={begin}
                  end={end}
                  set={(swing) => edit({ swing })}
                />
                <Key
                  size="compact"
                  onClick={() =>
                    edit({ rows: kit.rows.map((r) => ({ ...r, steps: {} })) })
                  }
                >
                  {tr("Vaciar patrón")}
                </Key>
                {p.kit && (
                  <Key size="compact" onClick={() => change({ kit: undefined })}>
                    {tr("Volver al ritmo de 8")}
                  </Key>
                )}
              </div>
              <p className="says">
                {!p.kit
                  ? tr("Edita un paso para ampliar el ritmo de 8 a 16.")
                  : tr("Arrastra un golpe hacia arriba para acentuarlo. El último que tocas se ajusta en Paso.")}
              </p>
            </>
          ),
        },
        {
          id: "pads",
          short: "Pads",
          title: "PADS",
          aside: (
            <Picker
              label="Kit"
              legend={false}
              value={
                worn?.name ?? (kit.rows.some((r) => r.clip) ? "" : "Síntesis")
              }
              options={[
                { value: "", label: tr("Kit propio"), disabled: true },
                { value: "Síntesis", label: tr("Síntesis") },
                ...kits.map((k) => ({ value: k.name, label: tr(k.name) })),
              ]}
              onValueChange={dress}
            />
          ),
          body: (
            <>
              <Pads
                label={tr("Pads de batería")}
                columns={4}
                pads={pads}
                computerKeys={!locked}
                chosen={lane}
                hits={hits}
                onStrike={tap}
              />
              <div className="pad-record">{recordButton}</div>
            </>
          ),
        },
        {
          id: "hit",
          short: tr("Paso"),
          title: named.toUpperCase() + " " + tr("· PASO") + " " + (index + 1),
          aside: (
            <Key
              size="compact"
              onClick={() => setHit(lane, index, h ? undefined : strike())}
            >
              {h ? tr("Quitar golpe") : tr("Añadir golpe")}
            </Key>
          ),
          body: (
            <>
              <div className="dials" style={tone(lane)}>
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
                <Turn
                  label={tr("Condición del golpe")}
                  options={everies}
                  value={h?.every ?? 1}
                  format={(n) => n + " " + tr("comp.", n === 1 ? "bar" : "bars")}
                  begin={begin}
                  end={end}
                  set={(every) => adjust({ every })}
                />
              </div>
              <p className="says">
                {h
                  ? tr("El ajuste solo afecta a este golpe.")
                  : tr("Mueve un control de golpe para crearlo.")}
              </p>
            </>
          ),
        },
        {
          id: "lane",
          short: tr("Fila"),
          title: tr("FILA") + " · " + named.toUpperCase(),
          aside: (
            <>
              <Key
                size="compact"
                icon="folder"
                onClick={() => file.current?.click()}
                disabled={loading}
              >
                {loading ? tr("Leyendo…") : tr("Cargar audio")}
              </Key>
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
            </>
          ),
          body: (
            <>
              <div className="reels-row" style={tone(lane)}>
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
                <Turn
                  label={tr("Golpes")}
                  options={range(1, kit.size)}
                  value={Math.min(density, kit.size)}
                  set={setDensity}
                />
                <Turn
                  label={tr("Giro")}
                  options={range(0, kit.size - 1)}
                  value={rotation % kit.size}
                  set={rotate}
                />
                <Key
                  size="compact"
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
                </Key>
              </div>
              {row.clip ? (
                <div style={tone(lane)}>
                  <Sample
                    key={row.clip.hash}
                    sample={row.clip}
                    begin={begin}
                    end={end}
                    save={(clip) => setRow(lane, { clip })}
                  />
                  <Key
                    size="compact"
                    onClick={() => setRow(lane, { clip: undefined })}
                  >
                    {tr("Usar síntesis")}
                  </Key>
                </div>
              ) : (
                <p className="says">
                  {tr("Suena con síntesis. Puedes cargar un audio tuyo")}{" "}
                  {tr("· máx. 4 s")}
                </p>
              )}
            </>
          ),
        },
      ]}
    />
  );
}
