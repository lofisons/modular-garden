import { readFileSync } from "node:fs";
const read = (path) => readFileSync(path, "utf8");
/** The lessons as the web tells them: its own words for its controls, and its
    own page for Greenhouse, without films. The same as src/web/face.tsx. */
export function webBook(language = "es") {
  // The English lessons are written from this book, so they are it.
  if (language === "en") return JSON.parse(read("src/lessons.en.json"));
  const watch = JSON.parse(read("src/web/watch.json"));
  const told = JSON.parse(read("src/web/here.json")).reduce(
    (all, [from, to]) => {
      if (!all.includes(from)) throw Error("not in the lessons: " + from);
      return all.replace(from, to);
    },
    read("src/lessons.json"),
  );
  return JSON.parse(told).map((l) => (l.key === watch.key ? watch : l));
}
