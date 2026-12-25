import { tr } from "../language";
import { useMemo } from "react";
import {
  Envelope,
  Key,
  Keys,
  Orbit,
  PatchBay,
  Segment,
  StereoMeter,
  Steps,
  type Cable,
  type GlyphName,
} from "../components/silk/react";
import { useLevels } from "../levels";
import { original } from "../instruments";
import { variation, cellAt } from "../score";
import type { PanelProps } from "../kit";
import { inputs, sources, note, phrase, route, scales } from "../music";
import { Monitor } from "./Monitor";
import {
  channel,
  Dial,
  Page,
  tone,
  useHits,
  useLive,
  useLoud,
  VoicePick,
} from "./parts";

const setAt = (values: number[], i: number, v: number) =>
  values.map((x, j) => (i === j ? v : x));
const labels = ["Seno", "Triángulo", "Sierra", "Cuadrada"];
const shapes: GlyphName[] = ["sine", "tri", "saw", "square"];
const drumNames = ["Bombo", "Caja", "Hi-hat"];
const hertz = (v: number) =>
  v > 999 ? (v / 1000).toFixed(1) + " kHz" : v + " Hz";
/** The engine's own times, in seconds. */
const stage = {
  attack: (v: number) => 0.006 + 0.95 * v * v,
  decay: (v: number) => 0.01 + 0.55 * v * v,
  release: (v: number) => 0.05 + 2.3 * v * v,
};
const same = (a: Cable, b: Cable) => a.from === b.from && a.to === b.to;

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
  const loud = useLoud(output);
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
  const leadNow = useLive(lead < 0 ? null : lead);
  const drumNow = useLive(drums < 0 ? null : drums);
  const hits = useHits(
    player
      .sounding()
      .filter((e) => e.id === 0)
      .map((e) => [e.n, e.v] as const),
  );
  const g = { begin, end };
  const bar = Math.floor(Math.max(0, index) / 16) * 8;
  const pitches = p.steps.map((_, i) => phrase(p, bar + i).lead);
  /** What a degree of the scale is, before any variation. */
  const called = (n: number) => {
    const scale = scales[p.scale];
    return note(
      48 + p.root + scale[n % scale.length] + 12 * Math.floor(n / scale.length),
    );
  };
  const jacks = useMemo(
    () => [
      ...sources.map((name, i) => ({
        id: "s" + i,
        side: "out" as const,
        label: tr(name),
        tone: channel(i),
      })),
      ...inputs.map((name, i) => ({
        id: "d" + i,
        side: "in" as const,
        label: tr(name),
      })),
    ],
    [tr("FILTRO")],
  );
  const cables: Cable[] = p.routes.flatMap((d, i) =>
    d < 0 ? [] : [{ from: "s" + i, to: "d" + d }],
  );
  /** A source has one cable, and a destination too: a new one trades places. */
  function plug(next: Cable[]) {
    const gone = cables.filter((c) => !next.some((n) => same(c, n)));
    const made = next.filter((n) => !cables.some((c) => same(c, n)));
    let routes = p.routes.slice();
    for (const c of gone)
      if (!made.some((n) => n.from === c.from))
        routes[+c.from.slice(1)] = -1;
    for (const c of made)
      routes = route(routes, +c.from.slice(1), +c.to.slice(1));
    change({ routes });
  }
  const level = (i: number, label: string) => (
    <Dial
      {...g}
      label={label}
      value={p.levels[i]}
      set={(v) => change({ levels: setAt(p.levels, i, v) })}
    />
  );
  return (
    <Page
      name="sound"
      parts={[
        {
          id: "visor",
          short: "Flora",
          title: "FLORA",
          fixed: "top",
          bare: true,
          aside: (
            <span className="says">{running ? "● PLAY" : "○ READY"} · MG–01</span>
          ),
          body: (
            <div className="readout">
              <Monitor player={player} wave />
              <StereoMeter source={output} label="L/R" />
            </div>
          ),
        },
        {
          id: "voices",
          short: tr("Voces"),
          title: tr("VOCES") + " · DUAL VCO",
          body: (
            <>
              <div className="oscs">
              {[0, 1].map((i) => (
                <div key={i} className="osc" style={tone(i)}>
                  <b className="legend">{sources[i]}</b>
                  <Segment
                    label={tr("Onda de ") + sources[i]}
                    options={labels.map((l, n) => ({
                      value: String(n),
                      label: tr(l),
                      icon: shapes[n],
                    }))}
                    value={String(p.wave[i])}
                    onValueChange={(n) =>
                      change({
                        wave: setAt(p.wave, i, +n),
                        timbres: (p.timbres ?? original).map((t, j) =>
                          i === j ? "VCO" : t,
                        ),
                      })
                    }
                  />
                  <div className="dials">
                    {level(i, i ? "Nivel B" : "Nivel A")}
                    {i === 1 && (
                      <Dial
                        {...g}
                        label="Afinación"
                        value={p.tune}
                        lo={-35}
                        hi={35}
                        unit=" ct"
                        set={(tune) => change({ tune })}
                      />
                    )}
                  </div>
                </div>
              ))}
              </div>
              <div className="voicingBank">
                {[0, 1, 2, 4].map((id) => (
                  <VoicePick key={id} p={p} change={change} id={id} legend />
                ))}
              </div>
              <p className="says">{tr("La forma de onda elige VCO.")}</p>
            </>
          ),
        },
        {
          id: "filter",
          short: tr("Filtro"),
          title: tr("FILTRO Y ENVOLVENTE"),
          body: (
            <>
              <div className="dials">
                <Dial
                  {...g}
                  label="Corte"
                  value={p.cutoff}
                  lo={100}
                  hi={10000}
                  step={10}
                  scale="log"
                  format={hertz}
                  set={(cutoff) => change({ cutoff })}
                />
                <Dial
                  {...g}
                  label="Res"
                  value={p.q}
                  lo={0.1}
                  hi={12}
                  step={0.1}
                  format={(v) => v.toFixed(1)}
                  set={(q) => change({ q })}
                />
                <Dial
                  {...g}
                  label="Eco"
                  value={p.echo}
                  set={(echo) => change({ echo })}
                />
                <Dial
                  {...g}
                  label="Sala"
                  value={p.room}
                  set={(room) => change({ room })}
                />
                <Dial
                  {...g}
                  label="Máster"
                  value={p.volume}
                  set={(volume) => change({ volume })}
                />
              </div>
              <Envelope
                label="ADSR"
                value={p.env}
                time={(s, v) => stage[s](v)}
                height={170}
                onGestureStart={begin}
                onValueCommitted={end}
                onValueChange={(env) => change({ env })}
              />
            </>
          ),
        },
        {
          id: "sequence",
          short: tr("Secuencia"),
          title: tr("SECUENCIA") + " · 1/" + 16 / (p.garden?.tracks[0]?.division ?? 2),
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
                disabled={!!p.growth?.locks[0]}
                onClick={() =>
                  change({ ...variation(p, 0, (p.seed + 1) % 2147483648) })
                }
              >
                {tr("Variar")}
              </Key>
            </div>
          ),
          body: (
            <>
              <Orbit
                className="sequence-of"
                label={tr("Secuencia de ocho pasos")}
                steps={p.steps.map((n) => (n < 0 ? null : n))}
                range={9}
                format={called}
                onGestureStart={begin}
                onStepDone={end}
                onStep={(i, n) => change({ steps: setAt(p.steps, i, n ?? -1) })}
                onTurn={(by) =>
                  change({
                    steps: p.steps.map((_, i) => p.steps[(i - by + 64) % 8]),
                  })
                }
                playing={leadNow}
                level={loud}
              >
                <Dial
                  {...g}
                  label="Tempo"
                  value={p.bpm}
                  lo={48}
                  hi={180}
                  unit=" BPM"
                  size={60}
                  set={(bpm) => change({ bpm })}
                />
              </Orbit>
              <output className="sounds-row" aria-label={tr("Notas de la secuencia")}>
                {pitches.map((n, i) => (
                  <span key={i} data-now={i === lead || undefined}>
                    {n === null ? "—" : note(n)}
                  </span>
                ))}
              </output>
            </>
          ),
        },
        {
          id: "patch",
          short: "Patch",
          title: "PATCH BAY",
          body: (
            <PatchBay
              label={tr("Conexiones de sonido")}
              jacks={jacks}
              value={cables}
              hint={tr("Lleva un cable de una fuente a un destino. Suéltalo fuera para quitarlo.")}
              onValueChange={plug}
            />
          ),
        },
        {
          id: "beats",
          short: tr("Ritmo"),
          title: tr("RITMO") + " · 8 STEPS",
          aside: (
            <Key size="compact" icon="drum" onClick={openDrums}>
              {tr("Editar batería")}
            </Key>
          ),
          body: p.kit ? (
            <p className="says">
              {tr("Rain controla las ocho voces de batería. Las máscaras de ocho pasos se conservan por separado.")}
            </p>
          ) : (
            <Steps
              label={tr("Ritmo de ocho pasos")}
              lanes={p.drums.map((mask, j) => ({
                id: j,
                name: tr(drumNames[j]),
                steps: Array.from({ length: 8 }, (_, i) => ({
                  force: mask & (1 << i) ? 0.8 : 0,
                })),
              }))}
              onGestureStart={begin}
              onStepsCommitted={end}
              onStep={(j, i, { force }) => {
                const mask = player.patch.drums[j];
                change({
                  drums: setAt(
                    player.patch.drums,
                    j,
                    force ? mask | (1 << i) : mask & ~(1 << i),
                  ),
                });
              }}
              playing={drumNow}
            />
          ),
        },
        {
          id: "keys",
          short: tr("Teclas"),
          title: tr("TECLADO"),
          fixed: "foot",
          bare: true,
          aside: <span className="says">A W S E D F T G Y H U J K</span>,
          body: (
            <div className="keyboard02">
              <Keys
                label={tr("Teclado de ") + tr("Lead")}
                low={48}
                octaves={2}
                scale={{ root: p.root, intervals: scales[p.scale] }}
                computerKeys={!locked}
                hits={hits}
                onNoteOn={(n, v) => player.start().play(n, v)}
                onNoteOff={(n) => player.engine?.release(n)}
              />
              <div className="dials">
                {[2, 3].map((i) => (
                  <div key={i} style={tone(i)}>
                    {level(i, sources[i])}
                  </div>
                ))}
              </div>
            </div>
          ),
        },
      ]}
    />
  );
}
