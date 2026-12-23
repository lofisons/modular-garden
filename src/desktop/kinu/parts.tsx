// Kinu's controls inside React. Each adapter mounts one Kinu factory, hands it
// a small desk of its own and releases it on unmount. The Garden keeps the
// only copy of every value: a desk never outlives, saves or replays anything.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type RefObject,
} from "react";
import {
  adsrEditor,
  createDesk,
  dial,
  fader,
  meter as kinuMeter,
  number,
  pad,
  piano,
  plane,
  quantize,
  readout,
  release,
  waveform,
  type Desk,
} from "@lofisons/kinu/audio";
import { peakColumn } from "@lofisons/kinu/audio/console";
import type { LevelSource } from "../../levels";

type Style = CSSProperties & Record<`--${string}`, string | number>;
export const tone = (name: string) => ({ "--tone": `var(--${name})` }) as Style;

export function Button({
  variant,
  size,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "outline";
  size?: "sm" | "lg";
}) {
  return (
    <button
      type="button"
      {...props}
      data-variant={variant === "primary" ? "contrast" : variant}
      data-size={size}
      className={
        "lf-button " +
        (props["aria-pressed"] === undefined ? "" : "ka-on ") +
        className
      }
    />
  );
}
/** One choice of a segmented group. */
export function Segment(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      data-variant="ghost"
      className="lf-button"
    />
  );
}

export type Gesture = { begin?: () => void; end?: () => void };
type Numeric = Gesture & {
  label: string;
  value: number;
  set: (n: number) => void;
  lo?: number;
  hi?: number;
  step?: number;
  unit?: string;
  log?: boolean;
  format?: (v: number) => string;
  home?: number;
};
const plain = (v: number) => String(Math.round(v * 100) / 100);
// "1.6 kHz" typed by hand. Anything else goes to Kinu's own reader.
const kilo = (text: string) => {
  const n = /^\s*([\d.,]+)\s*k/i.exec(text);
  return n ? Number(n[1].replace(",", ".")) * 1000 : null;
};
type Single = Desk<{ v: ReturnType<typeof number> }>;

/** Joins a one-number desk to the host. One gesture is one undo step. */
function follow(desk: Single, live: RefObject<Numeric>) {
  let open = false,
    sent = desk.read("v");
  const off = desk.subscribe((patch, meta) => {
    const v = patch.v!;
    if (meta.source === "host") {
      sent = v;
      return;
    }
    if (!open && v === sent) return;
    if (!open) {
      open = true;
      live.current.begin?.();
    }
    if (v !== sent) {
      sent = v;
      live.current.set(v);
    }
    if (meta.phase !== "move") {
      open = false;
      live.current.end?.();
    }
  });
  return () => {
    off();
    if (open) live.current.end?.();
  };
}
/** Wheel over the focused control. The page keeps scrolling everywhere else. */
function wheel(desk: Single, box: HTMLElement) {
  let gesture: ReturnType<Single["begin"]> = null,
    timer = 0;
  const stop = () => {
    clearTimeout(timer);
    gesture?.end(false);
    gesture = null;
  };
  const turn = (e: WheelEvent) => {
    const slider = box.querySelector("[role=slider]");
    if (!slider || document.activeElement !== slider || !e.deltaY) return;
    e.preventDefault();
    gesture ??= desk.begin("v");
    const d = desk.schema.v;
    gesture?.move(
      quantize(
        d,
        desk.read("v") - Math.sign(e.deltaY) * d.step * (e.shiftKey ? 10 : 1),
      ),
    );
    clearTimeout(timer);
    timer = window.setTimeout(stop, 260);
  };
  box.addEventListener("wheel", turn, { passive: false });
  return () => {
    box.removeEventListener("wheel", turn);
    stop();
  };
}
function useNumber(
  props: Numeric,
  build: (desk: Single, live: RefObject<Numeric>) => HTMLElement[],
  extra: unknown[] = [],
) {
  const host = useRef<HTMLDivElement>(null);
  const desk = useRef<Single>(null);
  const live = useRef(props);
  live.current = props;
  const { label, lo = 0, hi = 100, step = 1, unit = "%", log, home } = props;
  useLayoutEffect(() => {
    const box = host.current!;
    const spec = number(
      label,
      lo,
      lo,
      hi,
      step,
      unit.trim(),
      log ? "log" : "linear",
    );
    const start = quantize(spec, home ?? (lo < 0 ? 0 : live.current.value));
    const next = createDesk({ v: { ...spec, initial: start } });
    next.change(
      { v: quantize(spec, live.current.value) },
      { source: "host", record: false },
    );
    const parts = build(next, live);
    const leave = follow(next, live);
    const still = wheel(next, box);
    box.replaceChildren(...parts);
    desk.current = next;
    return () => {
      still();
      parts.forEach(release);
      leave();
      desk.current = null;
      box.replaceChildren();
    };
  }, [label, lo, hi, step, unit, log, home, ...extra]);
  useLayoutEffect(() => {
    const d = desk.current;
    if (!d) return;
    const v = quantize(d.schema.v, props.value);
    // Refused while a finger is on the control, which already holds this value.
    if (v !== d.read("v")) d.change({ v }, { source: "host", record: false });
  });
  return host;
}
export function Dial(
  props: Numeric & { size?: number; caption?: string; finish?: string },
) {
  const { size = 60, caption, finish = "plata", lo = 0, unit = "%" } = props;
  const host = useNumber(
    props,
    (desk, live) => [
      dial(desk, "v", {
        caption: caption ?? props.label,
        finish,
        origin: lo < 0 ? 0 : undefined,
        format: (v) => live.current.format?.(v) ?? plain(v) + unit,
        parse: kilo,
      }),
    ],
    [caption, finish],
  );
  return (
    <div
      ref={host}
      className="mgDial"
      data-mg={props.label}
      style={{ "--size": size + "px" } as Style}
    />
  );
}

