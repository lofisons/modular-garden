import { TakeStrip } from "./TakeStrip";
import {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  type PointerEvent,
} from "react";
import { Knob } from "./components/lofisounds/react/Knob";
import { HarmonyPanel } from "./HarmonyPanel";
import { Monitor } from "./Monitor";
import { note, scales, type Patch } from "./engine";
import { capture, empty, pitches } from "./roots";
import type { Player } from "./player";
import { extensions, interpret, type Shape, type Color } from "./performance";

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
  p: Patch;
  player: Player;
  dark: boolean;
  tick: number;
  change: (edit: Partial<Patch>) => void;
};
export function Instrument({ p, player, dark, tick, change }: Props) {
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
  const [midi, connect] = useState<MIDIAccess>(),
    [message, status] = useState("MIDI");
  const [fixed, fix] = useState(true);
  const [octave, shift] = useState(0);
  const mounted = useRef(true);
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
    mounted.current = true;
    window.addEventListener("blur", reset);
    return () => {
      mounted.current = false;
      window.removeEventListener("blur", reset);
      player.perform();
    };
  }, []);
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (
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
  }, [base]);
  async function enable() {
    if (midi) {
      connect(undefined);
      status("MIDI");
      reset();
      return;
    }
    if (!navigator.requestMIDIAccess) {
      status("MIDI no disponible");
      return;
    }
    player.start();
    try {
      const access = await navigator.requestMIDIAccess();
      if (mounted.current) connect(access);
    } catch {
      status("Reintentar MIDI");
    }
  }
  useEffect(() => {
    if (!midi) return;
    const attached = new Set<MIDIInput>();
    function bind() {
      reset();
      for (const input of attached) input.onmidimessage = null;
      attached.clear();
      for (const input of midi!.inputs.values()) {
        if (input.state === "disconnected") continue;
        attached.add(input);
        input.onmidimessage = (e) => {
          const [cmd, n, v] = e.data ?? [];
          const id = input.id + "/" + (cmd & 15) + "/" + n;
          const op = cmd & 240;
          if (op === 144 && v > 0)
            down(id, Math.min(95, Math.max(24, n)), v / 127);
          else if (op === 128 || op === 144) up(id);
          else if (op === 176 && n === 64) sustain(v >= 64);
          else if (op === 176 && (n === 120 || n === 123)) reset();
        };
      }
      status(attached.size ? "MIDI · " + attached.size : "MIDI · esperando");
    }
    bind();
    midi.onstatechange = (e) => {
      if (
        e.port?.type === "input" &&
        (e.port.state === "disconnected" || !attached.has(e.port as MIDIInput))
      )
        bind();
    };
    return () => {
      midi.onstatechange = null;
      for (const input of attached) input.onmidimessage = null;
    };
  }, [midi]);
  return (
    <article className="roots instrument">
      <section className="livePanel">
        <div>
          <div className="caption">
            <b>01 / BLOOM</b>
            <span>ハーモニー</span>
          </div>
          <div className="choices">
            {(["Guía", "Nota"] as Shape[]).map((n) => (
              <button
                key={n}
                aria-pressed={type === n}
                onClick={() => setShape(n)}
              >
                {n}
              </button>
            ))}
            <button aria-pressed={fixed} onClick={() => fix(!fixed)}>
              {fixed ? "Fijar" : "Pulsar"}
            </button>
          </div>
          <div className="modifiers">
            {mods.map((n, i) => (
              <button
                key={n}
                aria-pressed={type === n || extra.includes(n as Color)}
                onPointerDown={(e) => {
                  if (!fixed) modifier(pointer(e), n);
                }}
                onLostPointerCapture={(e) => up("ptr" + e.pointerId)}
                onClick={(e) => {
                  if (fixed || !e.detail) pin(n);
                }}
              >
                <small>{shortcuts[i].toUpperCase()}</small>
                {n}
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
        <div>
          <div className="caption">
            <b>02 / FLORA</b>
            <span>{current ? "● LIVE" : "○ READY"}</span>
          </div>
          <div className="display">
            <Monitor player={player} dark={dark} />
          </div>
          <div className="readout" aria-live="polite">
            <strong>{chord?.name ?? "—"}</strong>
            <span>
              {chord?.notes.map(note).join(" · ")}
              {low !== undefined ? " / " + note(low) : ""}
            </span>
          </div>
        </div>
        <div>
          <div className="caption">
            <b>03 / VOCES</b>
            <span>ボイス</span>
          </div>
          <div className="mix">
            <Knob
              label="Voicing"
              value={rotation}
              min={-4}
              max={4}
              anchor={0}
              step={1}
              size={64}
              showValue
              onValueChange={rotate}
            />
            <Knob
              label="Oct. bajo"
              value={register}
              min={-1}
              max={1}
              anchor={0}
              step={1}
              size={52}
              showValue
              onValueChange={tune}
            />
          </div>
          <div className="choices">
            <button
              aria-pressed={bassEnabled}
              onClick={() =>
                garden.ensemble
                  ? change({
                      garden: {
                        ...garden,
                        tracks: garden.tracks.map((t, i) =>
                          i === 2
                            ? { ...t, mode: bassEnabled ? "Manual" : "Follow" }
                            : t,
                        ),
                      },
                    })
                  : setBass(!bass)
              }
            >
              Bajo
            </button>
            <button
              aria-pressed={hold}
              onClick={() => {
                if (!hold && !keys.length) setLast(undefined);
                latch(!hold);
              }}
            >
              Hold
            </button>
            <button onClick={reset}>Soltar</button>
          </div>
          <div className="choices">
            <button
              disabled={!chord && top === undefined}
              aria-pressed={top !== undefined}
              onClick={() =>
                lockTop(top === undefined ? chord?.notes.at(-1) : undefined)
              }
            >
              {top === undefined ? "Fijar agudo" : "Agudo " + note(top)}
            </button>
            <button
              disabled={low === undefined && pedalBass === undefined}
              aria-pressed={pedalBass !== undefined}
              onClick={() =>
                lockBass(pedalBass === undefined ? low : undefined)
              }
            >
              {pedalBass === undefined
                ? "Fijar bajo"
                : "Bajo " + note(pedalBass)}
            </button>
          </div>
          <div className="choices">
            <button aria-pressed={!!midi} onClick={enable}>
              {message}
            </button>
            <button
              disabled={!chord || garden.chords.length >= 16}
              onClick={() =>
                chord &&
                change({ garden: capture(garden, { ...chord, bass: low }) })
              }
            >
              Capturar {garden.chords.length}/16
            </button>
          </div>
        </div>
      </section>
      <section className="playBed">
        <div className="caption">
          <b>04 / KEYS</b>
          <span>
            OCT {octave + 3}{" "}
            <button disabled={octave <= -1} onClick={() => shift(octave - 1)}>
              −
            </button>{" "}
            <button disabled={octave >= 2} onClick={() => shift(octave + 1)}>
              ＋
            </button>
          </span>
        </div>
        <div className="liveKeys">
          {codes.map((code, i) => {
            const black = [1, 3, 6, 8, 10].includes(i);
            const left = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6, 7][i];
            return (
              <button
                key={code}
                className={black ? "black" : ""}
                style={{ left: left * 12.5 + "%" }}
                aria-pressed={current?.key === base + i}
                onPointerDown={(e) => down(pointer(e), base + i)}
                onLostPointerCapture={(e) => up("ptr" + e.pointerId)}
                onClick={(e) => {
                  if (!e.detail) {
                    down("assist", base + i);
                    setTimeout(() => up("assist"), 450);
                  }
                }}
              >
                <small>{"1234567890−=⌫"[i]}</small>
                {note(base + i)}
              </button>
            );
          })}
        </div>
        <p>
          Mantén una tecla · [ ] invierten el acorde · Esc suelta todo · Hold
          permite capturar con el ratón
        </p>
      </section>
      <TakeStrip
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
