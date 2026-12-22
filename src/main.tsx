import { useInk, Inks } from "./Ink";
import { seedByName, examples } from "./examples";
import { Manual, Exercise } from "./Manual";
import { Greenhouse } from "./Greenhouse";
import { Hands } from "./Hands";
import { useEffect, useRef, useState, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "./components/lofisounds/react/ui/keys";
import { GardenPanel } from "./Bloom";
import { Instrument } from "./Instrument";
import { Sound } from "./Sound";
import { Drums } from "./Drums";
import { Cultivate } from "./Cultivate";
import { Session, exportMusic } from "./Session";
import { presets, notes, scales, type Patch } from "./music";
import { empty } from "./roots";
import { release, lengthOf, titleOf, type Book } from "./project";
import {
  restore,
  loadLarge,
  fromHash,
  autosave,
  previousKey,
  putBook,
} from "./files";
import { Player } from "./player";
import "@fontsource/dela-gothic-one/latin.css";
import "@fontsource-variable/geist-mono";
import "@fontsource-variable/geist";
import "./styles/theme-plain.css";
import "./styles/scale.css";
import "./styles/colors.css";
import "./components/lofisounds/lofisounds.css";
import "./components/lofisounds/ui.css";
import "./style.css";
import "./web.css";
import "./kinu.css";

const views = [
  "Bloom en vivo",
  "Jardín",
  "Ritmo",
  "Panel de sonido",
  "Cultivo",
  "Sesión",
] as const;
type View = (typeof views)[number];
const guides: Record<View, string> = {
  "Bloom en vivo":
    "Mantén E y 1. Añade F para una novena y S para una séptima mayor. Conecta Ensamble para sumar instrumentos.",
  Jardín:
    "Pulsa Capturar → 6 · 4 · 1 · 5 → Terminar → Tocar. Elige una pista en el mezclador para tocar encima.",
  Ritmo:
    "Pulsa un paso, ajusta su acento o repártelo con Giro. Z X C V y A S D F tocan los pads.",
  "Panel de sonido":
    "Conecta dos jacks o arrastra desde una fuente. Clic sube la nota del círculo, Mayús la baja.",
  Cultivo:
    "Escucha cuatro compases, fija lo que te gusta y pulsa Variar motivo.",
  Sesión:
    "Guarda copias independientes. Las escenas se reproducen en orden, de arriba hacia abajo.",
};
function saved(name: string) {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}
function store(name: string, value: string) {
  try {
    localStorage.setItem(name, value);
  } catch {
    /* A local file may have no storage. */
  }
}
function initialView() {
  const view = saved("mg-page");
  return views.find((x) => x === view) ?? "Bloom en vivo";
}
function App() {
  const [boot] = useState(restore);
  const [ready, loaded] = useState(!boot.large);
  const [book, setBook] = useState(boot.book);
  const latest = useRef(book);
  const [player] = useState(() => new Player(boot.book.patch));
  const [page, setPage] = useState<View>(initialView);
  const [scene, selectScene] = useState(-1);
  const [queued, queue] = useState(-1);
  const [index, tick] = useState(-1),
    [running, run] = useState(false);
  const [paused, pause] = useState(false);
  const [recordDock, dock] = useState<HTMLDivElement | null>(null);
  const [focused, focusKeys] = useState(false);
  const stage = focused && scene < 0 && page === "Bloom en vivo";
  const [guide, read] = useState(false);
  const [exercise, practice] = useState<number>();
  const [watch, screen] = useState(false);
  const [busy, wait] = useState("");
  const [incoming, preview] = useState<Book>();
  const ink = useInk();
  const { dark } = ink;
  const [status, say] = useState(boot.warning ?? "");
  const [bars, setBars] = useState(Math.max(8, lengthOf(book.patch)));
  const [history, remember] = useState<Book[]>([]),
    [redo, forward] = useState<Book[]>([]);
  const gesture = useRef(false);
  const p = scene >= 0 ? (book.scenes[scene]?.patch ?? book.patch) : book.patch;
  const patchPreset = useMemo(
    () =>
      p.kit || p.garden || p.print
        ? undefined
        : presets.find(
            (x) =>
              x.patch === p || JSON.stringify(x.patch) === JSON.stringify(p),
          ),
    [p],
  );
  const length = lengthOf(p);
  useEffect(() => {
    if (length > bars) setBars(length);
  }, [length]);
  useEffect(() => {
    if (!boot.large) return;
    loadLarge()
      .then((value) => {
        latest.current = value;
        setBook(value);
        player.set(value.patch);
      })
      .catch(() =>
        say("No pude abrir la sesión anterior. Prueba con tu copia .garden."),
      )
      .finally(() => loaded(true));
  }, [boot]);
  useEffect(() => {
    function share() {
      const hash = location.hash;
      preview(undefined);
      if (hash === "#manual") {
        read(true);
        return;
      }
      if (hash.startsWith("#seed=")) {
        preview(seedByName(hash.slice(6)));
        return;
      }
      if (hash.startsWith("#garden="))
        fromHash(hash)
          .then((value) => {
            if (location.hash === hash) preview(value);
          })
          .catch(() => {
            if (location.hash === hash)
              say(
                typeof DecompressionStream === "undefined"
                  ? "Este navegador no abre enlaces comprimidos. Pide una copia .garden."
                  : "El enlace no se pudo leer. Tu sesión está intacta.",
              );
          });
    }
    share();
    window.addEventListener("hashchange", share);
    return () => window.removeEventListener("hashchange", share);
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (book === boot.book && !history.length && !redo.length) return;
    const write = () =>
      void autosave(latest.current).catch(() =>
        say("Guarda una copia .garden. No hay espacio para el autoguardado."),
      );
    const handle = setTimeout(write, 180);
    window.addEventListener("pagehide", write);
    return () => {
      clearTimeout(handle);
      window.removeEventListener("pagehide", write);
    };
  }, [ready, book]);
  useEffect(() => {
    player.onAudioPause = pause;
    player.onOverload = () =>
      say("Hay demasiadas voces a la vez. Acorta las notas o baja Release.");
    return () => {
      player.onAudioPause = undefined;
      player.onOverload = undefined;
      player.stop();
    };
  }, [player]);
  function commit(next: Book) {
    latest.current = next;
    player.set(next.patch);
    setBook(next);
  }
  function begin() {
    if (gesture.current) return;
    const before = latest.current;
    remember((h) => [...h.slice(-49), before]);
    forward([]);
    gesture.current = true;
  }
  function end() {
    gesture.current = false;
  }
  function edit(fields: Partial<Book>) {
    if (scene >= 0) {
      say("Detén la canción para editar el jardín.");
      return;
    }
    if (!gesture.current) {
      begin();
      end();
    }
    if (fields.scenes && queued >= 0) {
      queue(-1);
      player.cancelCue();
    }
    commit({ ...latest.current, ...fields });
    say("");
  }
  function change(fields: Partial<Patch>) {
    edit({ patch: { ...latest.current.patch, ...fields } });
  }
  function seal() {
    if (!player.recorder) return;
    const take = player.finishRecording();
    if (take) {
      change({
        garden: {
          ...(latest.current.patch.garden ?? empty()),
          take,
          useTake: true,
        },
      });
      say("Toma guardada al salir de Bloom.");
    }
  }
  function stop() {
    seal();
    player.stop();
    run(false);
    tick(-1);
    queue(-1);
    selectScene(-1);
    player.set(latest.current.patch);
  }
  function go(view: View) {
    if (page === view) return;
    seal();
    end();
    player.engine?.releaseAll();
    setPage(view);
    focusKeys(false);
    store("mg-page", view);
  }
  function toggle() {
    if (running) stop();
    else {
      player.run(tick);
      run(true);
    }
  }
  function open(value: Book) {
    stop();
    end();
    const before = latest.current;
    // A single, removable point of return survives reload. Browsing several
    // untouched examples in succession must not overwrite the player's work.
    if (
      before !== value &&
      !examples.includes(before) &&
      (before.patch !== presets[0].patch ||
        before.scenes.length ||
        before.title !== "Mi jardín")
    ) {
      void putBook(before, previousKey).catch(() =>
        say(
          "No pude guardar el respaldo local. Deshacer recupera la sesión anterior.",
        ),
      );
    }
    remember((h) => [...h.slice(-49), before]);
    forward([]);
    commit(value);
    setBars(lengthOf(value.patch));
    say("Abierto · " + value.title + " · pulsa Tocar");
  }
  function undo(next = false) {
    const target = (next ? redo : history).at(-1);
    if (!target || player.recorder) return;
    if (scene >= 0 || queued >= 0) stop();
    end();
    const current = latest.current;
    if (next) {
      forward((h) => h.slice(0, -1));
      remember((h) => [...h, current]);
    } else {
      remember((h) => h.slice(0, -1));
      forward((h) => [...h, current]);
    }
    commit(target);
    say(next ? "Cambio recuperado" : "Cambio deshecho");
  }
  function arrange(once = false) {
    if (scene >= 0) {
      stop();
      return;
    }
    stop();
    startSong(latest.current, once);
  }
  function startSong(book: Book, once = false) {
    if (!book.scenes.length) return;
    const { scenes, repeat } = book;
    player.run(tick, {
      scenes,
      repeat: once ? false : repeat,
      select: selectScene,
      done: () => {
        stop();
        say("Canción terminada.");
      },
    });
    run(true);
  }
  function cue(i: number, division: number) {
    if (queued === i) {
      queue(-1);
      player.cancelCue();
      return;
    }
    const s = book.scenes[i];
    function recall() {
      queue(-1);
      edit({ patch: s.patch });
      say("Escena · " + s.title);
    }
    if (!running) recall();
    else {
      queue(i);
      player.cue(s, recall, division);
    }
  }
  const [epoch, restart] = useState(0);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (!(e.target instanceof Element) || e.defaultPrevented) return;
      if (
        e.key !== "Escape" &&
        e.target.closest("input,select,textarea,[contenteditable]")
      )
        return;
      if (e.key === "?" && !watch && !guide) {
        e.preventDefault();
        read(true);
        return;
      }
      if (e.key === "Escape") {
        if (document.querySelector("dialog[open]")) return;
        stop();
        restart((n) => n + 1);
        say("Silencio · Esc");
        return;
      }
      if (
        !watch &&
        !guide &&
        scene < 0 &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "z"
      ) {
        e.preventDefault();
        undo(e.shiftKey);
      }
      if (
        !e.defaultPrevented &&
        e.code === "Space" &&
        !e.repeat &&
        !(e.target as HTMLElement).closest("button,[role=button],[role=slider]")
      ) {
        e.preventDefault();
        toggle();
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  async function save() {
    wait("Render…");
    try {
      say(
        await exportMusic(
          [{ title: book.title, patch: p, bars, repeats: 1 }],
          titleOf(book.title) + "-" + p.bpm + "bpm",
          "wav",
          wait,
        ),
      );
    } catch (e) {
      say(e instanceof Error ? e.message : "Error de exportación");
    } finally {
      wait("");
    }
  }
  function closeIncoming() {
    preview(undefined);
    try {
      window.history.replaceState(
        null,
        "",
        location.pathname + location.search,
      );
    } catch {}
  }
  const props = {
    locked: scene >= 0,
    p,
    player,
    dark,
    tick: index,
    change,
    toggle,
    begin,
    end,
    say,
  };
  if (!ready) return <main>Abriendo jardín…</main>;
  return (
    <main className={stage ? "onStage" : undefined}>
      <header>
        <div className="title">
          <svg viewBox="-35 -35 70 70" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <ellipse
                key={i}
                rx="10"
                ry="16"
                cy="-16"
                transform={"rotate(" + 45 * i + ")"}
                stroke="currentColor"
                strokeWidth="2.3"
                fill="none"
              />
            ))}
            <circle
              r="6"
              fill="var(--orange)"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
          <h1>Modular Garden</h1>
        </div>
        <div className="brand">
          モジュラーガーデン <b>lofisons</b>
        </div>
        <div className="actions">
          <Button onClick={() => read(true)} title="Manual · ?">
            Manual
          </Button>
          <Button onClick={() => screen(true)}>Invernadero</Button>
          <Button onClick={ink.flip}>
            {ink.colors
              ? dark
                ? "Claro"
                : "Oscuro"
              : dark
                ? "Papel"
                : "Ultramar"}
          </Button>
          <select
            aria-label="Compases para exportar"
            value={bars}
            onChange={(e) => setBars(+e.target.value)}
          >
            {Array.from({ length: 32 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} comp.
              </option>
            ))}
          </select>
          <Button onClick={save} disabled={!!busy}>
            {busy || "↓ WAV"}
          </Button>
        </div>
      </header>
      {paused && (
        <div className="line banner" role="status">
          El audio está en pausa. Revisa la salida de sonido y el permiso del
          navegador.
          <Button onClick={() => player.resume()}>Reactivar audio</Button>
        </div>
      )}
      {incoming && (
        <div className="line banner">
          <b>
            {examples.includes(incoming) ? "Ejemplo" : "Semilla compartida"} ·{" "}
            {incoming.title}
          </b>
          <span>Se abrirá una copia. Puedes deshacer el cambio.</span>
          {examples.includes(incoming) && (
            <Button
              variant="primary"
              onClick={() => {
                const example = incoming;
                open(example);
                go(
                  example === examples[0]
                    ? "Sesión"
                    : example === examples[1]
                      ? "Cultivo"
                      : "Ritmo",
                );
                closeIncoming();
                if (example.scenes.length) startSong(example);
                else {
                  player.run(tick);
                  run(true);
                }
                say("Tocando · " + example.title);
              }}
            >
              Abrir y tocar
            </Button>
          )}
          <Button
            onClick={() => {
              open(incoming);
              closeIncoming();
            }}
          >
            Abrir semilla
          </Button>
          <Button onClick={closeIncoming}>Conservar sesión</Button>
        </div>
      )}
      <div className="bar transportBar">
        <Button variant="primary" size="lg" onClick={toggle}>
          {running ? "■ Detener" : "▶ Tocar"}
        </Button>
        {page === "Bloom en vivo" && scene < 0 && (
          <Button
            aria-pressed={stage}
            className="stageSwitch"
            title="Reunir las teclas, los acordes y la grabación"
            onClick={() => {
              focusKeys(!stage);
              window.scrollTo(0, 0);
            }}
          >
            {stage ? "← Volver" : "Enfocar"}
          </Button>
        )}
        {stage && <div ref={dock} className="recordDock" />}
        <label>
          PATCH
          <select
            aria-label="Patch"
            disabled={scene >= 0}
            value={patchPreset?.name ?? ""}
            onChange={(e) => {
              seal();
              const next = presets.find(
                (x) => x.name === e.target.value,
              )?.patch;
              if (next) {
                edit({ patch: next });
                restart((n) => n + 1);
              }
            }}
          >
            {!patchPreset && (
              <option disabled value="">
                Personalizado
              </option>
            )}
            {presets.map((x) => (
              <option key={x.name}>{x.name}</option>
            ))}
          </select>
        </label>
        <label>
          RAÍZ
          <select
            disabled={scene >= 0}
            value={p.root}
            onChange={(e) => change({ root: +e.target.value })}
          >
            {notes.map((n, i) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          ESCALA
          <select
            disabled={scene >= 0}
            value={p.scale}
            onChange={(e) =>
              change({ scale: e.target.value as Patch["scale"] })
            }
          >
            {Object.keys(scales).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="bpm">
          BPM
          <input
            type="number"
            key={p.bpm}
            defaultValue={p.bpm}
            min="48"
            max="180"
            disabled={scene >= 0}
            onBlur={(e) => {
              const bpm = Math.min(
                180,
                Math.max(48, Math.round(+e.target.value || p.bpm)),
              );
              e.target.value = String(bpm);
              if (bpm !== p.bpm) change({ bpm });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
        </label>
        <Button
          title="Deshacer · Ctrl Z"
          disabled={!history.length || scene >= 0}
          onClick={() => undo()}
        >
          ↶ Deshacer
        </Button>
        <Button
          aria-label="Rehacer"
          title="Rehacer · Ctrl Mayús Z"
          disabled={!redo.length || scene >= 0}
          onClick={() => undo(true)}
        >
          ↷
        </Button>
        <Hands {...props} />
        {stage && <b className="stageLogo">Bloom</b>}
        <div className="count">
          {String(Math.floor(Math.max(0, index) / 16) + 1).padStart(3, "0")} ·{" "}
          {String((Math.max(0, index) % 16) + 1).padStart(2, "0")}
        </div>
      </div>
      <nav className="pages" aria-label="Paneles">
        {views.map((n) => (
          <button key={n} aria-pressed={n === page} onClick={() => go(n)}>
            {n}
          </button>
        ))}
      </nav>
      {exercise !== undefined && (
        <Exercise
          key={"lesson-" + exercise}
          index={exercise}
          read={() => read(true)}
          close={() => practice(undefined)}
        />
      )}
      {scene >= 0 && (
        <div className="line banner">
          <b>CANCIÓN · {book.scenes[scene]?.title}</b>
          <span>Detén la canción para volver a editar tu sesión.</span>
        </div>
      )}
      {p.print && (
        <div className="line banner">
          Cosecha · {p.print.events.length} notas · el patrón queda en pausa
          {page !== "Jardín" && (
            <Button onClick={() => go("Jardín")}>Editar en piano roll</Button>
          )}
          <Button onClick={() => change({ print: undefined })}>
            Volver al patrón
          </Button>
        </div>
      )}
      <div key={epoch} inert={scene >= 0 && page !== "Sesión"}>
        {page === "Bloom en vivo" ? (
          <Instrument {...props} recordDock={stage ? recordDock : null} />
        ) : page === "Jardín" ? (
          <GardenPanel {...props} />
        ) : page === "Ritmo" ? (
          <Drums {...props} />
        ) : page === "Panel de sonido" ? (
          <Sound {...props} openDrums={() => go("Ritmo")} />
        ) : page === "Cultivo" ? (
          <Cultivate {...props} />
        ) : (
          <Session
            {...props}
            book={book}
            edit={edit}
            open={open}
            cue={cue}
            queued={queued}
            scene={scene}
            arrange={() => arrange()}
            bars={bars}
            setBars={setBars}
          />
        )}
      </div>
      {guide && (
        <Manual
          panel={page}
          exercise={exercise}
          onClose={() => read(false)}
          visit={(view, index) => {
            read(false);
            practice(view === "Invernadero" ? undefined : index);
            if (view === "Invernadero") screen(true);
            else {
              const target = views.find((x) => x === view);
              if (target) go(target);
              window.scrollTo(0, 0);
            }
          }}
        />
      )}
      {watch && (
        <Greenhouse
          {...props}
          paused={paused}
          themeColors={ink.colors}
          close={() => screen(false)}
          book={book}
          scene={scene}
          running={running}
          arrange={arrange}
        />
      )}
      <footer>
        <span role="status">{status || guides[page]}</span>
        <Inks ink={ink} />
        <b>WEB / {release}</b>
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

if (import.meta.env.MODE === "web" && "serviceWorker" in navigator) {
  // Only the published instrument has a cache. Portable HTML is already complete.
  navigator.serviceWorker.register("./garden-worker.js").catch(() => {});
}
