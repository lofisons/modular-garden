import { tr } from "../src/language";
import { told } from "./english";
import { useEffect, useLayoutEffect, useRef } from "react";
import { layouts, machines, Room, type Machine, type RoomState } from "../src/stage";
import { stored } from "../src/palettes";
import type { Print } from "../src/Prints";
import type { GardenSession } from "../src/useGarden";
import type { Deck, Entry } from "./deck";

const { w, h, m: left } = layouts["16:9"];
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
          say: [...new Set(same.map((e) => told(e.say)))].join("  /  "),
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
  const state = useRef<RoomState>(undefined!);
  state.current = {
    player,
    patch: garden.p,
    book: garden.book,
    tick: garden.index,
    scene: garden.scene,
    print,
    layout: "16:9",
    machine:
      machines.find((m): m is Machine => m === stored("mg-machine")) ??
      "turnos",
    who: deck.onAir?.dj,
    still: matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
  useLayoutEffect(() => {
    const root = dialog.current!;
    root.showModal();
    return () => root.close();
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
    const room = new Room();
    const reader = new Reader();
    let timer = 0;
    /** What they say goes on a slip at the foot of the sheet, over any shot. */
    function caption() {
      const said = reader.next(deck.log, Date.now(), state.current.still);
      if (!said) return;
      const g = canvas.getContext("2d")!,
        { inks } = state.current.print,
        y = 1022;
      g.save();
      g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      g.font = '600 20px "Geist Mono",monospace';
      const bar = String(said.line.bar + 1).padStart(3, "0") + "  ";
      const typing = said.text.length < said.line.say.length;
      const room = w - left * 2 - 40,
        full = Math.min(room, g.measureText(bar + said.line.say).width);
      g.fillStyle = inks.ground;
      g.fillRect(left, y, full + 44, 40);
      g.strokeStyle = inks.ink;
      g.lineWidth = 1.5;
      g.strokeRect(left, y, full + 44, 40);
      g.fillStyle = inks.tone;
      g.fillRect(left, y, 6, 40);
      g.fillStyle = inks.ink;
      g.textAlign = "left";
      g.textBaseline = "alphabetic";
      g.fillText(bar + said.text, left + 20, y + 27, room);
      if (typing)
        g.fillRect(
          left + 24 + Math.min(room, g.measureText(bar + said.text).width),
          y + 11,
          10,
          19,
        );
      g.restore();
    }
    function draw() {
      const start = performance.now();
      room.draw(canvas, state.current);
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
  }, [player, deck]);
  return (
    <dialog
      ref={dialog}
      className="onAir"
      aria-label={tr("Al aire")}
      style={{ backgroundColor: print.inks.ground }}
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
        aria-label={tr("El jardín al aire, dibujado en Silk")}
      />
      {garden.paused && (
        <p role="alert">{tr("Haz clic para dejar salir el sonido.")}</p>
      )}
    </dialog>
  );
}
