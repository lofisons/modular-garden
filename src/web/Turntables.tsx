import { loadBank } from "../bank";
import { tr } from "../language";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  Crossfader,
  Disc as Record,
  Key,
  Picker,
  Segment,
  Sounds,
  View,
  Wave,
  type Cut,
  type Hand,
  type LiveValue,
  type Sound,
} from "../components/silk/react";
import {
  bpmOf,
  decks as empty,
  factoryDisc,
  listen,
  paceOf,
  readDisc,
  sideNames,
  toPad,
  toPads,
  work,
  type Disc,
  type Side,
  type Tool,
} from "../decks";
import { browse, discard, keep, take, type Sleeve } from "../crate";
import type { PanelProps } from "../kit";
import type { Player } from "../player";
import { kitFrom, type Clip } from "../rhythm";
import { Dial, Page, range, tone, Turn } from "./parts";

const beats = range(1, 256);
const hues = [0, 2];

/** Something that moves while it is looked at, read on every frame. */
function useMoving(read: () => number | null): LiveValue {
  const latest = useRef(read);
  latest.current = read;
  return useMemo(() => {
    const heard = new Set<() => void>();
    let value: number | null = null,
      frame = 0;
    const look = () => {
      frame = requestAnimationFrame(look);
      const next = latest.current();
      if (next === value) return;
      value = next;
      heard.forEach((f) => f());
    };
    return {
      getSnapshot: () => value,
      subscribe(f: () => void) {
        if (!heard.size) look();
        heard.add(f);
        return () => {
          heard.delete(f);
          if (!heard.size) cancelAnimationFrame(frame);
        };
      },
    };
  }, []);
}
/** Where a side is, in seconds. When it stops, it stays there. */
function usePlace(player: Player, i: number) {
  const last = useRef(0);
  return useMoving(
    () => (last.current = player.engine?.discs.now(i) ?? last.current),
  );
}
function useHand(player: Player, i: number, running: boolean): Hand {
  const now = useRef(running);
  now.current = running;
  return useMemo(() => {
    let held = false;
    return {
      get held() {
        return held;
      },
      grab() {
        held = true;
        player.start().discs.grab(i);
      },
      turn: (seconds, dt) => player.engine?.discs.turn(i, seconds, dt),
      free() {
        held = false;
        player.engine?.discs.free(i, now.current);
      },
    };
  }, [player, i]);
}

