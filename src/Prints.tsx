import { useState } from "react";
import {
  feast,
  fromScheme,
  keep,
  plain,
  readColours,
  stored,
  worn,
  type Colours,
} from "./palettes";
import { inksOf, type Inks } from "./components/silk/film/pen";

/* Invernadero is what an audience sees: films, stills, and a performance that
   nobody is holding. It is always printed by Silk, in any of its palettes. On
   the web a film starts in the colours of the instrument. A finish of Kinu
   never reaches it. */

export type Print = {
  inks: Inks;
  /** It snows. */
  feast: boolean;
  /** The grain of the sheet. */
  paper: boolean;
};
const key = "mg-film";
/** What the instrument on the web wears. */
export const worldKey = "mg-silk";

/** What dress asked for, where nothing can be stored. */
let asked: Colours | undefined;
function saved(): Colours {
  if (asked) return asked;
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  // The scenes have their paper unless somebody takes it off.
  const start = { ...plain, paper: true };
  const kept = stored(key);
  if (kept) return readColours(kept, start);
  const before =
    fromScheme(stored("mg-print"), dark) ??
    (stored(worldKey) ? readColours(stored(worldKey)) : undefined) ??
    fromScheme(stored("mg-ink"), dark);
  return { ...start, ...before, paper: true };
}
export function print(c: Colours): Print {
  const { palette, accent } = worn(c);
  return {
    inks: inksOf(palette, accent),
    feast: feast(c.palette),
    paper: c.paper,
  };
}
function set(choice: Colours) {
  asked = choice;
  keep(key, choice);
}
/** The next picture opens with snow. */
export function dress(palette: "navidad" | "nochebuena" = "navidad") {
  set({ ...saved(), palette, accent: "propio" });
}
export function usePrint() {
  const [state, show] = useState(() => {
    const colours = saved();
    return { colours, print: print(colours) };
  });
  function choose(change: Partial<Colours>) {
    const colours = { ...state.colours, ...change };
    show({ colours, print: print(colours) });
    set(colours);
  }
  return { ...state, choose };
}
