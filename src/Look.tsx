import { useLayoutEffect, useMemo, useState } from "react";
import { theme } from "@lofisons/kinu";
import { Segment } from "./kinu/parts";

/** Kinu's three palettes, by the names it gives them. */
const looks = [
  ["neutral", "Plata"],
  ["warm", "Orchid"],
  ["cool", "Frosted"],
] as const;
type Look = (typeof looks)[number][0];
const key = "mg-kinu";
function saved(): Look {
  try {
    const name = localStorage.getItem(key);
    return looks.find(([id]) => id === name)?.[0] ?? "neutral";
  } catch {
    return "neutral";
  }
}
const root = document.documentElement;
// Painted before the first frame, so no screen starts in another palette.
theme(root, saved());

/** Colours for the films, in the order that printRoom expects. */
function filmColors() {
  const style = getComputedStyle(root);
  return ["face", "ink", "peach", "ice", "lilac", "mint", "amber"].map((name) =>
    style.getPropertyValue("--" + name).trim(),
  );
}
export function useLook() {
  const [look, choose] = useState(saved);
  const colors = useMemo(() => {
    theme(root, look);
    return filmColors();
  }, [look]);
  useLayoutEffect(() => {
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
  return { look, set, colors };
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
