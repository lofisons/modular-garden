import { language, tr } from "../language";
import { useEffect, useState, useRef, type ChangeEvent } from "react";
import {
  ask,
  Asking,
  Check,
  Key,
  Picker,
  Scenes,
  Segment,
  TextField,
} from "../components/silk/react";
import { list, Page, range, tone, Turn, useLive, type Part } from "./parts";
import {
  release,
  encode,
  decode,
  duration,
  initial,
  lengthOf,
  totalBars,
  sceneLimit,
  titleOf,
  type Book,
  type Scene,
} from "../project";
import {
  download,
  listBooks,
  loadBook,
  previousKey,
  onLibraryChange,
  putBook,
  removeBook,
  readBook,
  shareURL,
  type Entry,
} from "../files";
import { exportMusic, type Output } from "../bounce";
import { names } from "../roots";
import { note, type Patch } from "../music";

import type { PanelProps } from "../kit";
import { examples } from "../examples";
import { Carols } from "../Christmas";

type Props = PanelProps & {
  book: Book;
  edit: (values: Partial<Book>) => void;
  festive: () => void;
  open: (book: Book) => void;
  cue: (i: number, division: number) => void;
  queued: number;
  arrange: () => void;
  scene: number;
  bars: number;
  setBars: (n: number) => void;
};
const error = (e: unknown) =>
  e instanceof Error ? e.message : tr("No se pudo completar la operación.");
const time = (seconds: number) =>
  Math.floor(seconds / 60) +
  ":" +
  String(Math.floor(seconds % 60)).padStart(2, "0");
const lengths = range(1, 32);
const times = range(1, 8);
const lasts = list(1, 2, 4, 8, 16, 32);

function Library({ book, open, festive, edit, say }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [link, display] = useState("");
  const [issue, report] = useState("");
  const refresh = () =>
    listBooks()
      .then(setEntries)
      .catch(() =>
        report(tr("Tu navegador no permite biblioteca local. Usa .garden.")),
      );
  useEffect(() => {
    void refresh();
    return onLibraryChange(refresh);
  }, []);
  useEffect(() => {
    display("");
  }, [book]);
  async function read(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    try {
      const seed = await readBook(file);
      report("");
      open(seed);
    } catch {
      report(tr("Archivo inválido o incompatible. Se conserva la sesión actual."));
    }
  }
  async function share() {
    try {
      const url = await shareURL(book);
      display(url);
      report("");
      try {
        await navigator.clipboard.writeText(url);
        say(tr("Enlace copiado. Quien lo abra podrá tocar una copia."));
      } catch {
        report(tr("Copia el enlace del campo inferior."));
      }
    } catch (e) {
      report(error(e));
    }
  }
  return (
    <>
      <div className="keys-row">
        <TextField
          className="grow"
          label={tr("Nombre")}
          value={book.title}
          maxLength={64}
          onValueChange={(title) => edit({ title })}
        />
        <Key
          voice="primary"
          icon="save"
          onClick={async () => {
            try {
              await putBook(book);
              report("");
              say(tr("Copia guardada en este navegador."));
            } catch {
              report(
                tr("No se pudo guardar localmente. Descarga el archivo .garden."),
              );
            }
          }}
        >
          {tr("Guardar copia")}
        </Key>
      </div>
      <div className="keys-row">
        <Key
          size="compact"
          onClick={() => {
            try {
              download(
                new Blob([encode(book)], { type: "application/json" }),
                titleOf(book.title) + ".garden",
              );
              report("");
            } catch (e) {
              report(error(e));
            }
          }}
        >
          ↓ .garden
        </Key>
        <Key
          size="compact"
          icon="folder"
          onClick={() => input.current?.click()}
        >
          {tr("Abrir archivo")}
        </Key>
        <input
          ref={input}
          type="file"
          hidden
          aria-label={tr("Abrir .garden")}
          accept=".garden,.json"
          onChange={read}
        />
        {location.protocol !== "file:" && (
          <Key size="compact" icon="link" onClick={share}>
            {tr("Copiar enlace")}
          </Key>
        )}
        <Key size="compact" icon="plus" onClick={() => open(initial())}>
          {tr("Nueva")}
        </Key>
      </div>
      {link && (
        <input
          className="slot-of shareLink"
          value={link}
          readOnly
          onFocus={(e) => e.target.select()}
          aria-label={tr("Enlace de la semilla")}
        />
      )}
      {issue && <p role="alert">{issue}</p>}
      <div className="keys-row">
        <b className="legend">{tr("Prueba")}</b>
        {examples.map((example, i) => (
          <Key size="compact" key={i} onClick={() => open(example)}>
            {example.title}
          </Key>
        ))}
      </div>
      <p className="says">{tr("Abrir una copia se puede deshacer.")}</p>
      <Carols open={open} festive={festive} />
      {entries.length > 0 && (
        <details>
          <summary>
            {tr("Biblioteca de este navegador ·")} {entries.length}
          </summary>
          {entries.map((e) => (
            <div key={e.id} className="saved-of">
              <span className="grow">
                <b>
                  {e.id === previousKey && tr("Sesión anterior · ")}
                  {e.title || tr("Sin título")}
                </b>
                <small className="says">
                  {new Date(e.date).toLocaleString(
                    language() === "en" ? "en-US" : "es-MX",
                  )}
                </small>
              </span>
              <Key
                size="compact"
                onClick={async () => {
                  try {
                    open(await loadBook(e.id));
                  } catch {
                    report(tr("Esta copia no se puede leer."));
                  }
                }}
              >
                {e.id === previousKey
                  ? tr("Volver a la anterior")
                  : tr("Abrir copia")}
              </Key>
              <Key
                size="compact"
                voice="quiet"
                icon="bin"
                aria-label={tr("Borrar copia")}
                title={tr("Borrar copia")}
                onClick={async () => {
                  const sure = await ask({
                    title: tr("Borrar copia"),
                    note:
                      (e.title || tr("Sin título")) +
                      tr(" se borra de este navegador. No se puede deshacer."),
                    yes: tr("Confirmar borrar"),
                    danger: true,
                  });
                  if (!sure) return;
                  try {
                    await removeBook(e.id);
                  } catch {
                    report(tr("No se pudo borrar la copia."));
                  }
                }}
              />
            </div>
          ))}
        </details>
      )}
    </>
  );
}

