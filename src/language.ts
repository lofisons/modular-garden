/* The instrument is written in Spanish, and Spanish is the key of every text.
   A text without a translation shows as it was written. Names that a project
   keeps (panels, scales, modes, voices) stay in Spanish inside the file and
   are translated only where they are drawn. */

export type Language = "es" | "en";
const key = "mg-language";
let words: Record<string, string> = {};
let current: Language = "es";
export const language = () => current;

/** The text in the language of the player. `en` is for a word with two senses. */
export function tr(text: string, en?: string) {
  if (current === "es") return text;
  const core = text.trim();
  return text.replace(core, () => en ?? words[core] ?? core);
}
export function speak(next: Language, keep = true) {
  current = next;
  document.documentElement.lang = next;
  document
    .querySelector("meta[name=description]")
    ?.setAttribute(
      "content",
      tr(
        "Toca acordes, inventa ritmos y graba canciones en tu navegador. Modular Garden de lofisons guarda la música en tu dispositivo.",
      ),
    );
  if (!keep) return;
  try {
    localStorage.setItem(key, next);
  } catch {
    /* A portable HTML can have no storage. */
  }
}
/** ?lang=en in the link, then the last choice, then the browser. Only the web
    brings a dictionary, so the desktop edition stays in Spanish. */
export function greet(dictionary: Record<string, string>) {
  words = dictionary;
  const known = (s: string | null | undefined): s is Language =>
    s === "es" || s === "en";
  const url = new URL(location.href);
  const asked = url.searchParams.get("lang");
  if (known(asked)) {
    speak(asked);
    url.searchParams.delete("lang");
    try {
      history.replaceState(null, "", url);
    } catch {}
    return;
  }
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(key);
  } catch {}
  speak(
    known(kept) ? kept : /^es\b/i.test(navigator.language) ? "es" : "en",
    false,
  );
}
