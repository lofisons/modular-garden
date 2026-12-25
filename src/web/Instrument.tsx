import { tr } from "../language";
import { TakeStrip } from "./TakeStrip";
import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
} from "react";
import {
  ChordScreen,
  ChordTypes,
  Key,
  Keys,
  Segment,
  type Kind,
} from "../components/silk/react";
import { Dial, Page, useHits, VoicePick } from "./parts";
import { HarmonyPanel } from "./HarmonyPanel";
import { Monitor } from "./Monitor";
import { note, scales, type Patch } from "../engine";
import { capture, empty, pitches } from "../roots";
import type { Player } from "../player";
import { extensions, interpret, type Shape, type Color } from "../performance";

const shapes: Shape[] = ["Dim", "Min", "Maj", "Sus4"];
const mods = [...shapes, ...extensions];
const shortcuts = "qwerasdf";
/** What a key of Silk is called in the garden. */
const called: Record<Kind, Shape | Color> = {
  dim: "Dim",
  min: "Min",
  maj: "Maj",
  sus: "Sus4",
  "6": "6",
  M7: "M7",
  "7": "7",
  "9": "9",
};
const kinds = Object.keys(called) as Kind[];
const letters = "1234567890−=⌫";
const codes = [
  "Digit1",
  "Digit2",
  "Digit3",
  "Digit4",
  "Digit5",
  "Digit6",
  "Digit7",
  "Digit8",
  "Digit9",
  "Digit0",
  "Minus",
  "Equal",
  "Backspace",
];
type Press = { id: string; key: number; v: number };
type Props = {
  locked: boolean;
  recordDock: HTMLDivElement | null;
  p: Patch;
  player: Player;
  tick: number;
  change: (edit: Partial<Patch>) => void;
};
export function Instrument({
  recordDock,
  locked,
  p,
  player,
  tick,
  change,
}: Props) {
  const [shape, setShape] = useState<Shape>("Guía");
  const [colors, setColors] = useState<Color[]>([]);
  const [moment, setMoment] = useState<Record<string, string>>({});
  const [rotation, rotate] = useState(0),
    [register, tune] = useState(0),
    [bass, setBass] = useState(false);
  const [keys, setKeys] = useState<Press[]>([]),
    [last, setLast] = useState<Press>();
  const [hold, latch] = useState(false),
    [pedal, sustain] = useState(false);
  const [fixed, fix] = useState(true);
  const [octave, shift] = useState(0);

  const pressed = Object.values(moment);
  const type =
    pressed.findLast((n): n is Shape => shapes.includes(n as Shape)) ?? shape;
  const extra = extensions.filter(
    (n) => colors.includes(n) || pressed.includes(n),
  );
  useEffect(() => {
    if (keys.length) setLast(keys.at(-1));
    else if (!hold && !pedal) setLast(undefined);
  }, [hold, pedal, keys]);
  const current = keys.at(-1) ?? (hold || pedal ? last : undefined);
  const scale = scales[p.scale === "Pentatónica" ? "Menor" : p.scale];
  const [top, lockTop] = useState<number>();
  const [pedalBass, lockBass] = useState<number>();
  const chord =
    current && interpret(current.key, p.root, scale, type, extra, rotation);
  if (chord && top !== undefined) {
    const voices = chord.notes
      .filter((n) => n !== top)
      .map((n) => (n > top ? n - 12 * Math.ceil((n - top) / 12) : n));
    chord.notes = [...new Set([...voices, top])].sort((a, b) => a - b);
  }

  const garden = p.garden ?? empty();
  const bassEnabled = garden.ensemble
    ? garden.tracks[2].mode === "Follow"
    : bass;
  const low =
    chord && bassEnabled
      ? (pedalBass ?? 36 + chord.root + register * 12)
      : undefined;
  const base = 48 + 12 * octave;
  function down(id: string, key: number, v = 0.88) {
    const next = { id, key, v };
    setKeys((old) => [...old.filter((x) => x.id !== id), next]);
    setLast(next);
  }
  function up(id: string) {
    setKeys((old) => old.filter((x) => x.id !== id));
    setMoment((old) => {
      if (!(id in old)) return old;
      const next = { ...old };
      delete next[id];
      return next;
    });
  }
  function reset() {
    setKeys([]);
    setMoment({});
    setLast(undefined);
    sustain(false);
    latch(false);
    player.perform();
  }
  function modifier(id: string, name: string) {
    setMoment((old) => ({ ...old, [id]: name }));
  }
  function pin(n: string) {
    if (shapes.includes(n as Shape))
      setShape(shape === n ? "Guía" : (n as Shape));
    else
      setColors((old) =>
        old.includes(n as Color)
          ? old.filter((c) => c !== n)
          : [...old, n as Color],
      );
  }
  useLayoutEffect(() => {
    if (chord) player.perform(chord, low, current!.v, garden);
    else player.perform();
  }, [
    player,
    current,
    low,
    type,
    rotation,
    top,
    extra.join(),
    p.scale,
    p.root,
    p.timbres,
    garden.ensemble,
    garden.tracks.map((t) => t.mode).join(),
  ]);
  const running = tick >= 0;
  const listening = !!chord && !!garden.ensemble && !running;
  useEffect(() => {
    if (listening) return player.auditionClock();
  }, [listening, player]);
  useEffect(() => {
    if (!running) reset();
  }, [running]);
  useEffect(() => {
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("blur", reset);
      player.perform();
    };
  }, []);
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (
        locked ||
        !(e.target instanceof Element) ||
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        (e.target as HTMLElement).closest(
          "input,select,textarea,[contenteditable]",
        )
      )
        return;
      const i = codes.indexOf(e.code),
        m = shortcuts.indexOf(e.key.toLowerCase());
      if (e.key === "Escape") reset();
      else if (i >= 0) down(e.code, base + i);
      else if (m >= 0) modifier(e.code, mods[m]);
      else if (e.code === "BracketLeft" || e.code === "BracketRight")
        rotate((x) =>
          Math.min(4, Math.max(-4, x + (e.code === "BracketLeft" ? -1 : 1))),
        );
      else return;
      e.preventDefault();
    }
    function lift(e: KeyboardEvent) {
      up(e.code);
    }
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", lift);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", lift);
    };
  }, [base, locked]);
  const [click, metronome] = useState(player.metronome);
  useLayoutEffect(() => {
    player.input = {
      down: (id, n, v) => down(id, Math.min(95, Math.max(24, n)), v),
      up,
      reset,
      modifier: (id, name, on) => (on ? modifier(id, name) : up(id)),
      pedal: sustain,
      knob: (name, v) => {
        if (name === "Voicing") {
          if (v !== undefined) rotate(Math.round(v * 8) - 4);
          return (rotation + 4) / 8;
        }
        if (v !== undefined) tune(Math.round(v * 2) - 1);
        return (register + 1) / 2;
      },
      action: (name) => {
        if (name === "Soltar") reset();
        else latch((old) => !old);
      },
    };
    return () => {
      player.input = undefined;
    };
  });
  const lit = useHits(current ? [[current.key, current.v] as const] : []);
  const tonic =
    pitches[p.root] +
    " · " +
    tr(p.scale === "Pentatónica" ? "Menor" : p.scale);
  return (
    <Page
      name="bloom"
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
                name={chord?.name ?? "—"}
                idle={!chord}
                notes={[
                  ...(chord?.notes.map(note) ?? []),
                  ...(low !== undefined ? ["/ " + note(low)] : []),
                ]}
                top={
                  <>
                    <span>{tonic}</span>
                    <span>{current ? "● LIVE" : "○ READY"}</span>
                  </>
                }
              />
              <Monitor player={player} chord={chord} />
            </div>
          ),
        },
        {
          id: "types",
          short: tr("Acorde"),
          title: "BLOOM",
          aside: (
            <Key
              size="compact"
              pressed={fixed}
              title={tr("Fijar deja puesto el tipo. Pulsar lo quita al soltar.")}
              onClick={() => fix(!fixed)}
            >
              {fixed ? tr("Fijar") : tr("Pulsar")}
            </Key>
          ),
          body: (
            <>
              <Segment
                className="wide"
                label={tr("Base del acorde")}
                options={[
                  { value: "Guía", label: tr("Guía") },
                  { value: "Nota", label: tr("Nota") },
                  { value: "Tipo", label: tr("Tipo") },
                ]}
                value={type === "Guía" || type === "Nota" ? type : "Tipo"}
                onValueChange={(n) =>
                  setShape(
                    n === "Tipo"
                      ? shapes.includes(type)
                        ? type
                        : "Min"
                      : (n as Shape),
                  )
                }
              />
              <ChordTypes
                className="modifiers"
                label={tr("Tipo y extensiones")}
                disabled={locked}
                value={kinds.filter(
                  (k) =>
                    called[k] === type || extra.includes(called[k] as Color),
                )}
                letters={(k) =>
                  shortcuts[mods.indexOf(called[k])].toUpperCase()
                }
                onHold={(k, on) => {
                  if (!fixed) on ? modifier("hand" + k, called[k]) : up("hand" + k);
                  else if (on) pin(called[k]);
                }}
              />
              <p className="says">
                {type === "Guía"
                  ? tonic + tr(" · 7 según grado")
                  : tr("Q W E R · Tipo de acorde") +
                    " · " +
                    tr("A S D F · Extensiones")}
              </p>
            </>
          ),
        },
        {
          id: "voices",
          short: tr("Voces"),
          title: tr("VOCES"),
          aside: <VoicePick id={1} p={p} change={change} />,
          body: (
            <>
              <div className="dials">
                <Dial
                  begin={() => {}}
                  end={() => {}}
                  label="Voicing"
                  value={rotation}
                  lo={-4}
                  hi={4}
                  unit=""
                  size={64}
                  set={rotate}
                />
                <Dial
                  begin={() => {}}
                  end={() => {}}
                  label="Oct. bajo"
                  value={register}
                  lo={-1}
                  hi={1}
                  unit=""
                  size={64}
                  set={tune}
                />
              </div>
              <div className="keys-grid">
                <Key
                  pressed={bassEnabled}
                  onClick={() =>
                    garden.ensemble
                      ? change({
                          garden: {
                            ...garden,
                            tracks: garden.tracks.map((t, i) =>
                              i === 2
                                ? {
                                    ...t,
                                    mode: bassEnabled ? "Manual" : "Follow",
                                  }
                                : t,
                            ),
                          },
                        })
                      : setBass(!bass)
                  }
                >
                  {tr("Bajo")}
                </Key>
                <Key
                  title={tr("Pulso de referencia durante la reproducción")}
                  pressed={click}
                  onClick={() => {
                    player.metronome = !click;
                    metronome(!click);
                  }}
                >
                  Click
                </Key>
                <Key
                  disabled={!chord && top === undefined}
                  pressed={top !== undefined}
                  onClick={() =>
                    lockTop(top === undefined ? chord?.notes.at(-1) : undefined)
                  }
                >
                  {top === undefined
                    ? tr("Fijar agudo")
                    : tr("Agudo ") + note(top)}
                </Key>
                <Key
                  disabled={low === undefined && pedalBass === undefined}
                  pressed={pedalBass !== undefined}
                  onClick={() =>
                    lockBass(pedalBass === undefined ? low : undefined)
                  }
                >
                  {pedalBass === undefined
                    ? tr("Fijar bajo")
                    : tr("Bajo ") + note(pedalBass)}
                </Key>
              </div>
            </>
          ),
        },
        {
          id: "take",
          short: tr("Toma"),
          title: tr("TOMA"),
          body: (
            <TakeStrip
              recordDock={recordDock}
              player={player}
              garden={garden}
              tick={tick}
              change={change}
              reset={reset}
            />
          ),
        },
        {
          id: "shared",
          short: tr("Ensamble"),
          title: tr("ARMONÍA COMPARTIDA"),
          aside: (
            <Key
              size="compact"
              pressed={!!garden.ensemble}
              onClick={() =>
                change({ garden: { ...garden, ensemble: !garden.ensemble } })
              }
            >
              {garden.ensemble ? tr("● Ensamble") : tr("Conectar ensamble")}
            </Key>
          ),
          body: (
            <HarmonyPanel
              garden={garden}
              player={player}
              tick={tick}
              chord={chord}
              save={(garden) => change({ garden })}
            />
          ),
        },
        {
          id: "keys",
          short: tr("Teclas"),
          title: tr("TECLAS"),
          fixed: "foot",
          bare: true,
          aside: (
            <div className="keys-row">
              <Key
                size="compact"
                aria-label={tr("Bajar octava")}
                icon="minus"
                disabled={octave <= -1}
                onClick={() => shift(octave - 1)}
              />
              <span className="count">OCT {octave + 3}</span>
              <Key
                size="compact"
                aria-label={tr("Subir octava")}
                icon="plus"
                disabled={octave >= 2}
                onClick={() => shift(octave + 1)}
              />
              <Key
                size="compact"
                pressed={hold}
                title={tr("Desliza entre teclas · [ ] invierten el acorde · Esc suelta todo · Hold sostiene la última nota")}
                onClick={() => {
                  if (!hold && !keys.length) setLast(undefined);
                  latch(!hold);
                }}
              >
                Hold
              </Key>
              <Key size="compact" onClick={reset}>
                {tr("Soltar")}
              </Key>
              <Key
                size="compact"
                disabled={!chord || garden.chords.length >= 16}
                onClick={() =>
                  chord &&
                  change({ garden: capture(garden, { ...chord, bass: low }) })
                }
              >
                {tr("Capturar")} {garden.chords.length}/16
              </Key>
            </div>
          ),
          body: (
            <Keys
              className="live-keys"
              label={tr("Teclas de acordes")}
              low={base}
              octaves={1}
              disabled={locked}
              letters={(pitch) => letters[pitch - base]}
              scale={{ root: p.root, intervals: scales[p.scale] }}
              hits={lit}
              onNoteOn={(n, force) => down("hand" + n, n, 0.52 + 0.48 * force)}
              onNoteOff={(n) => up("hand" + n)}
            />
          ),
        },
      ]}
    />
  );
}