/** The lever of a console strip: metal cap, printed scale and its peak. */
export function Lever(props: Numeric & { level: LevelSource }) {
  const lamp = useRef<ReturnType<typeof peakColumn>>(null);
  const host = useNumber(props, (desk) => {
    const control = fader(desk, "v", {
      caption: false,
      finish: "metal",
      format: (v) => v + "%",
    });
    const scale = document.createElement("div");
    scale.className = "km-scale";
    scale.ariaHidden = "true";
    for (const v of [100, 80, 60, 40, 20, 0]) {
      const mark = document.createElement("span");
      mark.textContent = String(v);
      mark.style.bottom = v + "%";
      scale.append(mark);
    }
    const columns = document.createElement("div");
    columns.className = "km-columns";
    lamp.current = peakColumn("Pico · " + props.label);
    columns.append(lamp.current);
    return [control, scale, columns];
  });
  const { level } = props;
  useEffect(() => {
    const read = () => {
      const db = level.getSnapshot().levels[0];
      if (db <= -60) lamp.current?.clear();
      else lamp.current?.update(10 ** (db / 20));
    };
    read();
    return level.subscribe(read);
  }, [level]);
  return <div ref={host} className="km-lever" data-mg={props.label} />;
}

/** Two upright bars for the output. */
export function StereoMeter({ source }: { source: LevelSource }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bars = ["izquierdo", "derecho"].map((side) =>
      kinuMeter("Máster " + side),
    );
    host.current!.replaceChildren(...bars);
    const read = () =>
      source.getSnapshot().levels.forEach((db, i) => bars[i]?.update(db));
    read();
    const off = source.subscribe(read);
    return () => {
      off();
      bars.forEach(release);
    };
  }, [source]);
  return <div ref={host} className="stereo" title="Izquierdo y derecho" />;
}

const typing = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest("input,select,textarea,[contenteditable]");
/** Letters of the computer keyboard, while nobody is writing in a field. */
function useLetters(
  letters: string,
  active: boolean,
  calls: RefObject<{ down: (i: number) => void; up: (i: number) => void }>,
) {
  useEffect(() => {
    if (!active) return;
    const held = new Set<number>();
    const lift = (i: number) => {
      if (held.delete(i)) calls.current.up(i);
    };
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || typing(e.target))
        return;
      const i = letters.indexOf(e.key.toLowerCase());
      if (e.key.length !== 1 || i < 0 || held.has(i)) return;
      held.add(i);
      calls.current.down(i);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key.length === 1) lift(letters.indexOf(e.key.toLowerCase()));
    };
    const all = () => [...held].forEach(lift);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", all);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", all);
      all();
    };
  }, [letters, active]);
}

