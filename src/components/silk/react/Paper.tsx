// The page on paper: a way of seeing the whole app, for whoever wants it.
// One sheet over everything, that no hand and no reader ever meets.
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { inksAt } from "../film/pen.ts";
import { paperTile, TILE } from "../film/paper.ts";

/** How strong the grain is over an app: text is read through it. */
export const FAINT = 0.3;
export function Paper({ on = true, strength = FAINT }: { on?: boolean; strength?: number }) {
  const node = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!on) return;
    const n = node.current!, root = document.documentElement; let last = "", url = "", gone = false;
    const lay = () => {
      const inks = inksAt(n), key = inks.ink + inks.ground + inks.dark; if (key === last) return; last = key;
      const tile = paperTile(inks), put = (b: Blob | null) => { if (!b || gone || key !== last) return; const old = url; url = URL.createObjectURL(b); n.style.backgroundImage = `url(${url})`; if (old) setTimeout(() => URL.revokeObjectURL(old), 500); };
      "convertToBlob" in tile ? void tile.convertToBlob().then(put) : tile.toBlob(put);
    };
    // one speck is about one point of the screen, however fine it is
    const size = () => (n.style.backgroundSize = `${TILE * Math.max(0.5, 1 / (devicePixelRatio || 1))}px`);
    // menus and dialogs open in the browser's top layer: the sheet is there too, and goes back on top of each
    const over = () => { if (!gone && n.isConnected && n.showPopover) { if (n.matches(":popover-open")) n.hidePopover(); n.showPopover(); } };
    const opened = (e: Event) => { if (e.target !== n && (e as ToggleEvent).newState === "open") queueMicrotask(over); };
    over(); document.addEventListener("beforetoggle", opened, true);
    size(); lay(); root.dataset.paper = "";
    const worn = new MutationObserver(lay), look = matchMedia("(prefers-color-scheme: dark)"); for (const at of [root, document.body]) worn.observe(at, { attributes: true, attributeFilter: ["style", "class", "data-theme"] });
    look.addEventListener("change", lay); addEventListener("resize", size);
    return () => { gone = true; document.removeEventListener("beforetoggle", opened, true); worn.disconnect(); look.removeEventListener("change", lay); removeEventListener("resize", size); delete root.dataset.paper; if (url) URL.revokeObjectURL(url); };
  }, [on]);
  return on ? createPortal(<div ref={node} className="paper-of" popover="manual" aria-hidden="true" style={{ opacity: strength }} />, document.body) : null;
}
