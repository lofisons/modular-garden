// They read the Spanish names, so their browser speaks Spanish. english.mjs asks
// for English with a locale.
process.env.LANGUAGE = "es";
export const html = "dist/Modular-Garden.html";
/** The sign of a key is drawn, not written in its name. */
export const named = (name) => name.replace(/^[▶●■＋↶] /, "");
/** The chord on the screen and a key of Bloom. */
export const chord = ".visor-name b";
export const key = (n) => `.live-keys [data-pitch="${n}"]`;

// The patches are under the dots of a phone.
async function dots(page, label) {
  const more = page.getByRole("button", { name: "Más controles" });
  if (label !== "Patch" || !(await more.isVisible())) return;
  if ((await more.getAttribute("aria-expanded")) !== "true") await more.click();
}
const spin = (scope, label) =>
  scope.getByRole("spinbutton", { name: label, exact: true }).first();
/** Choose `word`, what is read on a reel, a list or two keys. */
export async function pick(scope, label, value, word = value) {
  const page = scope.page?.() ?? scope;
  const reel = spin(scope, label);
  if (await reel.count()) {
    const now = () => reel.getAttribute("aria-valuetext");
    const there = async () =>
      word instanceof RegExp ? word.test(await now()) : (await now()) === word;
    await reel.focus();
    for (const arrow of ["ArrowDown", "ArrowUp"])
      for (let last; !(await there()) && last !== (await now()); ) {
        last = await now();
        await page.keyboard.press(arrow);
        await page.waitForTimeout(12);
      }
    if (!(await there())) throw Error(`${label}: no ${word}`);
    return;
  }
  await dots(page, label);
  const list = scope.getByRole("combobox", { name: label, exact: true });
  if (await list.count()) {
    await list.first().click();
    // A name may have a line about it under it.
    const rows = page.locator("div[role=option]");
    const same = rows.filter({ has: page.getByText(word, { exact: true }) });
    await rows.first().waitFor();
    const option = (await same.count())
      ? same
      : rows.filter({ hasText: new RegExp("^" + word) });
    await option.first().click();
    await option.first().waitFor({ state: "hidden" });
    return;
  }
  await scope
    .getByRole("radiogroup", { name: label, exact: true })
    .getByRole("radio", { name: word, exact: true })
    .click();
}
/** The socket of a voice (0 to 3) or of a destination (4 to 7). */
export const jack = (i) =>
  `[data-jack="${i < 4 ? "s" + i : "d" + (i - 4)}"]`;
/** Take the cable of a voice out. */
export async function unplug(page, from) {
  await page.locator(jack(from)).focus();
  await page.keyboard.press("Delete");
}
/** How many there are to choose from in a list. */
export async function choices(page, label) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  const rows = page.locator("div[role=option]");
  await rows.first().waitFor();
  const n = await rows.count();
  await page.keyboard.press("Escape");
  return n;
}
/** What is chosen there. */
export async function chosen(scope, label) {
  const reel = spin(scope, label);
  if (await reel.count()) return reel.getAttribute("aria-valuetext");
  await dots(scope.page?.() ?? scope, label);
  return (
    await scope
      .getByRole("combobox", { name: label, exact: true })
      .first()
      .innerText()
  ).trim();
}
export const patch = (page, name) => pick(page, "Patch", { label: name }, name);
export const tempo = (page) =>
  spin(page, "BPM").getAttribute("aria-valuetext");
export async function setTempo(page, bpm) {
  const field = spin(page, "BPM");
  await field.focus();
  await page.keyboard.press("Enter");
  await field.locator("input").fill(bpm);
  await page.keyboard.press("Enter");
}
/** The mix as a WAV, from the key at the top. */
export async function wav(page) {
  const door = page.getByRole("button", { name: "Guardar WAV" }).first();
  if ((await door.getAttribute("aria-expanded")) !== "true") await door.click();
  await page.getByRole("button", { name: "↓ WAV", exact: true }).click();
}
/** Other colours. */
export async function dress(page, name) {
  await page.getByRole("button", { name: "Colores", exact: true }).click();
  await page.getByRole("radio", { name }).first().click();
  await page.getByRole("button", { name: "Listo", exact: true }).click();
}
/** A phone shows one part of a panel at a time. */
export async function show(page, part) {
  const tab = page.locator(".page-tabs").getByRole("radio", { name: part });
  if (await tab.isVisible()) await tab.click();
}
