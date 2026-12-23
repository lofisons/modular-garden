import { tr } from "./language";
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
          {tr("Personalizado")}
        </option>
      )}
      <optgroup label={tr("Jardines")}>
        {presets.map((x) => (
          <option key={x.name} value={x.name}>
            {tr(x.name)}
          </option>
        ))}
      </optgroup>
      <optgroup label={tr("Sonidos cálidos")}>
        {looks.map((l) => (
          <option key={l.name} value={l.title} title={tr(l.about)}>
            {tr(l.title)}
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
      <b>{tr("Navidad")}</b>
      <Button onClick={festive}>{tr("❄ Modo Navidad")}</Button>
      <select
        className="ka-select"
        aria-label={tr("Villancicos")}
        value=""
        onChange={(e) => {
          open(carolBook(carols[+e.target.value]));
          e.currentTarget.blur();
        }}
      >
        <option value="" disabled>
          {tr("Abrir un villancico")}
        </option>
        {carols.map((c, i) => (
          <option key={c.name} value={i} title={tr(c.by)}>
            {tr(c.title)}
          </option>
        ))}
      </select>
      <span className="aside">
        {tr("Diecisiete villancicos seguidos, con nieve en Invernadero.")}
      </span>
    </div>
  );
}
