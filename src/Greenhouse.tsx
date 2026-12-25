import { tr } from "./language";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Choose, movies, Shelf } from "#face";
import {
  layouts,
  machines,
  Room,
  type Layout,
  type Machine,
  type RoomState,
} from "./stage";
import { usePrint } from "./Prints";
import { keep, stored } from "./palettes";
import { titleOf, type Book } from "./project";
import { download } from "./files";
import type { Movies } from "./film";
import type { Player } from "./player";
import type { Patch } from "./music";

type Props = {
  paused: boolean;
  close: () => void;
  book: Book;
  p: Patch;
  tick: number;
  scene: number;
  running: boolean;
  player: Player;
  toggle: () => void;
  arrange: (once?: boolean) => void;
};
export function Greenhouse({
  paused,
  close,
  book,
  p,
  tick,
  scene,
  running,
  player,
  toggle,
  arrange,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const [layout, frame] = useState<Layout>(() =>
    innerHeight / innerWidth > 1.32
      ? "9:16"
      : innerHeight / innerWidth > 0.9
        ? "1:1"
        : "16:9",
  );
  const ink = usePrint();
  const [palettes, mix] = useState(false);
  const [movie, record] = useState(false);
  const [clean, hide] = useState(false);
  const [message, say] = useState("");
  const recorder = useRef<ReturnType<Movies["film"]> | undefined>(undefined);
  const [mime] = useState(() => movies?.codec());
  const [machine, wire] = useState<Machine>(
    () => machines.find((m) => m === stored("mg-machine")) ?? "garden",
  );
  const [camera, follow] = useState(true);
  const [light, resize] = useState(() => innerWidth <= 680);
  const { w, h } = layouts[layout];
  const scale = light ? 2 / 3 : 1;
  const current: RoomState = {
    player,
    patch: p,
    book,
    tick,
    scene,
    print: ink.print,
    layout,
    machine,
    camera,
    still: matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
  const state = useRef(current);
  state.current = current;
  useLayoutEffect(() => {
    const root = dialog.current!;
    root.showModal();
    const alreadyFull = !!document.fullscreenElement;
    function changed() {
      if (!document.fullscreenElement) hide(false);
    }
    document.addEventListener("fullscreenchange", changed);
    return () => {
      recorder.current?.stop();
      document.removeEventListener("fullscreenchange", changed);
      if (!alreadyFull && document.fullscreenElement)
        void document.exitFullscreen().catch(() => {});
      root.close();
    };
  }, []);
  useEffect(() => {
    if (recorder.current?.context !== player.ctx || !running)
      recorder.current?.stop();
  }, [running, player.ctx]);
  useLayoutEffect(() => {
    const canvas = surface.current!;
    let timer = 0,
      quiet = 0,
      last: unknown[] = [];
    // Letters come in later than the first drawing.
    const room = new Room(() => (quiet = 0));
    function draw() {
      const data = state.current;
      const lazy = !player.engine || (document.hidden && !recorder.current);
      const start = performance.now();
      const { print, book, patch, machine, camera } = data;
      const now = [print, book, patch, machine, camera];
      // With nothing to hear, the arm goes back and then nothing moves.
      const same = !player.engine && now.every((x, i) => x === last[i]);
      quiet = same ? quiet + 1 : 0;
      last = now;
      if (quiet < 30) room.draw(canvas, data);
      timer = window.setTimeout(
        draw,
        lazy && !(quiet < 30 && !player.engine && !data.still)
          ? 180
          : data.still
            ? 166
            : Math.max(8, 1000 / 30 - (performance.now() - start)),
      );
    }
    draw();
    return () => {
      clearTimeout(timer);
      room.close();
    };
  }, [player, layout, light]);
  function video(song = false) {
    if (movie) {
      recorder.current?.stop();
      return;
    }
    if (!mime || !movies) return;
    if (song) arrange(true);
    else if (!running) toggle();
    try {
      recorder.current = movies.film(
        surface.current!,
        player,
        mime,
        titleOf(book.title),
        (msg) => {
          record(false);
          recorder.current = undefined;
          say(msg);
        },
      );
      record(true);
      say("Grabando el máster y la imagen. Mantén visible esta pestaña.");
    } catch {
      say("No se pudo empezar la grabación. Prueba otro navegador.");
    }
  }
  function shot() {
    surface.current?.toBlob((blob) => {
      if (blob) download(blob, titleOf(book.title) + ".png");
    });
  }
  async function full() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen();
        hide(true);
      }
    } catch {
      hide(true);
    }
  }
  return (
    <dialog
      className="greenhouse"
      aria-label={tr("Invernadero")}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (clean) hide(false);
        else close();
      }}
      style={{
        backgroundColor: ink.print.inks.ground,
      }}
    >
      <button
        className="printScreen"
        onClick={() => hide(!clean)}
        aria-label={clean ? tr("Mostrar controles") : tr("Ocultar controles")}
      >
        <canvas
          ref={surface}
          width={Math.round(w * scale)}
          height={Math.round(h * scale)}
          aria-label={tr("Tornamesa, osciloscopio del máster, conexiones, teclado y mezcla en tiempo real")}
        />
      </button>
      {!clean && (
        <div className="watchBar">
          {palettes && <Shelf {...ink} />}
          <div className="line">
            <Button onClick={close}>{tr("← Volver")}</Button>
            {paused && (
              <Button onClick={() => player.resume()}>{tr("Reactivar audio")}</Button>
            )}
            <Button variant="primary" onClick={toggle}>
              {running ? tr("Detener") : tr("Tocar")}
            </Button>
            {book.scenes.length > 0 && (
              <Button
                aria-pressed={scene >= 0}
                disabled={movie}
                onClick={() => arrange()}
              >
                {scene >= 0 ? tr("Parar canción") : tr("Tocar canción")}
              </Button>
            )}
            <Choose
              label={tr("Formato de pantalla")}
              disabled={movie}
              value={layout}
              options={Object.keys(layouts).map((s) => [s as Layout, s])}
              onChange={frame}
            />
            <Choose
              label={tr("Instrumento en escena")}
              value={machine}
              options={[
                ["garden", tr("Jardín MG–02")],
                ["analog", tr("Modular MG–01")],
                ["turnos", tr("Por turnos")],
              ]}
              onChange={(next) => {
                wire(next);
                keep("mg-machine", next);
              }}
            />
            <Choose
              label={movies ? "Tamaño de imagen y vídeo" : tr("Tamaño de imagen")}
              title={tr("El tamaño ligero usa menos memoria y conserva el mismo audio")}
              disabled={movie}
              value={light ? "small" : "full"}
              options={[
                ["full", `${w} × ${h}`],
                ["small", `${(w * 2) / 3} × ${(h * 2) / 3} ${tr("· Ligero")}`],
              ]}
              onChange={(size) => resize(size === "small")}
            />
            <Button
              aria-pressed={camera}
              disabled={ink.print.feast}
              title={tr("Se acerca cada ocho compases a lo que suena")}
              onClick={() => follow(!camera)}
            >
              {tr("Cámara")}
            </Button>
            <Button aria-expanded={palettes} onClick={() => mix(!palettes)}>
              {tr("Paletas")}
            </Button>
            <Button onClick={shot}>↓ PNG</Button>
            {mime && (
              <Button aria-pressed={movie} onClick={() => video()}>
                {movie ? "■ Guardar vídeo" : "● Grabar vídeo"}
              </Button>
            )}
            {mime && book.scenes.length > 0 && scene < 0 && !movie && (
              <Button onClick={() => video(true)}>● Vídeo de canción</Button>
            )}
            <Button onClick={full}>{tr("Pantalla completa")}</Button>
          </div>
          <span role="status">
            {message ||
              tr("Pulsa la ilustración para ocultar los controles. Vuelve a tocarla para mostrarlos.")}
            {movies && !mime && " Este navegador no ofrece grabación de vídeo."}
          </span>
        </div>
      )}
    </dialog>
  );
}
