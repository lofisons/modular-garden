import { useLayoutEffect, useState } from "react";
import { theme } from "@lofisons/kinu";
import { Segment } from "./kinu/parts";

/** The garden's own palette, drawn in niwa.css, and Kinu's three.
 * They dress the instrument that a person plays. See Prints.tsx for films. */
const looks = [
  ["niwa", "Niwa"],
  ["neutral", "Plata"],
  ["warm", "Orchid"],
  ["cool", "Frosted"],
] as const;
type Look = (typeof looks)[number][0];
const key = "mg-kinu";
function saved(): Look {
  try {
    const name = localStorage.getItem(key);
    return looks.find(([id]) => id === name)?.[0] ?? "niwa";
  } catch {
    return "niwa";
  }
}
const root = document.documentElement;
function dress(look: Look) {
  theme(root, look === "niwa" ? "neutral" : look);
  root.dataset.theme = look;
}
// Painted before the first frame, so no screen starts in another palette.
dress(saved());

export function useLook() {
  const [look, choose] = useState(saved);
  useLayoutEffect(() => {
    dress(look);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", getComputedStyle(root).backgroundColor);
    window.dispatchEvent(new Event("garden:paint"));
  }, [look]);
  function set(next: Look) {
    choose(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      /* A preference can also last just this visit. */
    }
  }
  return { look, set };
}
export function Looks({ look, set }: ReturnType<typeof useLook>) {
  return (
    <div className="lf-row ka-segments looks" role="group" aria-label="Paleta">
      {looks.map(([id, name]) => (
        <Segment key={id} aria-pressed={look === id} onClick={() => set(id)}>
          {name}
        </Segment>
      ))}
    </div>
  );
}
