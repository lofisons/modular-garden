import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import english from "../src/english.json";
import translated from "../src/lessons.en.json";
import lessons from "../src/lessons.json";
import { language, tr } from "../src/language";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory()
      ? files(dir + "/" + f.name)
      : /\.tsx?$/.test(f.name)
        ? [dir + "/" + f.name]
        : [],
  );
test("every text of the web has an English one", () => {
  const missing = files("src").flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(/\btr\(\s*("(?:[^"\\]|\\.)*")/g)]
      .map((m) => (JSON.parse(m[1]) as string).trim())
      .filter((text) => !(text in english))
      .map((text) => file + ": " + text),
  );
  expect(missing).toEqual([]);
});
test("the English guide follows the Spanish one", () => {
  const shape = (book: typeof lessons) =>
    book.map((l) => [l.key, l.panel, l.items.length, l.steps.length]);
  expect(shape(translated)).toEqual(shape(lessons));
});
test("without a dictionary the instrument speaks Spanish", () => {
  expect(language()).toBe("es");
  expect(tr(" Jardín ")).toBe(" Jardín ");
});