function Plate({
  i,
  side,
  bpm,
  player,
  running,
  chosen,
  choose,
  set,
  play,
  drop,
  begin,
  end,
}: {
  i: number;
  side: Side;
  bpm: number;
  player: Player;
  running: boolean;
  chosen: boolean;
  choose: () => void;
  set: (fields: Partial<Side>) => void;
  play: () => void;
  drop: (f: File) => void;
  begin: () => void;
  end: () => void;
}) {
  const now = usePlace(player, i),
    hand = useHand(player, i, running),
    disc = side.clip,
    gestures = { begin, end },
    name = tr("Plato") + " " + sideNames[i];
  return (
    <section
      className="plate-of"
      style={tone(hues[i])}
      aria-label={name}
      data-takes={sideNames[i]}
      data-chosen={chosen || undefined}
      data-turning={(side.on && running && !!disc) || undefined}
      onPointerDownCapture={choose}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const f = e.dataTransfer.files[0];
        if (!f) return;
        e.preventDefault();
        choose();
        drop(f);
      }}
    >
      <div className="plate-disc">
        <Record
          id={disc?.hash ?? "none"}
          title={disc?.name ?? tr("Sin disco")}
          artist={name}
          now={now}
          pace={1.8}
          hand={disc && hand}
        />
      </div>
      <div className="plate-side">
        <div className="keys-row">
          <Key
            icon={side.on ? "pause" : "play"}
            pressed={side.on}
            disabled={!disc}
            aria-label={(side.on ? tr("Frenar") : tr("Lanzar")) + " " + name}
            onClick={play}
          >
            {sideNames[i]}
          </Key>
          <Key
            size="compact"
            pressed={side.sync}
            title={tr("Sigue el tempo y el compás del jardín")}
            onClick={() =>
              set({
                sync: !side.sync,
                speed: Math.max(
                  25,
                  Math.min(200, Math.round(paceOf(side, bpm) * 100)),
                ),
              })
            }
          >
            {tr("A tiempo")}
          </Key>
        </div>
        <div className="dials">
          <Dial
            {...gestures}
            label="Nivel"
            value={side.level}
            home={80}
            set={(level) => set({ level })}
          />
          <Dial
            {...gestures}
            label="Filtro"
            value={side.tone}
            lo={-100}
            home={0}
            format={(v) =>
              v ? (v < 0 ? "− " : "+ ") + Math.abs(Math.round(v)) : "0"
            }
            set={(tone) => set({ tone })}
          />
          <Dial
            {...gestures}
            label="Eco"
            value={side.echo}
            home={0}
            set={(echo) => set({ echo })}
          />
          <Dial
            {...gestures}
            label="Velocidad"
            value={
              side.sync && disc
                ? Math.max(25, Math.min(200, paceOf(side, bpm) * 100))
                : side.speed
            }
            lo={25}
            hi={200}
            home={100}
            format={(v) => Math.round(v) + "%"}
            set={(speed) => set({ speed, sync: false })}
          />
        </div>
        <p className="says plate-says">
          {disc
            ? Math.round(bpmOf(disc)) +
              " BPM → " +
              Math.round(bpmOf(disc) * paceOf(side, bpm)) +
              " · " +
              disc.beats +
              " " +
              tr("pulsos", "beats")
            : tr("Elige uno en la caja o suelta aquí un audio.")}
        </p>
      </div>
    </section>
  );
}

function Editor({
  disc,
  place,
  save,
  begin,
  end,
}: {
  disc: Disc;
  place: LiveValue;
  save: (d: Disc) => void;
  begin: () => void;
  end: () => void;
}) {
  const data = useMemo(() => listen(disc).sides[0], [disc.pcm]);
  const view = useMemo(() => new View(data.length, 400), [data]);
  const at = useMemo<LiveValue>(
    () => ({
      getSnapshot() {
        const t = place.getSnapshot();
        return t === null ? null : t * disc.rate;
      },
      subscribe: place.subscribe,
    }),
    [place, disc.rate],
  );
  const cut = {
    from: Math.round(disc.from * disc.rate),
    to: Math.min(disc.n, Math.round(disc.to * disc.rate)),
    fadeIn: 0,
    fadeOut: 0,
  };
  return (
    <Wave
      className="no-fades"
      label={tr("Recortar audio")}
      data={data}
      rate={disc.rate}
      view={view}
      value={cut}
      now={at}
      height={92}
      onGestureStart={begin}
      onValueCommitted={end}
      onValueChange={(c: Cut) =>
        save({ ...disc, from: c.from / disc.rate, to: c.to / disc.rate })
      }
    />
  );
}

