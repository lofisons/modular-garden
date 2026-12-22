import { useEffect, useState, useRef, type ChangeEvent } from "react";
import { Button } from "./kinu/parts";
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
} from "./project";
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
} from "./files";
import { midi, render, stems } from "./exports";
import { names } from "./roots";
import { note, type Patch } from "./music";

import type { PanelProps } from "./kit";
import { examples } from "./examples";

type Props = PanelProps & {
  book: Book;
  edit: (values: Partial<Book>) => void;
  open: (book: Book) => void;
  cue: (i: number, division: number) => void;
  queued: number;
  arrange: () => void;
  scene: number;
  bars: number;
  setBars: (n: number) => void;
};
const error = (e: unknown) =>
  e instanceof Error ? e.message : "No se pudo completar la operación.";
const time = (seconds: number) =>
  Math.floor(seconds / 60) +
  ":" +
  String(Math.floor(seconds % 60)).padStart(2, "0");
const ints = (n: number) =>
  Array.from({ length: n }, (_, i) => (
    <option key={i} value={i + 1}>
      {i + 1}
    </option>
  ));

function Library({ book, open, edit, say }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [link, display] = useState("");
  const [issue, report] = useState("");
  const [confirm, ask] = useState("");
  const refresh = () =>
    listBooks()
      .then(setEntries)
      .catch(() =>
        report("Tu navegador no permite biblioteca local. Usa .garden."),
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
      report("Archivo inválido o incompatible. Se conserva la sesión actual.");
    }
  }
  async function share() {
    try {
      const url = await shareURL(book);
      display(url);
      report("");
      try {
        await navigator.clipboard.writeText(url);
        say("Enlace copiado. Quien lo abra podrá tocar una copia.");
      } catch {
        report("Copia el enlace del campo inferior.");
      }
    } catch (e) {
      report(error(e));
    }
  }
  return (
    <section className="ka-rack">
      <header className="ka-strip">
        <h2>Semillas</h2>
      </header>
      <div className="line">
        <label>
          Nombre
          <input
            className="ka-input"
            type="text"
            value={book.title}
            maxLength={64}
            onChange={(e) => edit({ title: e.target.value })}
          />
        </label>
        <Button
          onClick={async () => {
            try {
              await putBook(book);
              report("");
              say("Copia guardada en este navegador.");
            } catch {
              report(
                "No se pudo guardar localmente. Descarga el archivo .garden.",
              );
            }
          }}
        >
          Guardar copia
        </Button>
        <Button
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
        </Button>
        <Button onClick={() => input.current?.click()}>Abrir archivo</Button>
        <input
          ref={input}
          type="file"
          hidden
          aria-label="Abrir .garden"
          accept=".garden,.json"
          onChange={read}
        />
        {location.protocol !== "file:" && (
          <Button onClick={share}>Copiar enlace</Button>
        )}
        <Button onClick={() => open(initial())}>Nueva</Button>
      </div>
      {link && (
        <input
          className="ka-input shareLink"
          value={link}
          readOnly
          onFocus={(e) => e.target.select()}
          aria-label="Enlace de la semilla"
        />
      )}
      {issue && <p role="alert">{issue}</p>}
      <div className="line">
        <b>Prueba</b>
        {examples.map((example, i) => (
          <Button key={i} onClick={() => open(example)}>
            {example.title}
          </Button>
        ))}
        <span className="aside">Abrir una copia se puede deshacer.</span>
      </div>
      {entries.length > 0 && (
        <details>
          <summary>Biblioteca de este navegador · {entries.length}</summary>
          {entries.map((e) => (
            <div key={e.id} className="line">
              <b>
                {e.id === previousKey && "Sesión anterior · "}
                {e.title || "Sin título"}
              </b>
              <span>{new Date(e.date).toLocaleString("es-MX")}</span>
              <Button
                onClick={async () => {
                  try {
                    const copy = await loadBook(e.id);
                    ask("");
                    open(copy);
                  } catch {
                    report("Esta copia no se puede leer.");
                  }
                }}
              >
                {e.id === previousKey ? "Volver a la anterior" : "Abrir copia"}
              </Button>
              <Button
                onClick={async () => {
                  if (confirm !== e.id) {
                    ask(e.id);
                    return;
                  }
                  try {
                    await removeBook(e.id);
                    ask("");
                  } catch {
                    report("No se pudo borrar la copia.");
                  }
                }}
              >
                {confirm === e.id ? "Confirmar borrar" : "Borrar copia"}
              </Button>
              {confirm === e.id && (
                <Button onClick={() => ask("")}>Cancelar</Button>
              )}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

function Arranger({ book, edit, scene, queued, cue, arrange, tick, p }: Props) {
  const { scenes } = book,
    [q, quant] = useState(16);
  function update(i: number, partial: Partial<Scene>) {
    edit({
      scenes: scenes.map((s, j) => (i === j ? { ...s, ...partial } : s)),
    });
  }
  function move(i: number, d: number) {
    const next = scenes.slice();
    next.splice(i + d, 0, ...next.splice(i, 1));
    edit({ scenes: next });
  }
  return (
    <section className="ka-rack">
      <header className="ka-strip">
        <h2>Estaciones</h2>
        <span>
          {totalBars(scenes)} comp. · {time(duration(scenes))}
        </span>
      </header>
      <div className="line">
        <Button
          disabled={scenes.length >= sceneLimit || scene >= 0}
          onClick={() =>
            edit({
              scenes: [
                ...scenes,
                {
                  patch: p,
                  title: "Escena " + (scenes.length + 1),
                  bars: lengthOf(p),
                  repeats: 1,
                },
              ],
            })
          }
        >
          ＋ Guardar escena
        </Button>
        <Button disabled={!scenes.length} onClick={arrange}>
          {scene >= 0 ? "■ Detener canción" : "▶ Tocar canción"}
        </Button>
        <Button
          disabled={scene >= 0}
          aria-pressed={book.repeat}
          onClick={() => edit({ repeat: !book.repeat })}
        >
          Repetir canción
        </Button>
        <label>
          Cambio
          <select
            className="ka-select"
            aria-label="Cambio de escena"
            value={q}
            onChange={(e) => quant(+e.target.value)}
          >
            <option value="4">Pulso</option>
            <option value="16">Compás</option>
            <option value="64">4 compases</option>
          </select>
        </label>
        <span className="aside">
          {scene >= 0
            ? "En reproducción · edita la escena al detener."
            : "Cada escena conserva su sonido, tempo, notas y mezcla."}
        </span>
      </div>
      {scenes.length > 0 && (
        <div className="songRail">
          {scenes.map((s, i) => (
            <button
              key={i}
              type="button"
              className="ka-block"
              style={{ flex: (240 * s.bars * s.repeats) / s.patch.bpm }}
              aria-pressed={scene === i}
              title={s.title}
              disabled={scene >= 0}
              onClick={() => cue(i, q)}
            >
              <b>{i + 1}</b>
              <span>{s.title}</span>
            </button>
          ))}
        </div>
      )}
      {scenes.map((s, i) => (
        <div className="line sceneLine" key={i} data-current={scene === i}>
          <b>{String(i + 1).padStart(2, "0")}</b>
          <input
            className="ka-input"
            disabled={scene >= 0}
            maxLength={48}
            aria-label={"Nombre de escena " + (i + 1)}
            value={s.title}
            onChange={(e) => update(i, { title: e.target.value })}
          />
          <span>{s.patch.bpm} BPM</span>
          <label>
            Comp.
            <select
              className="ka-select"
              disabled={scene >= 0}
              aria-label={"Compases de escena " + (i + 1)}
              value={s.bars}
              onChange={(e) => update(i, { bars: +e.target.value })}
            >
              {ints(32)}
            </select>
          </label>
          <label>
            ×
            <select
              className="ka-select"
              disabled={scene >= 0}
              aria-label={"Repeticiones " + (i + 1)}
              value={s.repeats}
              onChange={(e) => update(i, { repeats: +e.target.value })}
            >
              {ints(8)}
            </select>
          </label>
          <Button disabled={scene >= 0} onClick={() => cue(i, q)}>
            {queued === i
              ? "Cancelar cambio"
              : tick >= 0
                ? "Lanzar"
                : "Recuperar"}
          </Button>
          <Button
            title="Sustituye el sonido guardado por la versión que estás tocando"
            disabled={scene >= 0}
            onClick={() => update(i, { patch: p })}
          >
            Actualizar
          </Button>
          <Button
            disabled={!i || scene >= 0}
            aria-label={"Subir " + s.title}
            onClick={() => move(i, -1)}
          >
            ↑
          </Button>
          <Button
            disabled={i === scenes.length - 1 || scene >= 0}
            aria-label={"Bajar " + s.title}
            onClick={() => move(i, 1)}
          >
            ↓
          </Button>
          <Button
            disabled={scene >= 0}
            aria-label={"Quitar " + s.title}
            onClick={() => edit({ scenes: scenes.filter((_, j) => j !== i) })}
          >
            ×
          </Button>
        </div>
      ))}
    </section>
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
        say("Todavía no hay notas para cosechar.");
        return;
      }
      const next = { ...p, print };
      decode(encode(initial(next)));
      edit({ patch: next });
      say("Notas recuperadas. Reproduce desde el inicio para escuchar.");
    } catch (e) {
      say(error(e));
    }
  }
  return (
    <section className="ka-rack">
      <header className="ka-strip">
        <h2>Cosecha</h2>
        <span>{time(seconds)} en memoria</span>
      </header>
      <div className="line">
        <label>
          Últimos
          <select
            className="ka-select"
            value={length}
            onChange={(e) => set(+e.target.value)}
          >
            {[1, 2, 4, 8, 16, 32].map((n) => (
              <option value={n} key={n}>
                {n} comp.
              </option>
            ))}
          </select>
        </label>
        <label>
          Corte
          <select
            className="ka-select"
            value={aligned ? "bars" : "free"}
            onChange={(e) => align(e.target.value === "bars")}
          >
            <option value="free">Libre</option>
            <option value="bars">A compás</option>
          </select>
        </label>
        <Button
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
          Guardar audio en vivo
        </Button>
        <Button onClick={take} disabled={aligned && !cut}>
          Recuperar notas
        </Button>
        <span className="aside">
          {aligned ? (
            cut ? (
              <>
                Corte de {cut.bars}{" "}
                {cut.bars === 1 ? "compás completo" : "compases completos"} ·{" "}
                {(cut.to - cut.from).toFixed(2)} s.{" "}
                {audioReady
                  ? "El WAV conserva el tempo original. Las notas siguen el actual."
                  : "Si falta audio, prueba menos compases o Libre."}
              </>
            ) : (
              "Pulsa Tocar y deja que termine al menos un compás."
            )
          ) : (
            "Últimos segundos de salida al tempo actual."
          )}{" "}
          La memoria se renueva al volver a tocar después de detener.
        </span>
      </div>
      {missing > 0 && (
        <p className="footnote" role="status">
          En el último WAV en vivo faltaron {missing} ms de audio. Dejamos
          silencio para mantener el pulso. Para volver a generar el patrón o la
          canción, usa Mezcla WAV.
        </p>
      )}
      {p.print && <PrintEditor p={p} edit={(patch) => edit({ patch })} />}
    </section>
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
    <div className="line">
      <label>
        Nota
        <select
          className="ka-select"
          aria-label="Evento de cosecha"
          value={i}
          onChange={(e) => select(+e.target.value)}
        >
          {t.events.map((e, j) => (
            <option key={j} value={j}>
              {(e.at / 4 + 1).toFixed(2)} · {names[e.id]} ·{" "}
              {e.id === 3 ? e.n + 1 : note(e.n)}
            </option>
          ))}
        </select>
      </label>
      <Button onClick={() => set(-1)}>−</Button>
      <Button onClick={() => set(1)}>＋</Button>
      <Button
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
        Borrar nota
      </Button>
      <span>
        {t.events.length} eventos · {t.bars} compases
      </span>
      <span className="aside">
        {voice.v.toFixed(2)} intensidad · {voice.len.toFixed(2)} pasos
      </span>
    </div>
  );
}

export type Output = "wav" | "mid" | "zip";
export async function exportMusic(
  parts: Scene[],
  title: string,
  format: Output,
  progress: (s: string) => void,
  normalize = false,
) {
  let summary = "";
  if (format === "mid") download(midi(parts), title + ".mid");
  else if (format === "zip")
    download(await stems(parts, progress), title + "-pistas.zip");
  else {
    const { blob, reduction } = await render(parts, undefined, normalize);
    download(blob, title + ".wav");
    if (Math.abs(reduction) >= 0.05)
      summary =
        " · ajuste de pico " +
        (reduction < 0 ? "+" : "−") +
        Math.abs(reduction).toFixed(1) +
        " dB";
  }
  return (
    format.toUpperCase() + " · " + totalBars(parts) + " compases" + summary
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
    wait("Preparando…");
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
  return (
    <section className="ka-rack">
      <header className="ka-strip">
        <h2>Exportar</h2>
        <span>{time(duration(selection))} · 44.1 kHz</span>
      </header>
      <div className="line">
        <select
          className="ka-select"
          aria-label="Contenido para exportar"
          value={group ? "song" : "actual"}
          onChange={(e) => select(e.target.value)}
        >
          <option value="actual">Patrón actual</option>
          <option disabled={!scenes.length} value="song">
            Canción
          </option>
        </select>
        {group ? (
          <>
            <label>
              Desde
              <select
                className="ka-select"
                value={start}
                onChange={(e) => from(+e.target.value)}
              >
                {scenes.map((s, i) => (
                  <option value={i} key={i}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Hasta
              <select
                className="ka-select"
                value={end}
                onChange={(e) => to(+e.target.value)}
              >
                {scenes.map(
                  (s, i) =>
                    i >= start && (
                      <option value={i} key={i}>
                        {s.title}
                      </option>
                    ),
                )}
              </select>
            </label>
          </>
        ) : (
          <label>
            Compases
            <select
              className="ka-select"
              value={bars}
              onChange={(e) => setBars(+e.target.value)}
            >
              {ints(32)}
            </select>
          </label>
        )}
        <label
          className="peakSwitch"
          title="Ajusta los dos canales de la mezcla juntos. No cambia las pistas ni la memoria."
        >
          <input
            type="checkbox"
            className="lf-switch"
            checked={normalize}
            disabled={!!busy}
            onChange={(e) => setNormalize(e.target.checked)}
          />
          Pico WAV a −1 dB
        </label>
        <Button disabled={!!busy} onClick={() => save("wav")}>
          Mezcla WAV
        </Button>
        <Button disabled={!!busy} onClick={() => save("mid")}>
          Archivo MIDI
        </Button>
        <Button disabled={!!busy} onClick={() => save("zip")}>
          Pistas ZIP
        </Button>
        <span role="status">
          {busy || "Las pistas salen alineadas, cada una con sus efectos."}
        </span>
      </div>
    </section>
  );
}

export function Session(props: Props) {
  return (
    <article className="session">
      <Library {...props} />
      <Arranger {...props} />
      <Harvest {...props} />
      <Exports {...props} />
      <p className="footnote">
        Formato .garden · motor {release} · Guarda un archivo antes de borrar
        datos del navegador.
      </p>
    </article>
  );
}
