import { tr } from "../language";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  Accents,
  Check,
  Dialog,
  Key,
  PaletteCards,
  PaletteEditor,
  Paper,
} from "../components/silk/react";
import { mended, PALETTES, tinted } from "../components/silk/core/palettes";
import {
  fromScheme,
  keep,
  palettes,
  plain,
  readColours,
  stored,
  worn,
  type Colours,
} from "../palettes";
import { worldKey } from "../Prints";

/* The colours of the instrument on the web: any palette of Silk, one's own,
   and the accent over it. They are kept with their paints, so that the first
   script of index.html dresses the page before any module loads. */

/** What the site of lofisons keeps: its choice in Silk, or the scheme of before. */
const sites = ["lofisons-silk", "lofisons-scheme"];
function ofSite(dark: boolean): Colours {
  const kept = stored(sites[0]) as { palette?: string; tint?: unknown } | null;
  if (kept?.palette) return readColours({ ...kept, custom: kept.tint });
  return fromScheme(stored(sites[1]), dark) ?? plain;
}
const BANDS = Math.max(...PALETTES.map((p) => p.bands.length));

/** The tokens of Silk, by their names on the page. */
export function paints(colours: Colours) {
  const { palette, accent } = worn(colours);
  const a =
    palette.accents.find((x) => x.id === accent) ?? palette.accents[0];
  const out: Record<string, string> = {
    ...palette.tokens,
    tone: a.tone,
    live: a.live,
    drift: a.drift,
  };
  palette.channels.forEach((c, i) => (out["channel-" + i] = c));
  // A palette with fewer bands goes round them: none of another's stays behind.
  for (let i = 0; i < BANDS; i++)
    out["band-" + i] = palette.bands[i % palette.bands.length];
  return {
    dark: palette.dark,
    vars: Object.fromEntries(
      Object.entries(out).map(([name, value]) => ["--" + name, value]),
    ),
  };
}
type Kept = { colours: Colours; mine: boolean };
/** One's own choice, the one made before Silk, the site's, or Plata. */
function readKept(dark: boolean): Kept {
  const kept = stored(worldKey) as { mine?: boolean } | null;
  if (kept && kept.mine !== false)
    return { colours: readColours(kept), mine: true };
  const before = fromScheme(stored("mg-ink"), dark);
  if (before) return { colours: before, mine: true };
  return { colours: ofSite(dark), mine: false };
}
export function useInk() {
  const [media] = useState(() => matchMedia("(prefers-color-scheme: dark)"));
  const [kept, set] = useState(() => readKept(media.matches));
  const { colours, mine } = kept;
  const look = useMemo(() => paints(colours), [colours]);
  useEffect(() => {
    // The site's setting is followed until the instrument has its own.
    const again = () => set(readKept(media.matches));
    const storage = (e: StorageEvent) => {
      if (!e.key || sites.includes(e.key) || e.key === worldKey) again();
    };
    media.addEventListener("change", again);
    window.addEventListener("storage", storage);
    return () => {
      media.removeEventListener("change", again);
      window.removeEventListener("storage", storage);
    };
  }, [media]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    for (const [name, value] of Object.entries(look.vars))
      root.style.setProperty(name, value);
    root.style.setProperty("color-scheme", look.dark ? "dark" : "light");
    root.dataset.palette = colours.palette;
    root.classList.toggle("dark", look.dark);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", look.vars["--ground"]);
    keep(worldKey, { ...colours, mine, ...look });
    window.dispatchEvent(new Event("garden:paint"));
  }, [look, colours, mine]);
  return {
    colours,
    mine,
    dark: look.dark,
    choose: (change: Partial<Colours>) =>
      set({ colours: { ...colours, ...change }, mine: true }),
    follow() {
      keep("mg-ink", undefined);
      keep(worldKey, undefined);
      set({ colours: ofSite(media.matches), mine: false });
    },
  };
}
export type Ink = ReturnType<typeof useInk>;

/** A palette keeps its own name; only its light and the seasons are words. */
const called = (name: string) =>
  tr(name).replace(/(claro|oscuro)$/, (word) => tr(word));

/** What is chosen, wherever it is chosen: the instrument and its films. */
export function Colouring({
  colours,
  choose,
}: {
  colours: Colours;
  choose: (change: Partial<Colours>) => void;
}) {
  const { palette } = worn(colours);
  const own = {
    ...tinted(mended(colours.custom)),
    id: "propia",
    name: tr("Tu mezcla"),
  };
  return (
    <div className="stack colouring">
      <div className="entry">
        <span className="legend">{tr("Acento")}</span>
        <Accents
          label={tr("Acento")}
          palette={palette}
          value={colours.accent}
          own
          onValueChange={(accent) => choose({ accent })}
        />
      </div>
      <Check
        label={tr("Papel")}
        checked={colours.paper}
        onCheckedChange={(paper) => choose({ paper })}
      />
      {colours.palette === "propia" && (
        <PaletteEditor
          label={tr("Tu mezcla")}
          value={colours.custom}
          onValueChange={(custom) => choose({ custom, accent: "propio" })}
        />
      )}
      <PaletteCards
        label={tr("Paleta")}
        palettes={[
          ...palettes.map((p) => ({ ...p, name: called(p.name) })),
          own,
        ]}
        value={colours.palette}
        onValueChange={(id) => choose({ palette: id })}
      />
    </div>
  );
}

export function Inks({ ink }: { ink: Ink }) {
  const [open, show] = useState(false);
  return (
    <>
      <Key
        voice="quiet"
        icon="drop"
        aria-label={tr("Colores")}
        title={tr("Colores")}
        onClick={() => show(true)}
      />
      <Paper on={ink.colours.paper} />
      <Dialog
        title={tr("Colores del jardín")}
        note={tr("Invernadero empieza con los mismos, hasta que elijas otros allí.")}
        size="wide"
        open={open}
        onOpenChange={show}
        foot={
          <>
            <Key voice="quiet" disabled={!ink.mine} onClick={ink.follow}>
              {tr("Seguir a lofisons")}
            </Key>
            <Key voice="primary" onClick={() => show(false)}>
              {tr("Listo")}
            </Key>
          </>
        }
      >
        <Colouring colours={ink.colours} choose={ink.choose} />
      </Dialog>
    </>
  );
}
