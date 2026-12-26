import { afterAll, beforeAll, expect, test, vi } from "vitest";

let told: (text: string) => string;
beforeAll(async () => {
  vi.stubGlobal("location", new URL("http://127.0.0.1/?lang=en"));
  vi.stubGlobal("history", { replaceState() {} });
  vi.stubGlobal("document", { documentElement: {}, querySelector: () => null });
  told = (await import("./english")).told;
});
afterAll(() => vi.unstubAllGlobals());
test("the log speaks English, and leaves names alone", () => {
  for (const [es, en] of [
    ["batería entra en 4 compases", "bring in drums over 4 bars"],
    [
      "filtro cierra a 900 Hz en 1 compás",
      "filter closes to 900 Hz over 1 bar",
    ],
    ["hat 7 golpes de 16", "hat 7 hits in 16"],
    ["no se hizo · plato A gira", "not done · deck A spins"],
    ["«Sesión» se acerca", "“Sesión” draws near"],
    ["eco 40 · sala 55 en 2 compases", "echo 40 · room 55 over 2 bars"],
    ["en 1 comp.", "in 1 bar"],
    ["tempo a 82 BPM", "tempo to 82 BPM"],
  ])
    expect(told(es)).toBe(en);
});
