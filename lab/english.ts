import web from "../src/english.json";
import own from "../native/english.json";
import { greet, language } from "../src/language";

/* What the agents did, in the language of whoever watches. The deck writes in
   Spanish. In a key `{}` stands for anything, `{n}` for a figure or a note and
   `{who}` for a voice, a deck or a row, as in native/app/src/tongue.rs. */
const words: Record<string, string> = { ...web, ...own };
greet(words);

const slot = /\{(?:n|who)?\}/;
const who =
  "lead|pad|bajo|batería|aire|plato A|plato B|kick|snare|clap|hat|open|rim|tom|shaker";
const plain = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phrases = Object.entries(words)
  .filter(([es]) => slot.test(es))
  .map(([es, en]) => {
    const said = es.split(slot);
    let i = 0;
    const read = es
      .split(/(\{(?:n|who)?\})/)
      .map((part) =>
        part === "{who}"
          ? `(${who})`
          : part === "{n}"
            ? "(\\S|(?=\\S*\\d)\\S{1,6})"
            : part === "{}"
              ? "(.+?)"
              : plain(part),
      )
      .join("");
    return {
      long: said.join("").length + (es.includes("{who}") ? 9 : 0),
      read: new RegExp(`^${read}$`, "s"),
      // What is quoted is a name somebody gave.
      quoted: said.map((s) => s.endsWith("«")),
      write: (held: string[]) =>
        en.replace(new RegExp(slot, "g"), () => held[i++ % held.length]),
    };
  })
  .sort((a, b) => b.long - a.long);

export const told = (text: string) =>
  language() === "es"
    ? text
    : find(text).replace(/(?<![\d.,/])1 (bar|beat|step|hit|note)s\b/g, "1 $1");
function find(text: string): string {
  if (words[text]) return words[text];
  for (const p of phrases) {
    const m = p.read.exec(text);
    if (m)
      return p.write(
        m
          .slice(1)
          .map((s, i) =>
            p.quoted[i] ? s : s.replace(s.trim(), () => find(s.trim())),
          ),
      );
  }
  return text.includes(" · ") ? text.split(" · ").map(find).join(" · ") : text;
}
