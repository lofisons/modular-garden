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
  type CSSProperties,
} from "react";
import { Button } from "../components/lofisounds/react/ui/keys";
import { Keys } from "../components/lofisounds/react/Keys";
import { Knob } from "../components/lofisounds/react/Knob";
import { Fader } from "../components/lofisounds/react/Fader";
import { Monitor } from "./Monitor";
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
import "./bloom.css";

type Props = {
  locked: boolean;
  p: Patch;
  player: Player;
  dark: boolean;
  tick: number;
  change: (edit: Partial<Patch>) => void;
  toggle: () => void;
  begin: () => void;
  end: () => void;
};
const roman = ["I", "II", "III", "IV", "V", "VI", "VII"];
const inks = ["orange", "sky", "pink", "green", "peach"];
export function GardenPanel({
  locked,
  p,
  player,
  dark,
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
    [tr("Movimiento"), movement, setMovement, 100],
    [tr("Apertura"), spread, setSpread, 3],
    [tr("Rasgueo"), strum, setStrum, 95],
  ] as const;
  return (
    <article className="roots">
      <div className="topgrid">
        <section className="harmony">
          <div className="caption">
            <b>01 / BLOOM</b>
            <span>{tr("HARMONY")}</span>
          </div>
          <div className="choices">
            {[tr("Guiado"), tr("Libre")].map((n, i) => (
              <button
                key={n}
                aria-pressed={free === !!i}
                onClick={() => setFree(!!i)}
              >
                {n}
              </button>
            ))}
          </div>
          {free ? (
            <div className="choices">
              {Object.keys(qualities).map((n) => (
                <button
                  key={n}
                  aria-pressed={n === kind}
                  onClick={() => setKind(n as Kind)}
                >
                  {n}
                </button>
              ))}
            </div>
          ) : (
            <p>
              {pitches[p.root]} ·{" "}
              {p.scale === "Pentatónica" ? tr("Menor para acordes") : tr(p.scale)} {tr("/ Toca un grado con 1–7")}
            </p>
          )}
          <div
            className="chordPads"
            style={{
              gridTemplateColumns: "repeat(" + (free ? 6 : 4) + ",1fr)",
            }}
          >
            {options.map((c, i) => (
              <button
                key={i}
                aria-pressed={current?.name === c.name}
                data-degree={i}
                onClick={() => hit(c)}
              >
                <small>{free ? pitches[i] : roman[i]}</small>
                {c.name}
              </button>
            ))}
            {!free && (
              <button
                className="rest"
                title={tr("Un compás sin acorde")}
                onClick={() => hit({ name: "—", notes: [], root: 0, strum: 0 })}
              >
                <small>{tr("PAUSA")}</small>—
              </button>
            )}
          </div>
          <div className="choices">
            {[
              "Triada",
              "6",
              "7",
              ...(free ? ["maj7"] : []),
              "9",
              "11",
              "13",
            ].map((n) => (
              <button
                key={n}
                aria-pressed={color === n}
                onClick={() => setColor(n)}
              >
                {tr(n)}
              </button>
            ))}
          </div>
          <div className="mix">
            {knobs.map(([label, value, set, max]) => (
              <Knob
                key={label}
                label={label}
                size={44}
                value={value}
                min={0}
                max={max}
                step={1}
                format={(v) =>
                  v + (max === 95 ? " ms" : max === 100 ? "%" : "")
                }
                showValue
                onValueChange={set}
              />
            ))}
          </div>
        </section>
        <section className="flower">
          <div className="caption">
            <b>02 / FLORA</b>
            <span>VECTOR · X/Y</span>
          </div>
          <div className="display">
            <Monitor player={player} dark={dark} />
            <span>{run ? "● " + (Math.floor(tick / 16) + 1) : "○ READY"}</span>
            <span>MG–02</span>
          </div>
          <div className="readout">
            <strong>{current?.name}</strong>
            <span>{current?.notes.map((n) => spell(note(n))).join(" · ")}</span>
          </div>
        </section>
        <section className="mixer">
          <div className="caption">
            <b>03 / ROOTS</b>
            <span>LEVEL · PAN</span>
          </div>
          <div className="strips">
            {g.tracks.map((t, i) => (
              <div
                key={i}
                style={{ "--tone": "var(--" + inks[i] + ")" } as CSSProperties}
              >
                <button aria-pressed={focus === i} onClick={() => choose(i)}>
                  {tr(names[i])}
                </button>
                <Knob
                  {...gesture}
                  label={"Pan " + tr(names[i])}
                  size={31}
                  min={-100}
                  max={100}
                  step={1}
                  value={t.pan}
                  onValueChange={(pan) => update(i, { pan })}
                />
                <Fader
                  {...gesture}
                  label={tr("Nivel ") + tr(names[i])}
                  orientation="vertical"
                  length="fill"
                  level={levels[i]}
                  value={p.levels[i] ?? 46}
                  min={0}
                  max={100}
                  step={1}
                  showValue
                  format={(v) => v + "%"}
                  onValueChange={(v) => {
                    const levels = p.levels.slice();
                    levels[i] = v;
                    change({ levels });
                  }}
                />
                <div className="choices">
                  <button
                    aria-label={tr("Silenciar ") + tr(names[i])}
                    aria-pressed={t.mute}
                    onClick={() => update(i, { mute: !t.mute })}
                  >
                    M
                  </button>
                  <button
                    aria-label={"Solo " + tr(names[i])}
                    aria-pressed={t.solo}
                    onClick={() => update(i, { solo: !t.solo })}
                  >
                    S
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
      {!p.print && (
        <>
          <TakeStrip player={player} garden={g} tick={tick} change={change} />
          <section className="progression">
            <div className="caption">
              <b>{tr("04 / PROGRESIÓN ·")} {g.chords.length}/16</b>
              <span>
                {replace !== null
                  ? tr("Elige otro acorde para el compás ") + (replace + 1)
                  : writing
                    ? tr("Cada acorde añade un compás")
                    : tr("Selecciona un compás para cambiarlo")}
              </span>
            </div>
            <div className="sequence">
              <Button
                aria-pressed={writing}
                disabled={g.chords.length >= 16}
                onClick={() => {
                  target(null);
                  arm(!writing);
                }}
              >
                {writing ? tr("■ Terminar") : tr("+ Capturar")}
              </Button>
              <div className="slots">
                {Array.from(
                  { length: Math.max(g.chords.length, 4) },
                  (_, i) => {
                    const c = g.chords[i];
                    return (
                      <button
                        key={i}
                        disabled={!c}
                        aria-pressed={replace === i}
                        className={
                          run &&
                          !g.useTake &&
                          Math.floor(tick / 16) % g.chords.length === i
                            ? "now"
                            : ""
                        }
                        onClick={() => {
                          audition(c);
                          target(replace === i ? null : i);
                          arm(false);
                        }}
                      >
                        <small>{String(i + 1).padStart(2, "0")}</small>
                        {c?.name ?? "·"}
                      </button>
                    );
                  },
                )}
              </div>
              <Button
                disabled={!g.chords.length}
                onClick={() => {
                  change({
                    garden: {
                      ...g,
                      chords: g.chords.filter(
                        (_, i) => i !== (replace ?? g.chords.length - 1),
                      ),
                    },
                  });
                  target(null);
                }}
              >
                {tr("Quitar")}
              </Button>
            </div>
          </section>
        </>
      )}
      <section className="keys02">
        <div className="controls">
          <b>05 / {tr(names[focus]).toUpperCase()}</b>
          <Button aria-pressed={roll} onClick={() => showRoll(!roll)}>
            Piano roll
          </Button>
          {!p.print && (
            <>
              <select
                aria-label={tr("Modo de pista")}
                value={track.mode}
                onChange={(e) =>
                  update(focus, { mode: e.target.value as Track["mode"] })
                }
              >
                {modesFor(focus).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <label>
                {tr("Pasos")}
                <select
                  value={track.size}
                  onChange={(e) => update(focus, { size: +e.target.value })}
                >
                  {Array.from({ length: 64 }, (_, i) => (
                    <option key={i}>{i + 1}</option>
                  ))}
                </select>
              </label>
              <select
                aria-label={tr("Resolución")}
                value={track.division}
                onChange={(e) => update(focus, { division: +e.target.value })}
              >
                {[1, 2, 4, 8].map((d) => (
                  <option value={d} key={d}>
                    1/{16 / d}
                  </option>
                ))}
              </select>
              <label>
                {tr("Giro")}
                <select
                  aria-label={tr("Dirección del patrón")}
                  value={track.direction ?? "→"}
                  onChange={(e) =>
                    update(focus, {
                      direction: e.target.value as Track["direction"],
                    })
                  }
                >
                  {["→", "←", "↔"].map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
              <label>
                {tr("Inicio")}
                <select
                  aria-label={tr("Desplazamiento")}
                  value={(track.offset ?? 0) % track.size}
                  onChange={(e) => update(focus, { offset: +e.target.value })}
                >
                  {Array.from({ length: track.size }, (_, i) => (
                    <option key={i} value={i}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Swing
                <select
                  value={track.swing ?? 0}
                  onChange={(e) => update(focus, { swing: +e.target.value })}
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
                  if (rec) {
                    for (const n of [...pressed.current.keys()]) stop(n);
                  }
                  if (!run) toggle();
                  record(!rec);
                }}
              >
                {rec ? tr("■ Fin de toma") : tr("● Grabar teclas")}
              </Button>
              <Button
                disabled={!Object.keys(track.cells).length}
                onClick={() => update(focus, { cells: {} })}
              >
                {tr("Borrar toma")}
              </Button>
            </>
          )}
          <span>
            {focus === 3
              ? "A W S E D F T G · 8 pads"
              : "A W S E D F T G Y H U J K"}
          </span>
        </div>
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
          <div className="sequenceCells">
            {Array.from({ length: track.size }, (_, i) => (
              <button
                key={i}
                aria-label={tr("Borrar paso ") + (i + 1)}
                disabled={!track.cells[i]}
                className={step === i ? "now" : ""}
                onClick={() => {
                  const cells = { ...track.cells };
                  delete cells[i];
                  update(focus, { cells });
                }}
              >
                {track.cells[i]
                  ?.map((h) =>
                    focus === 3 ? tr(instruments[drumKey(h.n)]) : note(h.n),
                  )
                  .join(" ") ?? "·"}
              </button>
            ))}
          </div>
        )}
        <div className="keyboard02">
          <Knob
            {...gesture}
            label="Tempo"
            value={p.bpm}
            min={48}
            max={180}
            step={1}
            size={49}
            showValue
            format={(v) => v + " BPM"}
            onValueChange={(bpm) => change({ bpm })}
          />
          <Keys
            key={focus}
            low={focus === 2 ? 36 : 48}
            octaves={2}
            high={focus === 3 ? 55 : undefined}
            names={focus === 3 ? (n) => tr(instruments[n % 8]) : undefined}
            scale={
              focus === 3
                ? undefined
                : { root: p.root, intervals: scales[p.scale] }
            }
            computerKeyboard={!locked}
            held={
              run
                ? player
                    .sounding()
                    .filter((e) => e.id === focus)
                    .map((e) => (focus === 3 ? 48 + e.n : e.n))
                : preview && focus === 1
                  ? last?.notes
                  : (track.cells[step]?.map((h) => h.n) ??
                    (focus === 1 && track.mode === "Follow" ? live?.notes : []))
            }
            onNoteOn={start}
            onNoteOff={stop}
          />
          <Knob
            {...gesture}
            label={tr("Máster")}
            value={p.volume}
            min={0}
            max={100}
            step={1}
            size={49}
            showValue
            format={(v) => v + "%"}
            onValueChange={(volume) => change({ volume })}
          />
        </div>
      </section>
    </article>
  );
}
