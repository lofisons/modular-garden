import { tr } from "./language";
import { finishWebM } from "./webm";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "#face";
import { createRoom, layouts, type Layout, type RoomState } from "./printRoom";
import { Prints, usePrint } from "./Prints";
import { titleOf, type Book } from "./project";
import { download } from "./files";
import type { Player } from "./player";
import type { Patch } from "./music";

const movieTypes = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/mp4",
  "video/webm",
];
function codec() {
  return typeof MediaRecorder === "function" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function"
    ? movieTypes.find((m) => MediaRecorder.isTypeSupported(m))
    : undefined;
}
function film(
  canvas: HTMLCanvasElement,
  player: Player,
  mimeType: string,
  title: string,
  onDone: (message: string) => void,
) {
  const context = player.ctx!,
    node = player.engine!.scope;
  const sound = context.createMediaStreamDestination();
  const stream = canvas.captureStream(24);
  let chunks: Blob[] = [];
  let size = 0,
    problem = false,
    limit = false,
    closed = false;
  node.connect(sound);
  for (const track of sound.stream.getAudioTracks()) stream.addTrack(track);
  function cleanup() {
    if (closed) return;
    closed = true;
    for (const track of stream.getTracks()) track.stop();
    node.disconnect(sound);
  }
  try {
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond:
        canvas.width * canvas.height < 1000000 ? 1150000 : 3100000,
      audioBitsPerSecond: 160000,
    });
    const began = context.currentTime;
    let seconds = 0;
    const stop = () => {
      seconds ||= context.currentTime - began;
      if (recorder.state !== "inactive") recorder.stop();
    };
    recorder.ondataavailable = ({ data }) => {
      if (!data.size) return;
      chunks.push(data);
      size += data.size;
      if (size > 240 * 1024 * 1024) {
        limit = true;
        stop();
      }
    };
    recorder.onerror = () => {
      problem = true;
      stop();
    };
    recorder.onstop = async () => {
      cleanup();
      if (problem || !size) {
        onDone(tr("No se pudo grabar el clip en este navegador."));
        return;
      }
      const suffix = mimeType.includes("mp4") ? ".mp4" : ".webm";
      const video = new Blob(chunks, { type: mimeType });
      download(
        await finishWebM(video, seconds).catch(() => video),
        title + suffix,
      );
      chunks = [];
      onDone(
        (limit ? tr("Límite del clip alcanzado. ") : "") +
          tr("Vídeo ") +
          suffix +
          " · " +
          (size / 1048576).toFixed(1) +
          " MB",
      );
    };
    recorder.start(1000);
    return { context, stop };
  } catch (e) {
    cleanup();
    throw e;
  }
}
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
  const recorder = useRef<ReturnType<typeof film> | undefined>(undefined);
  const [mime] = useState(codec);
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
    let timer = 0;
    const room = createRoom(canvas);
    function draw() {
      const data = state.current;
      const lazy = !player.engine || (document.hidden && !recorder.current);
      const start = performance.now();
      room.draw(data);
      timer = window.setTimeout(
        draw,
        lazy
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
  }, [player, layout, ink.print, light]);
  function video(song = false) {
    if (movie) {
      recorder.current?.stop();
      return;
    }
    if (!mime) return;
    if (song) arrange(true);
    else if (!running) toggle();
    try {
      recorder.current = film(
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
      say(tr("Grabando el máster y la imagen. Mantén visible esta pestaña."));
    } catch {
      say(tr("No se pudo empezar la grabación. Prueba otro navegador."));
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
        backgroundColor: ink.print.colors[0],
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
          {palettes && <Prints {...ink} />}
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
            <select
              className="ka-select"
              aria-label={tr("Formato de pantalla")}
              disabled={movie}
              value={layout}
              onChange={(e) => {
                frame(e.currentTarget.value as Layout);
                e.currentTarget.blur();
              }}
            >
              {Object.keys(layouts).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              className="ka-select"
              aria-label={tr("Tamaño de imagen y vídeo")}
              title={tr("El tamaño ligero usa menos memoria y conserva el mismo audio")}
              disabled={movie}
              value={light ? "small" : "full"}
              onChange={(e) => {
                resize(e.target.value === "small");
                e.currentTarget.blur();
              }}
            >
              <option value="full">
                {w} × {h}
              </option>
              <option value="small">
                {(w * 2) / 3} × {(h * 2) / 3} {tr("· Ligero")}
              </option>
            </select>
            <Button aria-expanded={palettes} onClick={() => mix(!palettes)}>
              {tr("Paletas")}
            </Button>
            <Button onClick={shot}>↓ PNG</Button>
            {mime && (
              <Button aria-pressed={movie} onClick={() => video()}>
                {movie ? tr("■ Guardar vídeo") : tr("● Grabar vídeo")}
              </Button>
            )}
            {mime && book.scenes.length > 0 && scene < 0 && !movie && (
              <Button onClick={() => video(true)}>{tr("● Vídeo de canción")}</Button>
            )}
            <Button onClick={full}>{tr("Pantalla completa")}</Button>
          </div>
          <span role="status">
            {message ||
              tr("Pulsa la ilustración para ocultar los controles. Vuelve a tocarla para mostrarlos.")}
            {!mime && tr(" Este navegador no ofrece grabación de vídeo.")}
          </span>
        </div>
      )}
    </dialog>
  );
}