export const pianoRow = "awsedftgyhujkolp;";
export function Piano({
  low,
  count = 25,
  name,
  hint,
  letters = pianoRow,
  held = [],
  marks = [],
  computerKeyboard = false,
  className = "",
  onNoteOn,
  onNoteOff,
}: {
  low: number;
  count?: number;
  name: (n: number) => string;
  /** Text above the name. The letter that plays the key by default. */
  hint?: (i: number) => string;
  letters?: string;
  held?: readonly number[];
  marks?: readonly number[];
  computerKeyboard?: boolean;
  className?: string;
  onNoteOn: (n: number, v: number) => void;
  onNoteOff: (n: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const keys = useRef<ReturnType<typeof piano>>(null);
  const live = useRef({ onNoteOn, onNoteOff, name });
  live.current = { onNoteOn, onNoteOff, name };
  // Several fingers and letters can hold one pitch.
  const voices = useRef(new Map<number, number>());
  const on = (n: number, v: number) => {
    const many = voices.current.get(n) ?? 0;
    voices.current.set(n, many + 1);
    if (!many) live.current.onNoteOn(n, v);
  };
  const off = (n: number) => {
    const many = (voices.current.get(n) ?? 0) - 1;
    if (many > 0) voices.current.set(n, many);
    else if (voices.current.delete(n)) live.current.onNoteOff(n);
  };
  useLayoutEffect(() => {
    const node = piano({
      base: low,
      count,
      label: "Teclado",
      name: (n) => live.current.name(n),
      hint: (n) => hint?.(n - low) ?? letters[n - low]?.toUpperCase() ?? "",
      // Kinu goes from 0.3 at the top of a key to 1 at its foot.
      on: (n, v) => on(n, Math.min(1, 0.36 + 0.64 * v)),
      off,
    });
    host.current!.replaceChildren(node);
    keys.current = node;
    return () => {
      release(node);
      node.remove();
      keys.current = null;
    };
  }, [low, count, letters]);
  const calls = useRef({ down: (_: number) => {}, up: (_: number) => {} });
  calls.current = {
    down: (i) => i < count && on(low + i, 0.85),
    up: (i) => i < count && off(low + i),
  };
  useLetters(letters, computerKeyboard, calls);
  useLayoutEffect(() => keys.current?.hold(held), [held.join(), low, count]);
  useLayoutEffect(() => keys.current?.mark(marks), [marks.join(), low, count]);
  return <div ref={host} className={"piano " + className} />;
}

export function Pads({
  names,
  tones,
  used,
  selected,
  lit,
  letters,
  computerKeyboard,
  onStrike,
}: {
  names: string[];
  tones: string[];
  used: boolean[];
  selected: number;
  lit: number[];
  letters: string;
  computerKeyboard: boolean;
  onStrike: (i: number, v: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const pads = useRef<HTMLButtonElement[]>([]);
  const strike = useRef(onStrike);
  strike.current = onStrike;
  useLayoutEffect(() => {
    const list = names.map((name, i) => {
      const node = pad(
        name,
        (v) => strike.current(i, Math.min(1, 0.27 + 0.73 * v)),
        letters[i].toUpperCase(),
      );
      node.style.setProperty("--tone", `var(--${tones[i]})`);
      // Pad 1 sits at the bottom left, over the Z.
      node.style.gridRow = String(i < 4 ? 2 : 1);
      node.style.gridColumn = String((i % 4) + 1);
      return node;
    });
    host.current!.replaceChildren(...list);
    pads.current = list;
    return () => list.forEach(release);
  }, []);
  const calls = useRef({ down: (_: number) => {}, up: (_: number) => {} });
  calls.current = {
    down(i) {
      pads.current[i]?.classList.add("is-down");
      onStrike(i, 0.85);
    },
    up: (i) => pads.current[i]?.classList.remove("is-down"),
  };
  useLetters(letters, computerKeyboard, calls);
  useLayoutEffect(() =>
    pads.current.forEach((node, i) => {
      node.ariaLabel =
        String(i + 1).padStart(2, "0") + (used[i] ? " · " : " ") + names[i];
      node.ariaPressed = String(selected === i);
      node.dataset.used = String(used[i]);
      node.classList.toggle("is-hit", lit.includes(i));
    }),
  );
  return (
    <div
      ref={host}
      className="pads"
      role="group"
      aria-label="Pads"
      data-mg="drum-pads"
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}

export type Env = {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
};
type Stage = keyof Env;
const stages: Stage[] = ["attack", "decay", "sustain", "release"];
// The engine squares each position. The curve uses the same travel, so 9 ms
// and 2 s are equally easy to reach, and the readouts speak in milliseconds.
const times: Record<Exclude<Stage, "sustain">, [number, number]> = {
  attack: [6, 950],
  decay: [10, 550],
  release: [50, 2300],
};
export function Envelope({
  value,
  set,
  begin,
  end,
}: Gesture & { value: Env; set: (env: Env) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ value, set, begin, end });
  live.current = { value, set, begin, end };
  const sync = useRef<() => void>(null);
  useLayoutEffect(() => {
    const stage = (label: string) => number(label, 0, 0, 100, 1, "%");
    const bend = (label: string) => number(label, 0, -100, 100, 1, "");
    const desk = createDesk({
      attack: stage("Ataque"),
      decay: stage("Caída"),
      sustain: stage("Sostén"),
      release: stage("Salida"),
      gate: number("Tecla", 215, 0, 320, 1, "%"),
      attackShape: bend("Curva de ataque"),
      decayShape: bend("Curva de caída"),
      releaseShape: bend("Curva de salida"),
    });
    const round = (k: Stage) =>
      quantize(desk.schema[k], live.current.value[k] * 100);
    sync.current = () => {
      const patch: Partial<Env> = {};
      for (const k of stages)
        if (round(k) !== desk.read(k)) patch[k] = round(k);
      if (Object.keys(patch).length)
        desk.change(patch, { source: "host", record: false });
    };
    sync.current();
    let open = false;
    const off = desk.subscribe((patch, meta) => {
      if (meta.source === "host") return;
      const next = { ...live.current.value };
      let moved = false;
      for (const k of stages)
        if (patch[k] !== undefined && patch[k] !== round(k)) {
          next[k] = patch[k] / 100;
          moved = true;
        }
      if (moved && !open) {
        open = true;
        live.current.begin?.();
      }
      if (moved) {
        live.current.value = next;
        live.current.set(next);
      }
      if (open && meta.phase !== "move") {
        open = false;
        live.current.end?.();
      }
    });
    const curve = adsrEditor(desk, {
      duration: 320,
      slopes: false,
      timing: false,
      axis: () => "",
    });
    const fields = document.createElement("div");
    fields.className = "envFields";
    for (const k of stages) {
      const label = document.createElement("label");
      const name = document.createElement("small");
      name.textContent = desk.schema[k].label;
      const law = k === "sustain" ? undefined : times[k];
      label.append(
        name,
        readout(desk, k, {
          format: (v) =>
            law
              ? Math.round(law[0] + law[1] * (v / 100) ** 2) + " ms"
              : v + "%",
          parse: (text) => {
            const n = parseFloat(text.replace(",", "."));
            if (!Number.isFinite(n)) return null;
            if (!law) return n;
            const ms = /\ds|\d\s+s/.test(text) ? n * 1000 : n;
            return 100 * Math.sqrt(Math.max(0, ms - law[0]) / law[1]);
          },
        }),
      );
      fields.append(label);
    }
    host.current!.replaceChildren(curve, fields);
    return () => {
      release(curve);
      release(fields);
      off();
      if (open) live.current.end?.();
    };
  }, []);
  useLayoutEffect(() => sync.current?.());
  return <div ref={host} className="env" />;
}

export type Spot = { x: number; y: number };
/** Cutoff and echo under one finger. The audio follows the preview. */
export function Plane({
  value,
  onMove,
  onDone,
}: {
  value: Spot;
  onMove: (v: Spot) => void;
  onDone: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ value, onMove, onDone });
  live.current = { value, onMove, onDone };
  const sync = useRef<() => void>(null);
  useLayoutEffect(() => {
    const desk = createDesk({
      x: number("Corte", 0, -3, 3, 0.1, "oct."),
      y: number("Eco", 0, -50, 50, 1, "%"),
    });
    let held = false,
      timer = 0;
    const out = (x: number, y: number) =>
      live.current.onMove({ x: 0.5 + x / 6, y: 0.5 + y / 100 });
    const node = plane(desk, "x", "y", {
      label: "Movimiento de corte y eco",
      preview: (x, y) => held && out(x, y),
    });
    sync.current = () => {
      if (held || timer) return;
      const { value } = live.current;
      const x = quantize(desk.schema.x, (value.x - 0.5) * 6),
        y = quantize(desk.schema.y, (value.y - 0.5) * 100);
      if (x !== desk.read("x") || y !== desk.read("y"))
        desk.change({ x, y }, { source: "host", record: false });
    };
    const settle = () => {
      clearTimeout(timer);
      timer = 0;
      live.current.onDone();
    };
    // The two sliders under the pad move the sound for as long as they move.
    const off = desk.subscribe((_, meta) => {
      if (meta.source === "host" || held) return;
      out(desk.read("x"), desk.read("y"));
      clearTimeout(timer);
      timer = window.setTimeout(settle, 420);
    });
    const start = (e: PointerEvent) => {
      if (e.button === 0 && e.target instanceof HTMLCanvasElement) held = true;
    };
    const stop = () => {
      if (!held) return;
      held = false;
      settle();
    };
    node.addEventListener("pointerdown", start, true);
    node.addEventListener("lostpointercapture", stop);
    host.current!.replaceChildren(node);
    return () => {
      release(node);
      off();
      if (held || timer) settle();
    };
  }, []);
  useLayoutEffect(() => sync.current?.());
  return <div ref={host} />;
}

/** A sample with its two cuts. */
export function Trimmer({
  samples,
  seconds,
  from,
  to,
  name,
  onMove,
  onDone,
}: {
  samples: Float32Array;
  seconds: number;
  from: number;
  to: number;
  name: string;
  onMove: (id: "from" | "to", at: number) => void;
  onDone: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const wave = waveform({ label: "Muestra", detail: true });
    wave.load({ channels: [samples], rate: samples.length / seconds });
    wave.querySelector(".ka-head")?.remove();
    host.current!.replaceChildren(wave);
    return () => release(wave);
  }, [samples]);
  const at = (v: number) => (100 * v) / seconds + "%";
  const drag = useRef<"from" | "to">(null);
  return (
    <div
      className="trimmer"
      role="group"
      aria-label="Recortar muestra"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const box = e.currentTarget.getBoundingClientRect();
        const t = ((e.clientX - box.left) / box.width) * seconds;
        drag.current =
          Math.abs(t - from) < Math.abs(t - to) || t < from ? "from" : "to";
        e.currentTarget.setPointerCapture(e.pointerId);
        onMove(drag.current, t);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const box = e.currentTarget.getBoundingClientRect();
        onMove(drag.current, ((e.clientX - box.left) / box.width) * seconds);
      }}
      onLostPointerCapture={() => {
        if (!drag.current) return;
        drag.current = null;
        onDone();
      }}
    >
      <div ref={host} />
      <span className="cut" style={{ width: at(from) }} />
      <span className="cut end" style={{ left: at(to) }} />
      {(["from", "to"] as const).map((id) => {
        const v = id === "from" ? from : to;
        return (
          <button
            key={id}
            type="button"
            role="slider"
            aria-label={
              id === "from" ? "Inicio de muestra" : "Final de muestra"
            }
            aria-valuemin={0}
            aria-valuemax={+seconds.toFixed(2)}
            aria-valuenow={+v.toFixed(2)}
            aria-valuetext={v.toFixed(2) + " s"}
            style={{ left: at(v) }}
            onKeyDown={(e) => {
              const d =
                e.key === "ArrowRight" || e.key === "ArrowUp"
                  ? 0.01
                  : e.key === "ArrowLeft" || e.key === "ArrowDown"
                    ? -0.01
                    : 0;
              if (!d) return;
              e.preventDefault();
              onMove(id, v + d * (e.shiftKey ? 10 : 1));
              onDone();
            }}
          />
        );
      })}
      <small>{name}</small>
      <small>
        {from.toFixed(2)} – {to.toFixed(2)} s
      </small>
    </div>
  );
}
