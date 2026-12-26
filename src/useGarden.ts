import { tr } from "./language";
import { useEffect, useMemo, useRef, useState } from "react";
import { seedByName, examples } from "./examples";
import { exportMusic } from "./bounce";
import { loadBank } from "./bank";
import { presets, type Patch } from "./music";
import { empty } from "./roots";
import { lengthOf, titleOf, type Book } from "./project";
import {
  restore,
  loadLarge,
  fromHash,
  autosave,
  previousKey,
  putBook,
} from "./files";
import { Player } from "./player";
import { carolBook, carols, round } from "./carols";
import { dress } from "./Prints";

/* The session behind both faces: the web in Silk (web/) and the desktop
   in Kinu (desktop/). Each face only draws it. */

export const views = [
  "Bloom en vivo",
  "Jardín",
  "Ritmo",
  "Platos",
  "Panel de sonido",
  "Cultivo",
  "Sesión",
] as const;
/** What #seed=navidad offers. */
export const winter: Book = carolBook(carols[0]);
export type View = (typeof views)[number];
export const guides: Record<View, string> = {
  "Bloom en vivo":
    "Mantén E y 1. Añade F para una novena y S para una séptima mayor. Conecta Ensamble para sumar instrumentos.",
  Jardín:
    "Pulsa Capturar → 6 · 4 · 1 · 5 → Terminar → Tocar. Elige una pista en el mezclador para tocar encima.",
  Ritmo:
    "Pulsa un paso, ajusta su acento o repártelo con Giro. Z X C V y A S D F tocan los pads.",
  Platos:
    "Pon un disco en cada lado y muévelos con la mano. Van a tiempo con el jardín y el crossfader los mezcla.",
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
export type GardenSession = ReturnType<typeof useGarden>;
export function useGarden() {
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
  const [status, say] = useState(boot.warning ?? "");
  const [bars, setBars] = useState(Math.max(8, lengthOf(book.patch)));
  const [history, remember] = useState<Book[]>([]),
    [redo, forward] = useState<Book[]>([]);
  const gesture = useRef(false);
  const p = scene >= 0 ? (book.scenes[scene]?.patch ?? book.patch) : book.patch;
  const patchPreset = useMemo(
    () =>
      p.kit || p.garden || p.print || p.decks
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
        say(tr("No pude abrir la sesión anterior. Prueba con tu copia .garden.")),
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
        const name = hash.slice(6);
        preview(name === "navidad" ? winter : seedByName(name));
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
                  ? tr("Este navegador no abre enlaces comprimidos. Pide una copia .garden.")
                  : tr("El enlace no se pudo leer. Tu sesión está intacta."),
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
        say(tr("Guarda una copia .garden. No hay espacio para el autoguardado.")),
      );
    const handle = setTimeout(write, 180);
    window.addEventListener("pagehide", write);
    return () => {
      clearTimeout(handle);
      window.removeEventListener("pagehide", write);
    };
  }, [ready, book]);
  useEffect(() => {
    // Until it arrives, a recorded sound is played by an oscillator.
    loadBank().catch(() =>
      say(tr("No se cargaron los sonidos grabados. Revisa la conexión y recarga.")),
    );
  }, []);
  useEffect(() => {
    player.onAudioPause = pause;
    player.onOverload = () =>
      say(tr("Hay demasiadas voces a la vez. Acorta las notas o baja Release."));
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
  /** Take a book that the player's conductor is already playing. */
  function adopt(next: Book, undoable: boolean) {
    const before = latest.current;
    if (undoable) {
      remember((h) => [...h.slice(-49), before]);
      forward([]);
    }
    latest.current = next;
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
      say(tr("Detén la canción para editar el jardín."));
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
      say(tr("Toma guardada al salir de Bloom."));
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
        !["Mi jardín", tr("Mi jardín")].includes(before.title))
    ) {
      void putBook(before, previousKey).catch(() =>
        say(
          tr("No pude guardar el respaldo local. Deshacer recupera la sesión anterior."),
        ),
      );
    }
    remember((h) => [...h.slice(-49), before]);
    forward([]);
    commit(value);
    setBars(lengthOf(value.patch));
    say(tr("Abierto · ") + value.title + tr(" · pulsa Tocar"));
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
    say(next ? tr("Cambio recuperado") : tr("Cambio deshecho"));
  }
  function arrange(once = false) {
    if (scene >= 0) {
      stop();
      return;
    }
    stop();
    startSong(latest.current, once);
  }
  /** Carols one after another, with snow in Invernadero, until somebody stops. */
  function festive() {
    const list = round();
    open(carolBook(list[0]));
    dress();
    screen(true);
    const sing = (i: number) => {
      const next = carolBook(list[i]);
      commit(next);
      startSong(next, true, () => sing((i + 1) % list.length));
      say(tr("Modo Navidad · ") + next.title);
    };
    sing(0);
  }
  function startSong(book: Book, once = false, then?: () => void) {
    if (!book.scenes.length) return;
    const { scenes, repeat } = book;
    player.run(tick, {
      scenes,
      repeat: once ? false : repeat,
      select: selectScene,
      done: () => {
        stop();
        if (then) then();
        else say(tr("Canción terminada."));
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
      say(tr("Escena · ") + s.title);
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
        say(tr("Silencio · Esc"));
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
      say(e instanceof Error ? e.message : tr("Error de exportación"));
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
  return {
    adopt,
    arrange,
    bars,
    begin,
    book,
    busy,
    change,
    closeIncoming,
    cue,
    dock,
    edit,
    end,
    epoch,
    exercise,
    festive,
    focusKeys,
    focused,
    go,
    guide,
    history,
    incoming,
    index,
    latest,
    open,
    p,
    page,
    patchPreset,
    paused,
    player,
    practice,
    queued,
    read,
    ready,
    recordDock,
    redo,
    restart,
    run,
    running,
    save,
    say,
    scene,
    screen,
    seal,
    setBars,
    stage,
    startSong,
    status,
    stop,
    tick,
    toggle,
    undo,
    wait,
    watch,
  };
}
