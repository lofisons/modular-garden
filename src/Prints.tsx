import { tr } from "./language";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Button, Segment } from "#face";
import {
  customReads,
  cardOn,
  loadChoice,
  pickerCards,
  readChoice,
  resolveScheme,
  withCustom,
  withMode,
  type SchemeChoice,
  type SchemeMode,
} from "./components/lofisounds/core/schemes";

/* Invernadero is what an audience sees: films, stills, and a performance that
   nobody is holding. It is always printed by lofisounds, in lofisounds'
   schemes. On the web a film starts in the ink of
   the instrument. A finish of Kinu never reaches it. */

/** Paper, ink, orange, sky, lilac, green and the register, as printRoom reads them. */
export type Print = {
  colors: string[];
  dark: boolean;
  name: string;
  /** It snows. */
  feast?: boolean;
};

/** Prints that were born in the garden. Two of them come out in December. */
export const own: Record<string, string[]> = {
  Navidad: [
    "#fbf0dc",
    "#0e4a3c",
    "#d9362b",
    "#86c1cf",
    "#f0705c",
    "#4aa565",
    "#f5b83d",
  ],
  Nochebuena: [
    "#0f3530",
    "#fbf0dc",
    "#e8432f",
    "#7fc3d1",
    "#f2806c",
    "#57b06f",
    "#f7c14b",
  ],
  Ume: [
    "#fbe5e3",
    "#6b174c",
    "#f4683f",
    "#6f9ee7",
    "#e792bd",
    "#34927a",
    "#ffa67e",
  ],
  Pino: [
    "#e9f2dc",
    "#104b44",
    "#f17136",
    "#57b6ae",
    "#d58bb3",
    "#87be52",
    "#f6b682",
  ],
};
const night = (name: string) => name === "Nochebuena";
const feast = (name: string) => name === "Navidad" || night(name);
type Choice = SchemeChoice & { own?: string };
type Card = { id: string; label: string; choice: Choice };
const key = "mg-print";

/** A film cannot change halfway because the system went dark. */
function still(choice: SchemeChoice): SchemeChoice {
  if (choice.mode !== "system") return choice;
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  return withMode(choice, dark ? "dark" : "light");
}
/** What dress asked for, where nothing can be stored. */
let asked: Choice | undefined;
function saved(): Choice {
  if (asked) return asked;
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? "null");
    if (kept)
      return {
        ...still(readChoice(kept)),
        ...(own[kept.own] && { own: kept.own }),
      };
    // On the web, films follow the ink of the instrument until one is chosen here.
    const before = JSON.parse(localStorage.getItem("mg-ink") ?? "null");
    if (before) return still(readChoice(before));
  } catch {
    /* A portable HTML can have no origin storage. */
  }
  return still(loadChoice());
}
function print(choice: Choice): Print {
  if (choice.own)
    return {
      colors: own[choice.own],
      dark: night(choice.own),
      name: choice.own,
      feast: feast(choice.own),
    };
  const { paper, ink, bands, reg, dark } = resolveScheme(
    choice.scheme,
    choice.mode as SchemeMode,
    choice,
  );
  const [orange, lilac, green, sky] = bands;
  return {
    colors: [paper, ink, orange, sky, lilac, green, reg],
    dark,
    name: choice.scheme,
  };
}
/** The next picture opens with snow. */
export function dress(name: "Navidad" | "Nochebuena" = "Navidad") {
  keep({
    ...withMode(saved(), night(name) ? "dark" : "light"),
    own: name,
  });
}
function keep(choice: Choice) {
  asked = choice;
  try {
    localStorage.setItem(key, JSON.stringify(choice));
  } catch {
    /* A preference can also last just this visit. */
  }
}
export function usePrint() {
  const [state, set] = useState(() => {
    const choice = saved();
    return { choice, print: print(choice) };
  });
  function choose(choice: Choice) {
    set({ choice, print: print(choice) });
    keep(choice);
  }
  return { ...state, choose };
}

const mixed = [
  ["paper", "Papel"],
  ["ink", "Tinta"],
  ["accent", "Acento"],
] as const;
export function Prints({ choice, choose }: ReturnType<typeof usePrint>) {
  const [mode, light] = useState<"light" | "dark">(
    choice.mode === "light" ? "light" : "dark",
  );
  const cards: Card[] = pickerCards(choice, mode).map((card) =>
    card.id === "custom" ? { ...card, label: tr("Tu mezcla") } : card,
  );
  const born = Object.keys(own)
    .filter((name) => night(name) === (mode === "dark"))
    .map((name) => ({
      id: name,
      label: tr(name),
      choice: { ...withMode(choice, mode), own: name },
    }));
  cards.unshift(...born.filter((c) => feast(c.id)));
  cards.push(...born.filter((c) => !feast(c.id)));
  const on = (card: Card) =>
    choice.own || card.choice.own
      ? choice.own === card.choice.own
      : cardOn({ ...card, choice: card.choice }, choice);
  // On a phone the shelf scrolls, so it opens on the chosen card.
  const shelf = useRef<HTMLDivElement>(null);
  useEffect(() => {
    shelf.current
      ?.querySelector("[aria-pressed=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [mode]);
  const mine = !choice.own && choice.scheme === "custom" && choice.custom;
  return (
    <section className="prints" aria-label={tr("Paletas de lofisounds")}>
      <div className="line">
        <div className="lf-row ka-segments" role="group" aria-label={tr("Luz")}>
          <Segment
            aria-pressed={mode === "light"}
            onClick={() => light("light")}
          >
            {tr("Claras")}
          </Segment>
          <Segment aria-pressed={mode === "dark"} onClick={() => light("dark")}>
            {tr("Oscuras")}
          </Segment>
        </div>
        {!mine && (
          <Button onClick={() => choose(withCustom(choice, {}))}>
            {choice.custom ? tr("Volver a tu mezcla") : tr("Mezclar la tuya")}
          </Button>
        )}
        {mine &&
          mixed.map(([part, label]) => (
            <label key={part}>
              {tr(label)}
              <input
                type="color"
                value={mine[part]}
                onChange={(e) =>
                  choose(withCustom(choice, { [part]: e.target.value }))
                }
              />
            </label>
          ))}
        {mine && !customReads(mine).reads && (
          <span role="alert">{tr("Separa más el papel y la tinta para leer.")}</span>
        )}
      </div>
      <div className="printCards" ref={shelf} role="group" aria-label={tr("Paleta")}>
        {cards.map((card) => {
          const [paper, ink, ...bands] = print(card.choice).colors;
          return (
            <button
              key={card.id}
              type="button"
              aria-pressed={on(card)}
              style={{ "--p": paper, "--k": ink } as CSSProperties}
              onClick={() => choose(card.choice)}
            >
              <b>{card.label}</b>
              <span aria-hidden="true">
                {bands.map((color, i) => (
                  <i key={i} style={{ background: color }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