const quanta = list(4, 16, 64);
function Arranger({
  book,
  edit,
  scene,
  queued,
  cue,
  arrange,
  tick,
  p,
  begin,
  end,
}: Props) {
  const { scenes } = book,
    [q, quant] = useState(16);
  function update(i: number, partial: Partial<Scene>) {
    edit({
      scenes: scenes.map((s, j) => (i === j ? { ...s, ...partial } : s)),
    });
  }
  const on = scene >= 0;
  const now = scenes[scene];
  const done = useLive(
    now && tick >= 0
      ? (tick % (now.bars * now.repeats * 16)) / (now.bars * now.repeats * 16)
      : null,
  );
  const wait = useLive(queued >= 0 && tick >= 0 ? (tick % q) / q : null);
  return (
    <>
      <div className="keys-row">
        <Key
          voice="primary"
          icon={on ? "stop" : "play"}
          disabled={!scenes.length}
          onClick={arrange}
        >
          {on ? tr("Detener canción") : tr("Tocar canción")}
        </Key>
        <Key
          icon="plus"
          disabled={scenes.length >= sceneLimit || on}
          onClick={() =>
            edit({
              scenes: [
                ...scenes,
                {
                  patch: p,
                  title: tr("Escena ") + (scenes.length + 1),
                  bars: lengthOf(p),
                  repeats: 1,
                },
              ],
            })
          }
        >
          {tr("Guardar escena")}
        </Key>
        <Key
          icon="loop"
          disabled={on}
          pressed={book.repeat}
          onClick={() => edit({ repeat: !book.repeat })}
        >
          {tr("Repetir canción")}
        </Key>
        <Turn
          label={tr("Cambio de escena")}
          options={quanta}
          value={q}
          format={(n) =>
            n === 4
              ? tr("Pulso", "Beat")
              : n === 16
                ? tr("Compás")
                : tr("4 compases")
          }
          width={104}
          set={quant}
        />
      </div>
      {scenes.length > 0 && (
        <div className="songRail" inert={on}>
          <Scenes
            label={tr("Escenas en orden")}
            scenes={scenes.map((s, i) => ({
              id: String(i),
              name: s.title,
              bars: s.bars,
              times: s.repeats,
              hue: i % 8,
            }))}
            playing={on ? String(scene) : null}
            queued={queued >= 0 ? String(queued) : null}
            now={done}
            wait={wait}
            onCue={(id) => cue(+id, q)}
            onMove={(from, to) => {
              const next = scenes.slice();
              next.splice(to, 0, ...next.splice(from, 1));
              edit({ scenes: next });
            }}
            onGestureStart={begin}
            onTimes={(id, repeats, last) => {
              update(+id, { repeats });
              if (last) end();
            }}
            onRemove={(id) =>
              edit({ scenes: scenes.filter((_, j) => j !== +id) })
            }
          />
        </div>
      )}
      <p className="says">
        {on
          ? tr("En reproducción · edita la escena al detener.")
          : scenes.length
            ? tr("Toca una escena para lanzarla. Arrástrala para cambiar el orden o tira de su orilla para repetirla.")
            : tr("Cada escena conserva su sonido, tempo, notas y mezcla.")}
      </p>
      {scenes.map((s, i) => (
        <div
          className="sceneLine"
          key={i}
          style={tone(i)}
          data-current={scene === i || undefined}
        >
          <b className="count">{String(i + 1).padStart(2, "0")}</b>
          <TextField
            className="grow"
            disabled={on}
            maxLength={48}
            legend={false}
            label={tr("Nombre de escena ") + (i + 1)}
            value={s.title}
            onValueChange={(title) => update(i, { title })}
          />
          <Turn
            disabled={on}
            label={tr("Compases de escena ") + (i + 1)}
            options={lengths}
            value={s.bars}
            begin={begin}
            end={end}
            set={(bars) => update(i, { bars })}
          />
          <Turn
            disabled={on}
            label={tr("Repeticiones ") + (i + 1)}
            options={times}
            value={s.repeats}
            format={(n) => "×" + n}
            begin={begin}
            end={end}
            set={(repeats) => update(i, { repeats })}
          />
          <span className="says">{s.patch.bpm} BPM</span>
          <div className="keys-row">
            <Key size="compact" disabled={on} onClick={() => cue(i, q)}>
              {queued === i
                ? tr("Cancelar cambio")
                : tick >= 0
                  ? tr("Lanzar")
                  : tr("Recuperar")}
            </Key>
            <Key
              size="compact"
              title={tr("Sustituye el sonido guardado por la versión que estás tocando")}
              disabled={on}
              onClick={() => update(i, { patch: p })}
            >
              {tr("Actualizar")}
            </Key>
            <Key
              size="compact"
              voice="quiet"
              icon="close"
              disabled={on}
              aria-label={tr("Quitar ") + s.title}
              onClick={() => edit({ scenes: scenes.filter((_, j) => j !== i) })}
            />
          </div>
        </div>
      ))}
    </>
  );
}

