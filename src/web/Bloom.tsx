import { tr } from "../language";
import { useLevels } from "../levels";
import { RollEditor } from "./RollEditor";
import { drumKey, gm, instruments } from "../rhythm";
import { TakeStrip } from "./TakeStrip";
import { cellAt } from "../score";
import { modesFor } from "../harmony";

import {
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ChordScreen,
  Fader,
  Key,
  Keys,
  Knob,
  Pads,
  Progression,
  Segment,
} from "../components/silk/react";
import { Monitor } from "./Monitor";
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
import {
  capture,
  build,
  guide,
  empty,
  qualities,
  names,
  pitches,
  chordAt,
  write,
  type Kind,
  type Chord,
  type Track,
} from "../roots";
import { note, scales, type Patch } from "../engine";
import type { Player } from "../player";

type Props = {
  locked: boolean;
  p: Patch;
  player: Player;
  tick: number;
  change: (edit: Partial<Patch>) => void;
  toggle: () => void;
  begin: () => void;
  end: () => void;
};
const roman = ["I", "II", "III", "IV", "V", "VI", "VII"];
const sizes = range(1, 64);
const divisions = list(1, 2, 4, 8);
const swings = list(0, 5, 10, 15, 20, 25, 33, 40, 50);
const turns = list("→", "←", "↔");
/** The mixer goes from 0 to 100, straight. */
const straight = {
  scale: { to: (v: number) => v / 100, from: (p: number) => p * 100 },
  min: 0,
  max: 100,
  unity: 0.46,
};
const tenths = [
  [100, "100"],
  [50, "50"],
  [0, "0"],
] as const;
export function GardenPanel({
  locked,
  p,
  player,
  tick,
  change,
  toggle,
  begin,
  end,
}: Props) {
  const levels = useLevels(player, "tracks");
  const g = p.garden ?? empty();
  const [free, setFree] = useState(false),
    [kind, setKind] = useState<Kind>("Min"),
    [color, setColor] = useState("7");
  const [movement, setMovement] = useState(90),
    [spread, setSpread] = useState(0),
    [strum, setStrum] = useState(21);
  const [writing, arm] = useState(false),
    [replace, target] = useState<number | null>(null),
    [rec, record] = useState(false);
  const [focus, select] = useState(1);
  const [roll, showRoll] = useState(!!p.print);
  const [last, show] = useState<Chord | null>(null);
  const [preview, flash] = useState(false);
  const timer = useRef<number>(0);
  const pressed = useRef(new Map<number, { start: number; v: number }>());
  const run = tick >= 0,
    track = g.tracks[focus];
  const live = run ? chordAt(g, tick) : undefined;
  const scale = p.scale === "Pentatónica" ? scales.Menor : scales[p.scale];
  const flats =
    (!free && [0, 2, 5, 7, 10].includes(p.root) && p.scale !== "Mayor") ||
    (!free && [5, 10, 3, 8, 1].includes(p.root) && p.scale === "Mayor");
  const spell = (value: string) =>
    flats
      ? value.replace(
          /([ACDFG])♯/,
          (_, n: string) => "BDEGA"["ACDFG".indexOf(n)] + "♭",
        )
      : value;
  const options = (free ? pitches.map((_, i) => i) : scale).map((n, i) => {
    const guided = guide(scale, i % 7);
    const chord = build(
      free ? i : (n + p.root) % 12,
      free ? kind : guided.kind,
      color,
      last?.notes ?? [],
      movement,
      spread,
      strum / 1000,
      !free && guided.maj7,
    );
    return { ...chord, name: spell(chord.name) };
  });
  const current = preview ? last : (live ?? last ?? g.chords[0] ?? options[0]);
  const step = tick < 0 ? -1 : cellAt(track, Math.floor(tick / track.division));
  function update(i: number, edit: Partial<Track>) {
    change({
      garden: {
        ...g,
        tracks: g.tracks.map((x, j) => (i === j ? { ...x, ...edit } : x)),
      },
    });
  }
  function audition(chord: Chord) {
    player.start().preview(chord);
    show(chord);
    flash(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flash(false), 1250);
  }
  function hit(chord: Chord) {
    audition(chord);
    if (replace !== null && g.chords[replace]) {
      change({
        garden: {
          ...g,
          useTake: false,
          chords: g.chords.map((x, i) => (i === replace ? chord : x)),
        },
      });
      target(null);
    } else if (writing && g.chords.length < 16) {
      change({ garden: capture(g, chord) });
      if (g.chords.length === 15) arm(false);
    }
  }
  function clearKeys() {
    player.engine?.releaseAll();
    pressed.current.clear();
  }
  function choose(i: number) {
    if (i === focus) return;
    clearKeys();
    record(false);
    select(i);
  }
  useEffect(() => {
    if (!run) {
      record(false);
      pressed.current.clear();
    }
  }, [run]);
  useEffect(() => {
    window.addEventListener("blur", clearKeys);
    return () => {
      clearTimeout(timer.current);
      clearKeys();
      window.removeEventListener("blur", clearKeys);
    };
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        locked ||
        e.defaultPrevented ||
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (/^[1-9]$/.test(e.key) && options[+e.key - 1])
        hit(options[+e.key - 1]);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function start(n: number, v: number) {
    if (focus === 3) player.start().pad(n % 8, v);
    else player.start().play(n, v, focus);
    if (rec) pressed.current.set(n, { start: player.position(), v });
  }
  function stop(n: number) {
    player.engine?.release(n);
    const held = pressed.current.get(n);
    pressed.current.delete(n);
    if (!rec || !held) return;
    const cell = cellAt(track, Math.round(held.start / track.division));
    const len = Math.min(
      track.size,
      Math.max(
        1,
        Math.round((player.position() - held.start) / track.division),
      ),
    );
    // Use the latest revision even when several fingers lift in one event.
    const latest = player.patch.garden ?? empty();
    const next = write(latest.tracks[focus], cell, {
      n: focus === 3 ? n % 8 : n,
      v: held.v,
      len,
    });
    change({
      garden: {
        ...latest,
        tracks: latest.tracks.map((t, i) => (i === focus ? next : t)),
      },
    });
  }
  useLayoutEffect(() => {
    player.input = {
      down: (_, n, v) =>
        start(focus === 3 && gm.includes(n) ? gm.indexOf(n) : n, v),
      up: (_, n) => stop(focus === 3 && gm.includes(n) ? gm.indexOf(n) : n),
      reset: clearKeys,
      choose,
    };
    return () => {
      player.input = undefined;
    };
  });
  const gesture = { onGestureStart: begin, onValueCommitted: end };
  const knobs = [
    ["Movimiento", movement, setMovement, 100, "%"],
    ["Apertura", spread, setSpread, 3, ""],
    ["Rasgueo", strum, setStrum, 95, " ms"],
  ] as const;
  const drums = focus === 3;
  const held = run
    ? player
        .sounding()
        .filter((e) => e.id === focus)
        .map((e) => e.n)
    : preview && focus === 1
      ? (last?.notes ?? [])
      : (track.cells[step]?.map((h) => h.n) ??
        (focus === 1 && track.mode === "Follow" ? (live?.notes ?? []) : []));
  const hits = useHits(held.map((n) => [n, 0.8] as const));
  const beat = useLive(
    run && !g.useTake && g.chords.length
      ? (tick / 4) % (g.chords.length * 4)
      : null,
  );
  const cells = Object.keys(track.cells).length;
  const save = (chords: Chord[]) =>
    change({ garden: { ...g, useTake: false, chords } });
  const taking = (
    <Key
      size="compact"
      icon={rec ? "stop" : "rec"}
      pressed={rec}
      onClick={() => {
        if (rec) for (const n of [...pressed.current.keys()]) stop(n);
        if (!run) toggle();
        record(!rec);
      }}
    >
      {rec ? tr("Fin de toma") : tr("Grabar teclas")}
    </Key>
  );
  return (
    <Page
      name="garden"
      parts={[
        {
          id: "visor",
          short: "Flora",
          title: "FLORA",
          fixed: "top",
          bare: true,
          body: (
            <div className="readout">
              <ChordScreen
                name={current?.name ?? "—"}
                idle={!run && !preview}
                notes={current?.notes.map((n) => spell(note(n)))}
                top={
                  <>
                    <span>
                      {pitches[p.root]} · {tr(p.scale)}
                    </span>
                    <span>{run ? "● " + (Math.floor(tick / 16) + 1) : "○ READY"}</span>
                  </>
                }
              />
              <Monitor player={player} chord={current} />
            </div>
          ),
        },
        {
          id: "harmony",
          short: tr("Acordes"),
          title: "BLOOM",
          aside: (
            <Segment
              size="compact"
              label={tr("Acordes de la escala o libres")}
              options={[
                { value: "guided", label: tr("Guiado") },
                { value: "free", label: tr("Libre") },
              ]}
              value={free ? "free" : "guided"}
              onValueChange={(v) => setFree(v === "free")}
            />
          ),
          body: (
            <>
              <div className="chordPads" data-free={free || undefined}>
                {options.map((c, i) => (
                  <button
                    key={i}
                    type="button"
                    className="block"
                    data-degree={i}
                    data-chosen={current?.name === c.name || undefined}
                    onClick={() => hit(c)}
                  >
                    <span className="face">
                      <small>{free ? pitches[i] : roman[i]}</small>
                      <strong>{c.name}</strong>
                    </span>
                  </button>
                ))}
                {!free && (
                  <button
                    type="button"
                    className="block rest"
                    title={tr("Un compás sin acorde")}
                    onClick={() =>
                      hit({ name: "—", notes: [], root: 0, strum: 0 })
                    }
                  >
                    <span className="face">
                      <small>{tr("PAUSA")}</small>
                      <strong>—</strong>
                    </span>
                  </button>
                )}
              </div>
              <div className="reels-row">
                {free && (
                  <Turn
                    label={tr("Tipo")}
                    options={Object.keys(qualities) as Kind[]}
                    value={kind}
                    set={setKind}
                  />
                )}
                <Turn
                  label={tr("Extensión")}
                  options={
                    free
                      ? ["Triada", "6", "7", "maj7", "9", "11", "13"]
                      : ["Triada", "6", "7", "9", "11", "13"]
                  }
                  value={color}
                  format={(n) => tr(n)}
                  width={88}
                  set={setColor}
                />
                {knobs.map(([label, value, set, max, unit]) => (
                  <Dial
                    key={label}
                    begin={() => {}}
                    end={() => {}}
                    label={label}
                    value={value}
                    hi={max}
                    unit={unit}
                    set={set}
                  />
                ))}
              </div>
            </>
          ),
        },
        {
          id: "mixer",
          short: tr("Mezcla"),
          title: "ROOTS",
          aside: <span className="says">{tr("Nivel · Pan")}</span>,
          body: (
            <div className="strips">
              {g.tracks.map((t, i) => (
                <div key={i} style={tone(i)} data-chosen={focus === i || undefined}>
                  <Key
                    size="compact"
                    pressed={focus === i}
                    onClick={() => choose(i)}
                  >
                    {tr(names[i])}
                  </Key>
                  <Knob
                    {...gesture}
                    label={"Pan " + tr(names[i])}
                    legend={false}
                    figure={false}
                    size={36}
                    min={-100}
                    max={100}
                    step={1}
                    anchor={0}
                    defaultValue={0}
                    value={t.pan}
                    onValueChange={(pan) => update(i, { pan })}
                  />
                  <Fader
                    {...gesture}
                    label={tr("Nivel ") + tr(names[i])}
                    length={150}
                    taper={straight}
                    marks={tenths}
                    defaultValue={46}
                    level={levels[i]}
                    value={p.levels[i] ?? 46}
                    format={(v) => Math.round(v) + "%"}
                    parse={() => null}
                    onValueChange={(v) => {
                      const levels = p.levels.slice();
                      levels[i] = Math.round(v);
                      change({ levels });
                    }}
                  />
                  <div className="keys-row">
                    <Key
                      size="compact"
                      aria-label={tr("Silenciar ") + tr(names[i])}
                      pressed={t.mute}
                      onClick={() => update(i, { mute: !t.mute })}
                    >
                      M
                    </Key>
                    <Key
                      size="compact"
                      aria-label={"Solo " + tr(names[i])}
                      pressed={t.solo}
                      onClick={() => update(i, { solo: !t.solo })}
                    >
                      S
                    </Key>
                  </div>
                </div>
              ))}
            </div>
          ),
        },
        ...(p.print
          ? []
          : [
              {
                id: "progression",
                short: tr("Progresión"),
                title: tr("PROGRESIÓN ·") + " " + g.chords.length + "/16",
                aside: (
                  <Key
                    size="compact"
                    icon={writing ? "stop" : "plus"}
                    pressed={writing}
                    disabled={g.chords.length >= 16}
                    onClick={() => {
                      target(null);
                      arm(!writing);
                    }}
                  >
                    {writing ? tr("Terminar") : tr("Capturar")}
                  </Key>
                ),
                body: (
                  <>
                    <Progression
                      className="progression-of"
                      label={tr("Acordes de la progresión")}
                      blocks={g.chords.map((c, i) => ({
                        id: String(i),
                        name: c.name,
                        aside: String(i + 1).padStart(2, "0"),
                        beats: 4,
                      }))}
                      chosen={replace === null ? null : String(replace)}
                      onChoose={(id) => {
                        arm(false);
                        if (id === null) return target(null);
                        audition(g.chords[+id]);
                        target(+id);
                      }}
                      onMove={(from, to) => {
                        const chords = g.chords.slice();
                        chords.splice(to, 0, ...chords.splice(from, 1));
                        save(chords);
                        target(null);
                      }}
                      onRemove={(id) => {
                        save(g.chords.filter((_, i) => i !== +id));
                        target(null);
                      }}
                      playing={beat}
                      room={16}
                      empty={tr("Pulsa Capturar y toca los acordes en orden.")}
                    />
                    <div className="keys-row">
                      <span className="says grow">
                        {replace !== null
                          ? tr("Elige otro acorde para el compás ") +
                            (replace + 1)
                          : writing
                            ? tr("Cada acorde añade un compás")
                            : tr("Selecciona un compás para cambiarlo")}
                      </span>
                      <Key
                        size="compact"
                        disabled={!g.chords.length}
                        onClick={() => {
                          save(
                            g.chords.filter(
                              (_, i) => i !== (replace ?? g.chords.length - 1),
                            ),
                          );
                          target(null);
                        }}
                      >
                        {tr("Quitar")}
                      </Key>
                    </div>
                    {g.take && (
                      <TakeStrip
                        player={player}
                        garden={g}
                        tick={tick}
                        change={change}
                      />
                    )}
                  </>
                ),
              },
            ]),
        {
          id: "track",
          short: tr("Pista"),
          title: tr(names[focus]).toUpperCase(),
          aside: (
            <div className="keys-row">
              {!p.print && taking}
              <Key
                size="compact"
                icon="roll"
                pressed={roll}
                onClick={() => showRoll(!roll)}
              >
                Piano roll
              </Key>
            </div>
          ),
          body: (
            <>
              {!p.print && (
                <div className="reels-row controls">
                  <Turn
                    label={tr("Modo de pista")}
                    options={modesFor(focus)}
                    value={track.mode}
                    width={88}
                    set={(mode) => update(focus, { mode })}
                  />
                  <Turn
                    label={tr("Pasos")}
                    options={sizes}
                    value={track.size}
                    write
                    begin={begin}
                    end={end}
                    set={(size) => update(focus, { size })}
                  />
                  <Turn
                    label={tr("Resolución")}
                    options={divisions}
                    value={track.division}
                    format={(d) => "1/" + 16 / d}
                    begin={begin}
                    end={end}
                    set={(division) => update(focus, { division })}
                  />
                  <Turn
                    label={tr("Dirección del patrón")}
                    options={turns}
                    value={track.direction ?? "→"}
                    set={(direction) => update(focus, { direction })}
                  />
                  <Turn
                    label={tr("Desplazamiento")}
                    options={range(1, track.size)}
                    value={((track.offset ?? 0) % track.size) + 1}
                    begin={begin}
                    end={end}
                    set={(at) => update(focus, { offset: at - 1 })}
                  />
                  <Turn
                    label="Swing"
                    options={swings}
                    value={track.swing ?? 0}
                    format={(n) => n + "%"}
                    begin={begin}
                    end={end}
                    set={(swing) => update(focus, { swing })}
                  />
                </div>
              )}
              {roll && (
                <RollEditor
                  key={focus}
                  p={p}
                  player={player}
                  change={change}
                  focus={focus}
                  tick={tick}
                />
              )}
              {!roll && !p.print && (
                <div className="sequenceCells" style={tone(focus)}>
                  {Array.from({ length: track.size }, (_, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-label={tr("Borrar paso ") + (i + 1)}
                      disabled={!track.cells[i]}
                      data-now={step === i || undefined}
                      onClick={() => {
                        const cells = { ...track.cells };
                        delete cells[i];
                        update(focus, { cells });
                      }}
                    >
                      {track.cells[i]
                        ?.map((h) =>
                          drums ? tr(instruments[drumKey(h.n)]) : note(h.n),
                        )
                        .join(" ") ?? "·"}
                    </button>
                  ))}
                </div>
              )}
              {!p.print && (
                <div className="keys-row">
                  <Key
                    size="compact"
                    disabled={!cells}
                    onClick={() => update(focus, { cells: {} })}
                  >
                    {tr("Borrar toma")}
                  </Key>
                </div>
              )}
            </>
          ),
        },
        {
          id: "keys",
          short: tr("Teclas"),
          title: tr("TECLAS") + " · " + tr(names[focus]).toUpperCase(),
          fixed: "foot",
          bare: true,
          aside: (
            <span className="says">
              {drums ? "Z X C V · A S D F" : "A W S E D F T G Y H U J K"}
            </span>
          ),
          body: (
            <div className="keyboard02" style={tone(focus)}>
              {drums ? (
                <Pads
                  key="drums"
                  label={tr("Pads de batería")}
                  columns={8}
                  pads={instruments.map((n, i) => ({ id: i, label: tr(n) }))}
                  computerKeys={!locked}
                  hits={hits}
                  onStrike={start}
                  onRelease={stop}
                />
              ) : (
                <Keys
                  key={focus}
                  label={tr("Teclado de ") + tr(names[focus])}
                  low={focus === 2 ? 36 : 48}
                  octaves={2}
                  scale={{ root: p.root, intervals: scales[p.scale] }}
                  computerKeys={!locked}
                  hits={hits}
                  onNoteOn={start}
                  onNoteOff={stop}
                />
              )}
              <Dial
                begin={begin}
                end={end}
                label="Máster"
                value={p.volume}
                size={56}
                set={(volume) => change({ volume })}
              />
            </div>
          ),
        },
      ]}
    />
  );
}
