import { VoicePick } from "../kit";
import { TakeStrip } from "./TakeStrip";
import { useState, useEffect, useLayoutEffect, type PointerEvent } from "react";
import { Button, Dial, Piano, Segment } from "./kinu/parts";
import { HarmonyPanel } from "./HarmonyPanel";
import { Monitor } from "./Monitor";
import { note, scales, type Patch } from "../engine";
import { capture, empty, pitches } from "../roots";
import type { Player } from "../player";
import { extensions, interpret, type Shape, type Color } from "../performance";

const shapes: Shape[] = ["Dim", "Min", "Maj", "Sus4"];
const mods = [...shapes, ...extensions];
const shortcuts = "qwerasdf";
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
  function pointer(e: PointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    return "ptr" + e.pointerId;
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
  return (
    <article className="roots instrument">
      <div className="playSurface">
        <section className="livePanel">
          <div className="ka-rack">
            <header className="ka-strip">
              <h2>Bloom</h2>
            </header>
            <div className="shapeRow">
              <div className="lf-row ka-segments">
                {(["Guía", "Nota"] as Shape[]).map((n) => (
                  <Segment
                    key={n}
                    aria-pressed={type === n}
                    onClick={() => setShape(n)}
                  >
                    {n}
                  </Segment>
                ))}
              </div>
              <Button
                aria-pressed={fixed}
                title={
                  fixed
                    ? "Los modificadores quedan puestos"
                    : "Los modificadores duran lo que los mantienes"
                }
                onClick={() => fix(!fixed)}
              >
                {fixed ? "Fijar" : "Pulsar"}
              </Button>
            </div>
            <div className="modifiers">
              {mods.map((n, i) => (
                <button
                  key={n}
                  type="button"
                  className="ka-pad"
                  data-kind={i < 4 ? "shape" : "color"}
                  aria-pressed={type === n || extra.includes(n as Color)}
                  onPointerDown={(e) => {
                    if (!fixed) modifier(pointer(e), n);
                  }}
                  onLostPointerCapture={(e) => up("ptr" + e.pointerId)}
                  onClick={(e) => {
                    if (fixed || !e.detail) pin(n);
                  }}
                >
                  <span>
                    <b>{n}</b>
                    <small>{shortcuts[i].toUpperCase()}</small>
                  </span>
                </button>
              ))}
            </div>
            <p>
              {type === "Guía"
                ? pitches[p.root] +
                  " · " +
                  (p.scale === "Pentatónica" ? "Menor" : p.scale) +
                  " · 7 según grado"
                : "Q W E R · Tipo de acorde"}
              <br />A S D F · Extensiones
            </p>
          </div>
          <div className="ka-rack">
            <header className="ka-strip">
              <h2>Flora</h2>
              <span className="lamp" data-lit={!!current}>
                {current ? "En vivo" : "Listo"}
              </span>
            </header>
            <div className="display">
              <Monitor player={player} />
            </div>
            <div className="readout" aria-live="polite">
              <strong>{chord?.name ?? "—"}</strong>
              <span>
                {chord?.notes.map(note).join(" · ")}
                {low !== undefined ? " / " + note(low) : ""}
              </span>
            </div>
          </div>
          <div className="ka-rack">
            <header className="ka-strip">
              <h2>Voces</h2>
              <VoicePick id={1} p={p} change={change} />
            </header>
            <div className="mix">
              <Dial
                label="Voicing"
                value={rotation}
                lo={-4}
                hi={4}
                unit=""
                size={86}
                set={rotate}
              />
              <Dial
                label="Oct. bajo"
                value={register}
                lo={-1}
                hi={1}
                unit=""
                size={70}
                set={tune}
              />
            </div>
            <div className="ka-group choices">
              <Button
                aria-pressed={bassEnabled}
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
                Bajo
              </Button>
              <Button
                aria-pressed={hold}
                onClick={() => {
                  if (!hold && !keys.length) setLast(undefined);
                  latch(!hold);
                }}
              >
                Hold
              </Button>
              <Button onClick={reset}>Soltar</Button>
            </div>
            <div className="ka-group choices">
              <Button
                disabled={!chord && top === undefined}
                aria-pressed={top !== undefined}
                onClick={() =>
                  lockTop(top === undefined ? chord?.notes.at(-1) : undefined)
                }
              >
                {top === undefined ? "Fijar agudo" : "Agudo " + note(top)}
              </Button>
              <Button
                disabled={low === undefined && pedalBass === undefined}
                aria-pressed={pedalBass !== undefined}
                onClick={() =>
                  lockBass(pedalBass === undefined ? low : undefined)
                }
              >
                {pedalBass === undefined
                  ? "Fijar bajo"
                  : "Bajo " + note(pedalBass)}
              </Button>
            </div>
            <div className="ka-group choices">
              <Button
                title="Pulso de referencia durante la reproducción"
                aria-pressed={click}
                onClick={() => {
                  player.metronome = !click;
                  metronome(!click);
                }}
              >
                Click
              </Button>
              <Button
                disabled={!chord || garden.chords.length >= 16}
                onClick={() =>
                  chord &&
                  change({ garden: capture(garden, { ...chord, bass: low }) })
                }
              >
                Capturar {garden.chords.length}/16
              </Button>
            </div>
          </div>
        </section>
        <section className="ka-rack playBed">
          <header className="ka-strip">
            <h2>Teclas</h2>
            <span className="octaves">
              Octava {octave + 3}
              <Button
                size="sm"
                aria-label="Bajar una octava"
                disabled={octave <= -1}
                onClick={() => shift(octave - 1)}
              >
                −
              </Button>
              <Button
                size="sm"
                aria-label="Subir una octava"
                disabled={octave >= 2}
                onClick={() => shift(octave + 1)}
              >
                ＋
              </Button>
            </span>
          </header>
          <Piano
            className="liveKeys"
            low={base}
            count={13}
            name={note}
            hint={(i) => "1234567890−=⌫"[i]}
            held={current ? [current.key] : []}
            onNoteOn={(n, v) => down("key" + n, n, v)}
            onNoteOff={(n) => up("key" + n)}
          />
          <p>
            Desliza entre teclas · [ ] invierten el acorde · Esc suelta todo ·
            Hold sostiene la última nota
          </p>
        </section>
      </div>
      <TakeStrip
        recordDock={recordDock}
        player={player}
        garden={garden}
        tick={tick}
        change={change}
        reset={reset}
      />
      <HarmonyPanel
        garden={garden}
        player={player}
        tick={tick}
        chord={chord}
        save={(garden) => change({ garden })}
      />
    </article>
  );
}
