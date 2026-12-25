import {
  ACCENTS,
  channels,
  mended,
  PALETTES,
  tinted,
  type Palette,
  type Tint,
} from "./components/silk/core/palettes";

/* Every palette of Silk, the four that were born in the garden, and one's own.
   The web wears them, and so does Invernadero in both faces. */

export type { Palette, Tint };
export type Colours = {
  palette: string;
  /** One of Silk's accents, "propio" for the palette's own, or #rrggbb. */
  accent: string;
  custom: Tint;
  paper: boolean;
};

type Born = [paper: string, ink: string, tone: string, own: string[]];
const born: Record<string, [name: string, colours: Born]> = {
  navidad: [
    "Navidad",
    ["#fbf0dc", "#0e4a3c", "#d9362b", ["#d9362b", "#4aa565", "#f5b83d", "#86c1cf", "#f0705c"]],
  ],
  nochebuena: [
    "Nochebuena",
    ["#0f3530", "#fbf0dc", "#e8432f", ["#e8432f", "#57b06f", "#f7c14b", "#7fc3d1", "#f2806c"]],
  ],
  ume: [
    "Ume",
    ["#fbe5e3", "#6b174c", "#f4683f", ["#f4683f", "#6f9ee7", "#e792bd", "#34927a", "#ffa67e"]],
  ],
  pino: [
    "Pino",
    ["#e9f2dc", "#104b44", "#f17136", ["#f17136", "#57b6ae", "#d58bb3", "#87be52", "#f6b682"]],
  ],
};
/** Prints that were born in the garden. Two of them come out in December. */
export const own: Palette[] = Object.entries(born).map(
  ([id, [name, [paper, ink, tone, bands]]]) => {
    const p = tinted({ paper, ink, tone }, name);
    return {
      ...p,
      id,
      bands,
      channels: channels(bands, [p.tokens.stop], p.tokens.plate),
    };
  },
);
/** It snows. */
export const feast = (id: string) => id === "navidad" || id === "nochebuena";
export const palettes: Palette[] = [...PALETTES, ...own];

export const mine: Tint = { paper: "#fffaee", ink: "#2a1fd0", tone: "#ff6d1f" };
export const plain: Colours = {
  palette: "plata",
  accent: "naranja",
  custom: mine,
  paper: false,
};
const isHex = (v: unknown): v is string =>
  typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
/** What was kept, or what is missing or wrong in it as `other` has it. */
export function readColours(kept: unknown, other: Colours = plain): Colours {
  const k = (kept && typeof kept === "object" ? kept : {}) as Record<
    string,
    unknown
  >;
  const tint = (k.custom ?? {}) as Record<string, unknown>;
  const custom = { ...other.custom };
  for (const n of ["paper", "ink", "tone"] as const)
    if (isHex(tint[n])) custom[n] = tint[n];
  return {
    palette:
      k.palette === "propia" || palettes.some((p) => p.id === k.palette)
        ? (k.palette as string)
        : other.palette,
    accent:
      k.accent === "propio" ||
      isHex(k.accent) ||
      ACCENTS.some(([id]) => id === k.accent)
        ? (k.accent as string)
        : other.accent,
    custom,
    paper: typeof k.paper === "boolean" ? k.paper : other.paper,
  };
}
/** A palette by the name of its scheme, in the light that is asked for or the first it has. */
export function named(name: string, mode?: string): string | undefined {
  if (name === "navidad" && mode === "dark") return "nochebuena";
  const has = (id: string) => palettes.some((p) => p.id === id);
  if (has(name)) return name;
  return [mode, "light", "dark"].map((m) => `${name}-${m}`).find(has);
}
/** A scheme that was chosen before Silk, or on the site. It keeps its own accent. */
export function fromScheme(kept: unknown, dark: boolean): Colours | undefined {
  if (!kept || typeof kept !== "object") return;
  const { scheme, mode, custom, own } = kept as Record<string, unknown>;
  const its = { ...plain, accent: "propio" };
  const before = typeof own === "string" ? own.toLowerCase() : "";
  if (born[before]) return { ...its, palette: before };
  if (scheme === "custom") {
    const c = (custom ?? {}) as Record<string, unknown>;
    if (!isHex(c.paper) || !isHex(c.ink)) return;
    const tone = isHex(c.accent) ? c.accent : mine.tone;
    return {
      ...its,
      palette: "propia",
      custom: { paper: c.paper, ink: c.ink, tone },
    };
  }
  const light = mode === "system" ? (dark ? "dark" : "light") : String(mode);
  const palette = named(String(scheme), light);
  return palette ? { ...its, palette } : undefined;
}
export function stored(name: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(name) ?? "null");
  } catch {
    return null; // A portable HTML can have no origin storage.
  }
}
export function keep(name: string, value: unknown) {
  try {
    if (value === undefined) localStorage.removeItem(name);
    else localStorage.setItem(name, JSON.stringify(value));
  } catch {
    /* A preference can also last just this visit. */
  }
}
/** The palette and the accent that is worn over it, by its id. */
export function worn(c: Colours): { palette: Palette; accent: string } {
  const p =
    c.palette === "propia"
      ? tinted(mended(c.custom))
      : (palettes.find((p) => p.id === c.palette) ?? PALETTES[0]);
  if (isHex(c.accent))
    return {
      palette: {
        ...p,
        accents: [
          { ...p.accents[0], id: "mano", name: c.accent, tone: c.accent },
          ...p.accents,
        ],
      },
      accent: "mano",
    };
  return {
    palette: p,
    accent: p.accents.some((a) => a.id === c.accent)
      ? c.accent
      : p.accents[0].id,
  };
}
