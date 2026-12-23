import { useEffect, useLayoutEffect, useRef } from "react";
import { createRoom, layouts, type RoomState } from "../src/printRoom";
import type { Print } from "../src/Prints";
import type { GardenSession } from "../src/useGarden";
import type { Deck, Entry } from "./deck";

const { w, h, left } = layouts["16:9"];
const hold = 2400;

/** Read the log out loud, one line at a time, as if it were being typed. */
class Reader {
  private seen = Date.now();
  private line?: Entry;
  private began = 0;
  next(log: Entry[], now: number, still: boolean) {
    const typing = this.line ? this.line.say.length * 34 : 0;
    if (!this.line || now - this.began > typing + hold / 2) {
      const next = log.find((e) => e.at > this.seen && !e.failed);
      const same = log.filter((e) => e.at === next?.at && !e.failed);
      if (next) {
        // Orders that land together share a line.
        this.line = {
          ...next,
          say: [...new Set(same.map((e) => e.say))].join("  /  "),
        };
        this.seen = next.at;
        this.began = now;
      }
    }
    if (!this.line) return undefined;
    const typed = still ? Infinity : Math.floor((now - this.began) / 34);
    return { line: this.line, text: this.line.say.slice(0, typed) };
  }
}

export function Air({
  garden,
  deck,
  print,
  close,
}: {
  garden: GardenSession;
  deck: Deck;
  print: Print;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const { player } = garden;
  const leave = useRef(close);
  leave.current = close;
  const state = useRef<RoomState>(undefined!);
  state.current = {
    player,
    patch: garden.p,
    book: garden.book,
    tick: garden.index,
    scene: garden.scene,
    print,
    layout: "16:9",
    still: matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
  useLayoutEffect(() => {
    const root = dialog.current!;
    root.showModal();
    // The first Esc of a full screen belongs to the browser. One is enough.
    const left = () => {
      if (!document.fullscreenElement) leave.current();
    };
    document.addEventListener("fullscreenchange", left);
    return () => {
      document.removeEventListener("fullscreenchange", left);
      root.close();
    };
  }, []);
  useEffect(() => {
    // A show lasts longer than the patience of a screen.
    let lock: WakeLockSentinel | undefined,
      gone = false;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock?.request("screen").then(
        (l) => (gone ? void l.release() : (lock = l)),
        () => {},
      );
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => {});
    };
  }, []);
  useLayoutEffect(() => {
    const canvas = surface.current!;
    const room = createRoom(canvas);
    const reader = new Reader();
    let timer = 0;
    function caption() {
      const g = canvas.getContext("2d")!;
      const now = Date.now();
      const [, ink, orange] = state.current.print.colors;
      g.save();
      g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      const y = 1050;
      let x = left;
      if (deck.onAir) {
        g.fillStyle = orange;
        g.strokeStyle = ink;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x + 9, y - 10, 8, 0, 7);
        g.fill();
        g.stroke();
        g.fillStyle = ink;
        g.textAlign = "left";
        g.font = '400 30px "Dela Gothic One",sans-serif';
        g.fillText(deck.onAir.dj, x + 32, y, 420);
        x += 32 + Math.min(420, g.measureText(deck.onAir.dj).width) + 48;
      }
      const said = reader.next(deck.log, now, state.current.still);
      if (said) {
        g.fillStyle = ink;
        g.textAlign = "left";
        g.font = '600 20px "Geist Mono Variable","Geist Mono",monospace';
        const text =
          String(said.line.bar + 1).padStart(3, "0") + "  " + said.text;
        const room = w - left - x - 20;
        g.fillText(text, x, y - 3, room);
        if (said.text.length < said.line.say.length)
          g.fillRect(
            x + Math.min(room, g.measureText(text).width) + 5,
            y - 20,
            11,
            21,
          );
      }
      g.restore();
    }
    function draw() {
      const start = performance.now();
      room.draw(state.current);
      caption();
      timer = window.setTimeout(
        draw,
        Math.max(8, 1000 / 30 - (performance.now() - start)),
      );
    }
    draw();
    return () => {
      clearTimeout(timer);
      room.close();
    };
  }, [player, deck, print]);
  return (
    <dialog
      ref={dialog}
      className="onAir"
      aria-label="Al aire"
      style={{ backgroundColor: print.colors[0] }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        close();
      }}
      onClick={() => player.resume()}
    >
      <canvas
        ref={surface}
        width={w}
        height={h}
        aria-label="El jardín al aire, dibujado en lofisounds"
      />
      {garden.paused && (
        <p role="alert">Haz clic para dejar salir el sonido.</p>
      )}
    </dialog>
  );
}
