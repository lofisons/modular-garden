import { finishWebM } from "./webm";
import { download } from "./files";
import type { Player } from "./player";

/* Films Greenhouse with the sound of the master. Only the desktop face offers
   it, through "movies" in #face, so its texts are in Spanish. */

const movieTypes = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/mp4",
  "video/webm",
];
export function codec() {
  return typeof MediaRecorder === "function" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function"
    ? movieTypes.find((m) => MediaRecorder.isTypeSupported(m))
    : undefined;
}
export function film(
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
        onDone("No se pudo grabar el clip en este navegador.");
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
        (limit ? "Límite del clip alcanzado. " : "") +
          "Vídeo " +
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
export type Movies = { codec: typeof codec; film: typeof film };