export function Turntables({
  p,
  player,
  change,
  tick,
  begin,
  end,
  say,
  toggle,
  openDrums,
}: PanelProps & { openDrums: () => void }) {
  const decks = p.decks ?? empty(),
    running = tick >= 0;
  const [chosen, choose] = useState(0),
    [picked, pick] = useState<string | null>(null),
    [crate, fill] = useState<Sleeve[]>([]),
    [hearing, listenTo] = useState<string | null>(null),
    [busy, wait] = useState(false),
    [pad, setPad] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const disc = decks.sides[chosen].clip;
  const place = usePlace(player, chosen);
  const heard = useMoving(() => player.engine?.discs.heard() ?? null);
  const look = () =>
    browse().then(fill, () => say(tr("No se pudo abrir la caja de audios.")));
  useEffect(() => {
    void look();
    return () => player.engine?.discs.hear();
  }, []);
  function set(i: number, fields: Partial<Side>) {
    const latest = player.patch.decks ?? empty();
    change({
      decks: {
        ...latest,
        mix: latest.mix ?? (fields.on ? "decks" : undefined),
        sides: latest.sides.map((s, j) => (j === i ? { ...s, ...fields } : s)),
      },
    });
  }
  const keys = { begin, end };
  function play(i: number) {
    const on = !decks.sides[i].on;
    set(i, { on });
    if (on && player.timer === undefined) toggle();
  }
  async function breakfast() {
    wait(true);
    try {
      await loadBank();
      const jam = empty();
      jam.mix = "decks";
      for (const [i, name] of ["Tostador", "Cafetera"].entries()) {
        const clip = factoryDisc(name);
        if (!clip) throw Error(name);
        jam.sides[i] = { ...jam.sides[i], on: true, clip };
      }
      hear(null);
      change({ bpm: 82, decks: jam });
      choose(1);
      if (player.timer === undefined) toggle();
      say(tr("A · Batería   B · Teclas → Corta B en 8 pads"));
    } catch {
      say(tr("No se pudo abrir la caja de audios."));
    } finally {
      wait(false);
    }
  }
  async function lay(id: string, i: number) {
    try {
      const clip = await take(id);
      hear(null);
      set(i, { clip });
      choose(i);
      say(clip.name + " · " + tr("Plato") + " " + sideNames[i]);
    } catch (e) {
      say(e instanceof Error ? e.message : tr("No se pudo abrir la caja de audios."));
    }
  }
  function hear(id: string | null) {
    if (!id) {
      player.engine?.discs.hear();
      listenTo(null);
      return;
    }
    void take(id).then(
      (d) => {
        listenTo(id);
        player.start().discs.hear(d, () =>
          listenTo((now) => (now === id ? null : now)),
        );
      },
      () => {},
    );
  }
  async function load(f: File, side?: number) {
    wait(true);
    say(tr("Leyendo…"));
    // Let the word be seen before the work begins.
    await new Promise((r) => setTimeout(r, 30));
    try {
      const clip = await readDisc(f, player.patch.bpm);
      const sides = (player.patch.decks ?? empty()).sides;
      const free = sides.findIndex((s) => !s.clip);
      const i =
        side ?? (free >= 0 ? free : sides[0].on && !sides[1].on ? 1 : 0);
      set(i, { clip });
      choose(i);
      say(
        clip.name + " · " + Math.round(bpmOf(clip)) + " BPM · " + sideNames[i],
      );
      await keep(clip).catch(() => {});
      await look();
      pick(clip.hash);
    } catch {
      say(
        tr("No pude abrir el audio. Prueba con un WAV, MP3, FLAC u OGG de hasta 60 MB."),
      );
    } finally {
      wait(false);
    }
  }
  function use(tool: Tool) {
    if (!disc) return;
    set(chosen, { clip: work(disc, tool) });
  }
  function slice() {
    if (!disc) return;
    const clips = toPads(disc);
    const kit = kitFrom([]);
    kit.size = 32;
    kit.rows.forEach((row, i) => {
      row.name = String(i + 1).padStart(2, "0");
      row.clip = clips[i];
    });
    change({
      kit,
      decks: {
        ...decks,
        mix: "pads",
        cross: 0,
        sides: decks.sides.map((s, i) => i === chosen ? { ...s, on: false } : s),
      },
    });
    openDrums();
    say(tr("Toca Z X C V · A S D F o graba los pads"));
  }
  function toRows(clips: Clip[], from: number) {
    const jam = decks.mix === "decks" || decks.mix === "pads";
    const kit = player.patch.kit ?? kitFrom(jam ? [] : player.patch.drums);
    change({
      ...(jam ? { decks: { ...decks, mix: "pads" as const } } : {}),
      kit: {
        ...kit,
        rows: kit.rows.map((r, i) =>
          clips[i - from] ? { ...r, clip: clips[i - from] } : r,
        ),
      },
    });
  }
  const list = useMemo<Sound[]>(
    () =>
      crate.map((s) => ({
        id: s.id,
        name: s.name,
        aside: [
          s.bpm + " BPM",
          s.key,
          s.mine ? tr("tuyo") : tr("de la casa"),
          s.seconds > 30 ? Math.round(s.seconds) + " s" : "",
        ]
          .filter(Boolean)
          .join(" · "),
        hue: s.mine ? 1 : 0,
        peaks: s.peaks,
      })),
    [crate],
  );
  const mine = crate.find((s) => s.id === picked)?.mine;
  const rows = (p.kit ?? kitFrom(p.drums)).rows;
  // The list takes the height that is left, in the page and on a phone.
  const box = useRef<HTMLDivElement>(null),
    [tall, grow] = useState(240);
  useLayoutEffect(() => {
    const n = box.current;
    if (!n) return;
    const o = new ResizeObserver(() => grow(Math.max(120, n.clientHeight)));
    o.observe(n);
    return () => o.disconnect();
  }, []);
  return (
    <Page
      name="plates"
      parts={[
        {
          id: "plates",
          short: tr("Platos"),
          title: tr("PLATOS"),
          aside: (
            <span className="says">
              {tr("Gira el disco con la mano para scratchear.")}
            </span>
          ),
          body: (
            <>
              <div className="keys-row jam-controls">
                <Key voice="primary" size="compact" disabled={busy} onClick={breakfast}>
                  {tr("Desayuno · 82 BPM")}
                </Key>
                <Segment
                  label={tr("Mezcla")}
                  options={[
                    { value: "decks", label: tr("Solo platos") },
                    { value: "pads", label: tr("+ Pads") },
                    { value: "garden", label: tr("+ Jardín") },
                  ]}
                  value={decks.mix ?? "garden"}
                  onValueChange={(mix) => change({ decks: { ...decks, mix: mix as typeof decks.mix } })}
                />
              </div>
              <div className="plates-of">
                {[0, 1].map((i) => (
                  <Plate
                    key={i}
                    i={i}
                    side={decks.sides[i]}
                    bpm={p.bpm}
                    player={player}
                    running={running}
                    chosen={chosen === i}
                    choose={() => choose(i)}
                    set={(fields) => set(i, fields)}
                    play={() => play(i)}
                    drop={(f) => void load(f, i)}
                    {...keys}
                  />
                ))}
                <div className="cross-of">
                  <span aria-hidden="true">A</span>
                  <Crossfader
                    label={tr("Crossfader")}
                    value={decks.cross / 2}
                    onGestureStart={begin}
                    onValueCommitted={end}
                    onValueChange={(v) => {
                      const latest = player.patch.decks ?? empty();
                      change({ decks: { ...latest, cross: Math.round(v * 2) } });
                    }}
                  />
                  <span aria-hidden="true">B</span>
                </div>
              </div>
            </>
          ),
        },
        {
          id: "crate",
          short: tr("Audios"),
          title: tr("CAJA DE AUDIOS"),
          aside: (
            <>
              <Key
                size="compact"
                icon="folder"
                disabled={busy}
                onClick={() => file.current?.click()}
              >
                {busy ? tr("Leyendo…") : tr("Cargar audio")}
              </Key>
              <input
                hidden
                type="file"
                ref={file}
                accept="audio/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void load(f);
                  e.target.value = "";
                }}
              />
            </>
          ),
          body: (
            <div className="crate-of">
              <div ref={box} className="crate-list">
                <Sounds
                  label={tr("Caja de audios")}
                  sounds={list}
                  chosen={picked}
                  onChoose={pick}
                  hearing={hearing}
                  onHear={hear}
                  now={heard}
                  onTake={(id, where) =>
                    void lay(id, Math.max(0, sideNames.indexOf(where)))
                  }
                  height={tall}
                  empty={tr("Abriendo la caja…")}
                />
              </div>
              <div className="keys-row">
                {[0, 1].map((i) => (
                  <Key
                    key={i}
                    size="compact"
                    disabled={!picked}
                    onClick={() => picked && void lay(picked, i)}
                  >
                    {tr("Al plato")} {sideNames[i]}
                  </Key>
                ))}
                {mine && (
                  <Key
                    size="compact"
                    voice="quiet"
                    icon="bin"
                    aria-label={tr("Sacar de la caja")}
                    title={tr("Sacar de la caja")}
                    onClick={() =>
                      picked &&
                      void discard(picked).then(() => {
                        pick(null);
                        return look();
                      })
                    }
                  />
                )}
              </div>
            </div>
          ),
        },
        {
          id: "editor",
          short: "Editor",
          title:
            "EDITOR" + (disc ? " · " + disc.name.slice(0, 24).toUpperCase() : ""),
          aside: (
            <Segment
              label={tr("Plato que se edita")}
              options={sideNames.map((n, i) => ({ value: String(i), label: n }))}
              value={String(chosen)}
              onValueChange={(v) => choose(Number(v))}
            />
          ),
          body: disc ? (
            <div
              className="stack"
              style={{ ...tone(hues[chosen]), gap: 12 } as CSSProperties}
            >
              <Editor
                key={chosen + disc.hash}
                disc={disc}
                place={place}
                save={(clip) => set(chosen, { clip })}
                {...keys}
              />
              <div className="keys-row">
                <Key size="compact" icon="cut" onClick={() => use("trim")}>
                  {tr("Recortar")}
                </Key>
                <Key size="compact" onClick={() => use("loud")}>
                  {tr("Normalizar")}
                </Key>
                <Key size="compact" onClick={() => use("reverse")}>
                  {tr("Al revés")}
                </Key>
                <Key size="compact" onClick={() => use("soft")}>
                  {tr("Suavizar orillas")}
                </Key>
              </div>
              <div className="reels-row">
                <Turn
                  label={tr("Pulsos")}
                  options={beats}
                  value={disc.beats}
                  write
                  width={74}
                  begin={begin}
                  end={end}
                  set={(beats) => set(chosen, { clip: { ...disc, beats } })}
                />
                <Key
                  size="compact"
                  disabled={disc.beats % 2 === 1}
                  title={tr("La mitad de pulsos", "Half the beats")}
                  onClick={() =>
                    set(chosen, { clip: { ...disc, beats: disc.beats / 2 } })
                  }
                >
                  ½
                </Key>
                <Key
                  size="compact"
                  disabled={disc.beats > 256}
                  title={tr("El doble de pulsos", "Twice the beats")}
                  onClick={() =>
                    set(chosen, { clip: { ...disc, beats: disc.beats * 2 } })
                  }
                >
                  ×2
                </Key>
                <Key
                  size="compact"
                  icon="grid"
                  title={tr("Reemplaza el kit y pausa este plato. Puedes deshacer.")}
                  onClick={slice}
                >
                  {tr("Cortar en 8 pads")}
                </Key>
                <Picker
                  label={tr("Pad de destino")}
                  legend={false}
                  value={String(pad)}
                  options={rows.map((r, i) => ({
                    value: String(i),
                    label: "Pad · " + tr(r.name),
                  }))}
                  onValueChange={(v) => setPad(Number(v))}
                />
                <Key
                  size="compact"
                  onClick={() => {
                    toRows([toPad(disc)], pad);
                    say(
                      tr("Guardado en el pad") + " · " + tr(rows[pad].name),
                    );
                  }}
                >
                  {tr("Al pad")}
                </Key>
                <Key
                  size="compact"
                  icon="save"
                  onClick={() =>
                    void keep(disc).then(
                      () => {
                        say(tr("Guardado en la caja."));
                        return look();
                      },
                      () => say(tr("No se pudo abrir la caja de audios.")),
                    )
                  }
                >
                  {tr("A la caja")}
                </Key>
              </div>
            </div>
          ) : (
            <p className="says">
              {tr("Pon un disco en este plato para recortarlo, darle la vuelta o repartirlo en los pads.")}
            </p>
          ),
        },
      ]}
    />
  );
}