function Harvest({
  player,
  book,
  edit,
  say,
}: Pick<Props, "player" | "book" | "edit" | "say">) {
  const [length, set] = useState(8);
  const [aligned, align] = useState(false);
  const [missing, report] = useState(0);
  const [, refresh] = useState(0);
  useEffect(() => {
    const id = setInterval(() => refresh((tick) => tick + 1), 400);
    return () => clearInterval(id);
  }, []);
  const seconds = Math.floor(player.memory.seconds);
  const cut = aligned
    ? player.memory.lastBars(length, player.ctx?.currentTime)
    : undefined;
  const audioReady = aligned
    ? !!cut && player.memory.canHear(cut)
    : player.memory.seconds > 0;
  const p = book.patch;
  function take() {
    try {
      const print = player.memory.print(
        length,
        p.bpm,
        player.ctx?.currentTime,
        cut,
      );
      if (!print) {
        say(tr("Todavía no hay notas para cosechar."));
        return;
      }
      const next = { ...p, print };
      decode(encode(initial(next)));
      edit({ patch: next });
      say(tr("Notas recuperadas. Reproduce desde el inicio para escuchar."));
    } catch (e) {
      say(error(e));
    }
  }
  return (
    <>
      <div className="reels-row">
        <Turn
          label={tr("Últimos")}
          options={lasts}
          value={length}
          format={(n) => n + " " + tr("comp.", n === 1 ? "bar" : "bars")}
          width={100}
          set={set}
        />
        <Segment
          label={tr("Corte", "Cut")}
          options={[
            { value: "free", label: tr("Libre") },
            { value: "bars", label: tr("A compás") },
          ]}
          value={aligned ? "bars" : "free"}
          onValueChange={(v) => align(v === "bars")}
        />
        <span className="count">
          {time(seconds)} {tr("EN MEMORIA")}
        </span>
      </div>
      <div className="keys-row">
        <Key
          icon="wave"
          disabled={!audioReady}
          onClick={() => {
            try {
              const { blob, missingMs } = player.memory.audio(
                (length * 240) / p.bpm,
                cut,
              );
              download(blob, titleOf(book.title) + "-vivo.wav");
              report(missingMs);
            } catch (e) {
              say(error(e));
            }
          }}
        >
          {tr("Guardar audio en vivo")}
        </Key>
        <Key icon="roll" onClick={take} disabled={aligned && !cut}>
          {tr("Recuperar notas")}
        </Key>
      </div>
      <p className="says">
        {aligned ? (
          cut ? (
            <>
              {tr("Corte de")} {cut.bars}{" "}
              {cut.bars === 1
                ? tr("compás completo")
                : tr("compases completos")}{" "}
              · {(cut.to - cut.from).toFixed(2)} s.{" "}
              {audioReady
                ? tr("El WAV conserva el tempo original. Las notas siguen el actual.")
                : tr("Si falta audio, prueba menos compases o Libre.")}
            </>
          ) : (
            tr("Pulsa Tocar y deja que termine al menos un compás.")
          )
        ) : (
          tr("Últimos segundos de salida al tempo actual.")
        )}{" "}
        {tr("La memoria se renueva al volver a tocar después de detener.")}
      </p>
      {missing > 0 && (
        <p className="says" role="status">
          {tr("En el último WAV en vivo faltaron")} {missing}{" "}
          {tr("ms de audio. Dejamos silencio para mantener el pulso. Para volver a generar el patrón o la canción, usa Mezcla WAV.")}
        </p>
      )}
      {p.print && <PrintEditor p={p} edit={(patch) => edit({ patch })} />}
    </>
  );
}
function PrintEditor({ p, edit }: { p: Patch; edit: (patch: Patch) => void }) {
  const [index, select] = useState(0),
    t = p.print!;
  const i = Math.min(index, t.events.length - 1),
    voice = t.events[i];
  const set = (value: number) => {
    const events = t.events.map((e, j) =>
      j === i
        ? { ...e, n: Math.min(e.id === 3 ? 7 : 127, Math.max(0, e.n + value)) }
        : e,
    );
    edit({ ...p, print: { ...t, events } });
  };
  return (
    <div className="keys-row">
      <Picker
        label={tr("Evento de cosecha")}
        value={String(i)}
        options={t.events.map((e, j) => ({
          value: String(j),
          label:
            (e.at / 4 + 1).toFixed(2) +
            " · " +
            tr(names[e.id]) +
            " · " +
            (e.id === 3 ? e.n + 1 : note(e.n)),
        }))}
        onValueChange={(n) => select(+n)}
      />
      <Key
        size="compact"
        icon="minus"
        aria-label={tr("Bajar la nota")}
        onClick={() => set(-1)}
      />
      <Key
        size="compact"
        icon="plus"
        aria-label={tr("Subir la nota")}
        onClick={() => set(1)}
      />
      <Key
        size="compact"
        icon="bin"
        onClick={() =>
          edit({
            ...p,
            print:
              t.events.length > 1
                ? { ...t, events: t.events.filter((_, j) => i !== j) }
                : undefined,
          })
        }
      >
        {tr("Borrar nota")}
      </Key>
      <span className="says">
        {t.events.length} {tr("eventos ·")} {t.bars} {tr("compases")} ·{" "}
        {voice.v.toFixed(2)} {tr("intensidad ·")} {voice.len.toFixed(2)}{" "}
        {tr("pasos")}
      </span>
    </div>
  );
}

