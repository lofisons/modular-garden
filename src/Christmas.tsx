import { Button } from "#face";
import { carolBook, carols, looks, wear, worn } from "./carols";
import { presets, type Patch } from "./music";
import type { Book } from "./project";

/** The options of Patch: whole gardens, and then the looks, which change the
    sound and leave the notes. */
export function PatchNames({ p, preset }: { p: Patch; preset?: string }) {
  return (
    <>
      {!preset && !worn(p) && (
        <option disabled value="">
          Personalizado
        </option>
      )}
      <optgroup label="Jardines">
        {presets.map((x) => (
          <option key={x.name}>{x.name}</option>
        ))}
      </optgroup>
      <optgroup label="Sonidos cálidos">
        {looks.map((l) => (
          <option key={l.name} title={l.about}>
            {l.title}
          </option>
        ))}
      </optgroup>
    </>
  );
}
export function patchNamed(name: string, p: Patch) {
  const look = looks.find((l) => l.title === name);
  return look ? wear(p, look) : presets.find((x) => x.name === name)?.patch;
}
export const patchName = (p: Patch, preset?: string) =>
  preset ?? worn(p)?.title ?? "";

export function Carols({
  open,
  festive,
}: {
  open: (book: Book) => void;
  festive: () => void;
}) {
  return (
    <div className="line">
      <b>Navidad</b>
      <Button onClick={festive}>❄ Modo Navidad</Button>
      <select
        className="ka-select"
        aria-label="Villancicos"
        value=""
        onChange={(e) => {
          open(carolBook(carols[+e.target.value]));
          e.currentTarget.blur();
        }}
      >
        <option value="" disabled>
          Abrir un villancico
        </option>
        {carols.map((c, i) => (
          <option key={c.name} value={i} title={c.by}>
            {c.title}
          </option>
        ))}
      </select>
      <span className="aside">
        Diecisiete villancicos seguidos, con nieve en Invernadero.
      </span>
    </div>
  );
}
