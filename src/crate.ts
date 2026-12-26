/* The crate: the audio of the player, kept in this browser and nowhere else.
   A disc on a turntable also travels inside the garden. */
import { loadBank, loops } from "./bank";
import { bpmOf, factoryDisc, listen, type Disc } from "./decks";
import { tr } from "./language";

export type Sleeve = {
  id: string;
  name: string;
  bpm: number;
  beats: number;
  seconds: number;
  /** Its outline, from 0 to 1. */
  peaks: number[];
  key?: string;
  mine: boolean;
};
let open: Promise<IDBDatabase> | undefined;
const store = () =>
  (open ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("modular-garden-crate-v1", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("sleeves");
      req.result.createObjectStore("discs");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      open = undefined;
      reject(req.error);
    };
  }));
async function run<T>(
  mode: IDBTransactionMode,
  ask: (s: IDBTransaction) => IDBRequest<T>,
) {
  const db = await store();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(["sleeves", "discs"], mode),
      req = ask(tx);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
export function outline(d: Disc, size = 56) {
  const x = listen(d).sides[0],
    a = Math.floor(d.from * d.rate),
    each = (d.to * d.rate - a) / size,
    peaks = Array.from({ length: size }, (_, i) => {
      let top = 0;
      const end = Math.min(x.length, Math.floor(a + (i + 1) * each));
      for (let j = Math.floor(a + i * each); j < end; j += 3)
        top = Math.max(top, Math.abs(x[j]));
      return top;
    });
  const most = Math.max(0.01, ...peaks);
  return peaks.map((p) => Math.round((p / most) * 100) / 100);
}
const sleeve = (d: Disc, id: string, mine: boolean, key?: string): Sleeve => ({
  id,
  name: d.name,
  bpm: Math.round(bpmOf(d)),
  beats: d.beats,
  seconds: d.to - d.from,
  peaks: outline(d),
  key,
  mine,
});
let house: Sleeve[] | undefined;
export async function browse(): Promise<Sleeve[]> {
  await loadBank();
  house ??= loops.map((l) =>
    sleeve(factoryDisc(l.name)!, "house:" + l.name, false, l.key),
  );
  const mine = await run<Sleeve[]>("readonly", (tx) =>
    tx.objectStore("sleeves").getAll(),
  ).catch(() => []);
  return [...mine.sort((a, b) => a.name.localeCompare(b.name)), ...house];
}
export async function keep(d: Disc) {
  await run("readwrite", (tx) => {
    tx.objectStore("sleeves").put(sleeve(d, d.hash, true), d.hash);
    return tx.objectStore("discs").put(d, d.hash);
  });
}
export async function take(id: string): Promise<Disc> {
  await loadBank();
  const disc = id.startsWith("house:")
    ? factoryDisc(id.slice(6))
    : await run<Disc | undefined>("readonly", (tx) =>
        tx.objectStore("discs").get(id),
      );
  if (!disc) throw Error(tr("Ese disco ya no está en la caja."));
  return disc;
}
export const discard = (id: string) =>
  run("readwrite", (tx) => {
    tx.objectStore("sleeves").delete(id);
    return tx.objectStore("discs").delete(id);
  });