function Exports({ book, p, bars, setBars, say }: Props) {
  const [normalize, setNormalize] = useState(false);
  const [scope, select] = useState("actual"),
    [busy, wait] = useState("");
  const [first, from] = useState(0),
    [last, to] = useState(11);
  const scenes = book.scenes;
  const start = Math.max(0, Math.min(first, scenes.length - 1)),
    end = Math.max(start, Math.min(last, scenes.length - 1));
  const group = scope === "song" && scenes.length;
  const selection = group
    ? scenes.slice(start, end + 1)
    : [{ title: book.title, patch: p, bars, repeats: 1 }];
  async function save(format: Output) {
    wait(tr("Preparando…"));
    try {
      say(
        await exportMusic(
          selection,
          titleOf(book.title) + (group ? "-sesion" : ""),
          format,
          wait,
          normalize,
        ),
      );
    } catch (e) {
      say(error(e));
    } finally {
      wait("");
    }
  }
  const title = (i: number) => scenes[i].title;
  return (
    <>
      <div className="reels-row">
        <Segment
          label={tr("Contenido para exportar")}
          options={[
            { value: "actual", label: tr("Patrón actual") },
            ...(scenes.length
              ? [{ value: "song", label: tr("Canción") }]
              : []),
          ]}
          value={group ? "song" : "actual"}
          onValueChange={select}
        />
        {group ? (
          <>
            <Turn
              label={tr("Desde")}
              options={scenes.map((_, i) => i)}
              value={start}
              format={title}
              width={130}
              set={from}
            />
            <Turn
              label={tr("Hasta")}
              options={scenes.map((_, i) => i).slice(start)}
              value={end}
              format={title}
              width={130}
              set={to}
            />
          </>
        ) : (
          <Turn
            label={tr("Compases")}
            options={lengths}
            value={bars}
            set={setBars}
          />
        )}
        <span className="count">{time(duration(selection))} · 44.1 kHz</span>
      </div>
      <Check
        label={tr("Pico WAV a −1 dB")}
        note={tr("Ajusta los dos canales de la mezcla juntos. No cambia las pistas ni la memoria.")}
        checked={normalize}
        disabled={!!busy}
        onCheckedChange={setNormalize}
      />
      <div className="keys-row">
        <Key icon="wave" disabled={!!busy} onClick={() => save("wav")}>
          {tr("Mezcla WAV")}
        </Key>
        <Key icon="midi" disabled={!!busy} onClick={() => save("mid")}>
          {tr("Archivo MIDI")}
        </Key>
        <Key icon="mixer" disabled={!!busy} onClick={() => save("zip")}>
          {tr("Pistas ZIP")}
        </Key>
      </div>
      <p role="status" className="says">
        {busy || tr("Las pistas salen alineadas, cada una con sus efectos.")}
      </p>
    </>
  );
}

export function Session(props: Props) {
  const { scenes } = props.book;
  const parts: Part[] = [
    {
      id: "seeds",
      short: tr("Semillas"),
      title: tr("SEMILLAS"),
      aside: <span className="says">LOCAL · .GARDEN</span>,
      body: <Library {...props} />,
    },
    {
      id: "scenes",
      short: tr("Canción"),
      title: tr("ESTACIONES"),
      aside: (
        <span className="count">
          {totalBars(scenes)} {tr("COMP. ·")} {time(duration(scenes))}
        </span>
      ),
      body: <Arranger {...props} />,
    },
    {
      id: "harvest",
      short: tr("Cosecha"),
      title: tr("COSECHA"),
      body: <Harvest {...props} />,
    },
    {
      id: "exports",
      short: tr("Exportar"),
      title: tr("EXPORTAR"),
      body: (
        <>
          <Exports {...props} />
          <p className="says">
            {tr("Formato .garden · motor")} {release}{" "}
            {tr("· Guarda un archivo antes de borrar datos del navegador.")}
          </p>
        </>
      ),
    },
  ];
  return (
    <>
      <Page name="session" parts={parts} />
      <Asking />
    </>
  );
}
