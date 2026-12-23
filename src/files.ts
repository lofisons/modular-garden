import { tr } from "./language";
import {
  decode,
  encode,
  initial,
  projectLimit,
  readPatch,
  type Book,
} from "./project";
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const dbName = "modular-garden-web-v1";
const key = "mg-web-1";
let open: Promise<IDBDatabase> | undefined;

function store() {
  return (open ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("gardens");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () =>
      reject(Error(tr("Cierra las otras pestañas de Modular Garden.")));
  }));
}
async function db<T>(
  run: (s: IDBObjectStore) => IDBRequest<T>,
  writable = false,
) {
  const database = await store();
  return new Promise<T>((resolve, reject) => {
    const tx = database.transaction(
      "gardens",
      writable ? "readwrite" : "readonly",
    );
    const req = run(tx.objectStore("gardens"));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
export type Entry = { id: string; title: string; date: number };
type Saved = Entry & { text: string };
export const previousKey = "before-replace";
const library = new EventTarget();
export function onLibraryChange(update: () => void) {
  library.addEventListener("change", update);
  return () => library.removeEventListener("change", update);
}
export async function listBooks() {
  const database = await store();
  // Read through a cursor so a shelf of samples does not keep every PCM string in RAM.
  return new Promise<Entry[]>((resolve, reject) => {
    const tx = database.transaction("gardens", "readonly");
    const entries: Entry[] = [];
    const req = tx.objectStore("gardens").openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      if (cursor.key !== "autosave") {
        const { id, title, date } = cursor.value as Saved;
        entries.push({ id, title, date });
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve(entries.sort((a, b) => b.date - a.date));
    tx.onabort = () => reject(tx.error);
  });
}
export async function loadBook(id: string) {
  const entry = (await db((s) => s.get(id))) as Saved | undefined;
  if (!entry) throw Error(tr("No se encuentra esa copia local."));
  return decode(entry.text);
}
export async function removeBook(id: string) {
  await db((s) => s.delete(id), true);
  library.dispatchEvent(new Event("change"));
}
export async function putBook(
  book: Book,
  id: string = crypto.randomUUID?.() ?? String(Date.now()),
) {
  const entry: Saved = {
    id,
    title: book.title,
    date: Date.now(),
    text: encode(book),
  };
  await db((s) => s.put(entry, id), true);
  if (id !== "autosave") library.dispatchEvent(new Event("change"));
}
// Keep 0.1/0.2 keys untouched as a migration backup. Tiny sessions reopen even on file: URLs.
export function restore(): { book: Book; large: boolean; warning?: string } {
  try {
    const saved = localStorage.getItem(key);
    if (saved === "db") return { book: initial(), large: true };
    if (saved) return { book: decode(saved), large: false };
    const old =
      localStorage.getItem("mg-patch-2") ?? localStorage.getItem("mg-patch-1");
    if (old) return { book: initial(readPatch(JSON.parse(old))), large: false };
  } catch {
    return {
      book: initial(),
      large: false,
      warning: tr("No se pudo leer la última sesión. Conserva una copia .garden."),
    };
  }
  return { book: initial(), large: false };
}
export async function loadLarge() {
  return loadBook("autosave");
}
let sequence = 0;
export async function autosave(book: Book) {
  const token = ++sequence;
  const text = encode(book);
  if (text.length < 900000) {
    try {
      localStorage.setItem(key, text);
      return;
    } catch {
      /* Try IndexedDB when storage is full. */
    }
  }
  await putBook(book, "autosave");
  if (token === sequence) localStorage.setItem(key, "db");
}
export async function readBook(file: File) {
  if (file.size > projectLimit)
    throw Error(tr("Elige una semilla de hasta 12 MB."));
  return decode(await file.text());
}
export async function shareURL(book: Book) {
  if (
    book.patch.kit?.rows.some((r) => r.clip) ||
    book.scenes.some((s) => s.patch.kit?.rows.some((r) => r.clip))
  )
    throw Error(
      tr("Hay muestras locales. Exporta un .garden si tienes permiso para compartirlas."),
    );
  if (typeof CompressionStream === "undefined")
    throw Error(
      tr("Este navegador no puede crear enlaces. Usa el botón .garden para compartir tu música."),
    );
  const data = new Blob([encode(book)])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(data).arrayBuffer());
  if (bytes.length > 5500)
    throw Error(tr("Semilla extensa. Compártela como archivo .garden."));
  const hash = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  if (location.protocol === "file:")
    throw Error(
      tr("La copia sin conexión comparte proyectos con el botón .garden."),
    );
  return location.origin + location.pathname + "#garden=" + hash;
}
export async function fromHash(hash: string) {
  if (typeof DecompressionStream === "undefined")
    throw Error(
      tr("Este navegador no puede abrir enlaces comprimidos. Pide la copia .garden."),
    );
  const value = hash.slice(8);
  if (!hash.startsWith("#garden=") || value.length > 7400)
    throw Error(tr("Enlace incompleto."));
  const bytes = Uint8Array.from(
    atob(value.replaceAll("-", "+").replaceAll("_", "/")),
    (s) => s.charCodeAt(0),
  );
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
    .getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await stream.read();
    if (done) break;
    size += value.length;
    if (size > projectLimit) {
      await stream.cancel();
      throw Error(tr("Archivo demasiado grande."));
    }
    chunks.push(value);
  }
  return decode(await new Blob(chunks).text());
}
