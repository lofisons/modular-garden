import { language, tr } from "../language";
import { useEffect, useState, useRef, type ChangeEvent } from "react";
import { Checkbox } from "../components/lofisounds/react/ui/choices";
import { Button } from "../components/lofisounds/react/ui/keys";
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
const ints = (n: number) =>
  Array.from({ length: n }, (_, i) => (
    <option key={i} value={i + 1}>
      {i + 1}
    </option>
  ));

function Library({ book, open, festive, edit, say }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [link, display] = useState("");
  const [issue, report] = useState("");
  const [confirm, ask] = useState("");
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
    <section>
      <div className="caption">
        <b>{tr("01 / SEMILLAS")}</b>
        <span>LOCAL · .GARDEN</span>
      </div>
      <div className="line">
        <label>
          {tr("Nombre")}
          <input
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
              say(tr("Copia guardada en este navegador."));
            } catch {
              report(
                tr("No se pudo guardar localmente. Descarga el archivo .garden."),
              );
            }
          }}
        >
          {tr("Guardar copia")}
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
        <Button onClick={() => input.current?.click()}>{tr("Abrir archivo")}</Button>
        <input
          ref={input}
          type="file"
          hidden
          aria-label={tr("Abrir .garden")}
          accept=".garden,.json"
          onChange={read}
        />
        {location.protocol !== "file:" && (
          <Button onClick={share}>{tr("Copiar enlace")}</Button>
        )}
        <Button onClick={() => open(initial())}>{tr("Nueva")}</Button>
      </div>
      {link && (
        <input
          className="shareLink"
          value={link}
          readOnly
          onFocus={(e) => e.target.select()}
          aria-label={tr("Enlace de la semilla")}
        />
      )}
      {issue && <p role="alert">{issue}</p>}
      <div className="line">
        <b>{tr("Prueba")}</b>
        {examples.map((example, i) => (
          <Button key={i} onClick={() => open(example)}>
            {example.title}
          </Button>
        ))}
        <span className="aside">{tr("Abrir una copia se puede deshacer.")}</span>
      </div>
      <Carols open={open} festive={festive} />
      {entries.length > 0 && (
        <details>
          <summary>{tr("Biblioteca de este navegador ·")} {entries.length}</summary>
          {entries.map((e) => (
            <div key={e.id} className="line">
              <b>
                {e.id === previousKey && tr("Sesión anterior · ")}
                {e.title || tr("Sin título")}
              </b>
              <span>{new Date(e.date).toLocaleString(language() === "en" ? "en-US" : "es-MX")}</span>
              <Button
                onClick={async () => {
                  try {
                    const copy = await loadBook(e.id);
                    ask("");
                    open(copy);
                  } catch {
                    report(tr("Esta copia no se puede leer."));
                  }
                }}
              >
                {e.id === previousKey ? tr("Volver a la anterior") : tr("Abrir copia")}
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
                    report(tr("No se pudo borrar la copia."));
                  }
                }}
              >
                {confirm === e.id ? tr("Confirmar borrar") : tr("Borrar copia")}
              </Button>
              {confirm === e.id && (
                <Button onClick={() => ask("")}>{tr("Cancelar")}</Button>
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
    <section>
      <div className="caption">
        <b>{tr("02 / ESTACIONES")}</b>
        <span>
          {totalBars(scenes)} {tr("COMP. ·")} {time(duration(scenes))}
        </span>
      </div>
      <div className="line">
        <Button
          disabled={scenes.length >= sceneLimit || scene >= 0}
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
          {tr("＋ Guardar escena")}
        </Button>
        <Button disabled={!scenes.length} onClick={arrange}>
          {scene >= 0 ? tr("■ Detener canción") : tr("▶ Tocar canción")}
        </Button>
        <Button
          disabled={scene >= 0}
          aria-pressed={book.repeat}
          onClick={() => edit({ repeat: !book.repeat })}
        >
          {tr("Repetir canción")}
        </Button>
        <label>
          {tr("Cambio", "Switch")}
          <select
            aria-label={tr("Cambio de escena")}
            value={q}
            onChange={(e) => quant(+e.target.value)}
          >
            <option value="4">{tr("Pulso", "Beat")}</option>
            <option value="16">{tr("Compás")}</option>
            <option value="64">{tr("4 compases")}</option>
          </select>
        </label>
        <span className="aside">
          {scene >= 0
            ? tr("En reproducción · edita la escena al detener.")
            : tr("Cada escena conserva su sonido, tempo, notas y mezcla.")}
        </span>
      </div>
      {scenes.length > 0 && (
        <div className="songRail">
          {scenes.map((s, i) => (
            <button
              key={i}
              style={{ flex: (s.bars * s.repeats) / s.patch.bpm }}
              aria-pressed={scene === i}
              title={s.title}
              disabled={scene >= 0}
              onClick={() => cue(i, q)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}
      {scenes.map((s, i) => (
        <div className="line sceneLine" key={i} data-current={scene === i}>
          <b>{String(i + 1).padStart(2, "0")}</b>
          <input
            disabled={scene >= 0}
            maxLength={48}
            aria-label={tr("Nombre de escena ") + (i + 1)}
            value={s.title}
            onChange={(e) => update(i, { title: e.target.value })}
          />
          <span>{s.patch.bpm} BPM</span>
          <label>
            {tr("Comp.")}
            <select
              disabled={scene >= 0}
              aria-label={tr("Compases de escena ") + (i + 1)}
              value={s.bars}
              onChange={(e) => update(i, { bars: +e.target.value })}
            >
              {ints(32)}
            </select>
          </label>
          <label>
            ×
            <select
              disabled={scene >= 0}
              aria-label={tr("Repeticiones ") + (i + 1)}
              value={s.repeats}
              onChange={(e) => update(i, { repeats: +e.target.value })}
            >
              {ints(8)}
            </select>
          </label>
          <Button disabled={scene >= 0} onClick={() => cue(i, q)}>
            {queued === i
              ? tr("Cancelar cambio")
              : tick >= 0
                ? tr("Lanzar")
                : tr("Recuperar")}
          </Button>
          <Button
            title={tr("Sustituye el sonido guardado por la versión que estás tocando")}
            disabled={scene >= 0}
            onClick={() => update(i, { patch: p })}
          >
            {tr("Actualizar")}
          </Button>
          <Button
            disabled={!i || scene >= 0}
            aria-label={tr("Subir ") + s.title}
            onClick={() => move(i, -1)}
          >
            ↑
          </Button>
          <Button
            disabled={i === scenes.length - 1 || scene >= 0}
            aria-label={tr("Bajar ") + s.title}
            onClick={() => move(i, 1)}
          >
            ↓
          </Button>
          <Button
            disabled={scene >= 0}
            aria-label={tr("Quitar ") + s.title}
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
    <section>
      <div className="caption">
        <b>{tr("03 / COSECHA")}</b>
        <span>{time(seconds)} {tr("EN MEMORIA")}</span>
      </div>
      <div className="line">
        <label>
          {tr("Últimos")}
          <select value={length} onChange={(e) => set(+e.target.value)}>
            {[1, 2, 4, 8, 16, 32].map((n) => (
              <option value={n} key={n}>
                {n} {tr("comp.", n === 1 ? "bar" : "bars")}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tr("Corte", "Cut")}
          <select
            value={aligned ? "bars" : "free"}
            onChange={(e) => align(e.target.value === "bars")}
          >
            <option value="free">{tr("Libre")}</option>
            <option value="bars">{tr("A compás")}</option>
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
          {tr("Guardar audio en vivo")}
        </Button>
        <Button onClick={take} disabled={aligned && !cut}>
          {tr("Recuperar notas")}
        </Button>
        <span className="aside">
          {aligned ? (
            cut ? (
              <>
                {tr("Corte de")} {cut.bars}{" "}
                {cut.bars === 1 ? tr("compás completo") : tr("compases completos")} ·{" "}
                {(cut.to - cut.from).toFixed(2)} s.{" "}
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
        </span>
      </div>
      {missing > 0 && (
        <p className="footnote" role="status">
          {tr("En el último WAV en vivo faltaron")} {missing} {tr("ms de audio. Dejamos silencio para mantener el pulso. Para volver a generar el patrón o la canción, usa Mezcla WAV.")}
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
        {tr("Nota")}
        <select
          aria-label={tr("Evento de cosecha")}
          value={i}
          onChange={(e) => select(+e.target.value)}
        >
          {t.events.map((e, j) => (
            <option key={j} value={j}>
              {(e.at / 4 + 1).toFixed(2)} · {tr(names[e.id])} ·{" "}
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
        {tr("Borrar nota")}
      </Button>
      <span>
        {t.events.length} {tr("eventos ·")} {t.bars} {tr("compases")}
      </span>
      <span className="aside">
        {voice.v.toFixed(2)} {tr("intensidad ·")} {voice.len.toFixed(2)} {tr("pasos")}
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
  return (
    <section>
      <div className="caption">
        <b>{tr("04 / EXPORTAR")}</b>
        <span>{time(duration(selection))} · 44.1 kHz</span>
      </div>
      <div className="line">
        <select
          aria-label={tr("Contenido para exportar")}
          value={group ? "song" : "actual"}
          onChange={(e) => select(e.target.value)}
        >
          <option value="actual">{tr("Patrón actual")}</option>
          <option disabled={!scenes.length} value="song">
            {tr("Canción")}
          </option>
        </select>
        {group ? (
          <>
            <label>
              {tr("Desde")}
              <select value={start} onChange={(e) => from(+e.target.value)}>
                {scenes.map((s, i) => (
                  <option value={i} key={i}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tr("Hasta")}
              <select value={end} onChange={(e) => to(+e.target.value)}>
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
            {tr("Compases")}
            <select value={bars} onChange={(e) => setBars(+e.target.value)}>
              {ints(32)}
            </select>
          </label>
        )}
        <label
          className="peakSwitch"
          title={tr("Ajusta los dos canales de la mezcla juntos. No cambia las pistas ni la memoria.")}
        >
          <Checkbox
            checked={normalize}
            disabled={!!busy}
            onCheckedChange={(value) => setNormalize(value === true)}
          />
          {tr("Pico WAV a −1 dB")}
        </label>
        <Button disabled={!!busy} onClick={() => save("wav")}>
          {tr("Mezcla WAV")}
        </Button>
        <Button disabled={!!busy} onClick={() => save("mid")}>
          {tr("Archivo MIDI")}
        </Button>
        <Button disabled={!!busy} onClick={() => save("zip")}>
          {tr("Pistas ZIP")}
        </Button>
        <span role="status">
          {busy || tr("Las pistas salen alineadas, cada una con sus efectos.")}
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
        {tr("Formato .garden · motor")} {release} {tr("· Guarda un archivo antes de borrar datos del navegador.")}
      </p>
    </article>
  );
}
