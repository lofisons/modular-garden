import { useEffect, useRef, type CSSProperties } from "react";
import { palettes, type Colours } from "../palettes";
import type { usePrint } from "../Prints";
import {
  ACCENTS,
  mended,
  reads,
  tinted,
} from "../components/silk/core/palettes";
import { Button, Segment } from "./kinu/parts";

export type ChooseProps<T extends string> = {
  label: string;
  title?: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  disabled?: boolean;
};
/** One of a list. */
export function Choose<T extends string>({
  label,
  title,
  value,
  options,
  onChange,
  disabled,
}: ChooseProps<T>) {
  return (
    <select
      className="ka-select"
      aria-label={label}
      title={title}
      disabled={disabled}
      value={value}
      onChange={(e) => {
        onChange(e.currentTarget.value as T);
        e.currentTarget.blur();
      }}
    >
      {options.map(([id, word]) => (
        <option key={id} value={id}>
          {word}
        </option>
      ))}
    </select>
  );
}
const mixed = [
  ["paper", "Papel"],
  ["ink", "Tinta"],
  ["tone", "Acento"],
] as const;
/** The colours of a film. They are Silk's: the finish of the instrument is another thing. */
export function Shelf({ colours, choose }: ReturnType<typeof usePrint>) {
  const dark = palettes.find((p) => p.id === colours.palette)?.dark ?? true;
  const own = colours.palette === "propia",
    ok = reads(colours.custom);
  const shelf = useRef<HTMLDivElement>(null);
  useEffect(() => {
    shelf.current
      ?.querySelector("[aria-pressed=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [dark]);
  const cards = [
    ...palettes.map((p) => ({ id: p.id, name: p.name, p })),
    { id: "propia", name: "Tu mezcla", p: tinted(mended(colours.custom)) },
  ];
  const wear = (accent: Colours["accent"]) => choose({ accent });
  return (
    <section className="prints" aria-label="Paletas de Silk">
      <div className="line">
        <div className="lf-row ka-segments" role="group" aria-label="Acento">
          {[...ACCENTS.map(([id, name]) => [id, name] as const), ["propio", "El suyo"] as const].map(
            ([id, name]) => (
              <Segment
                key={id}
                aria-pressed={colours.accent === id}
                onClick={() => wear(id)}
              >
                {name}
              </Segment>
            ),
          )}
        </div>
        <Button
          aria-pressed={colours.paper}
          onClick={() => choose({ paper: !colours.paper })}
        >
          Papel
        </Button>
        {own &&
          mixed.map(([part, label]) => (
            <label key={part}>
              {label}
              <input
                type="color"
                value={colours.custom[part]}
                onChange={(e) =>
                  choose({
                    accent: "propio",
                    custom: { ...colours.custom, [part]: e.target.value },
                  })
                }
              />
            </label>
          ))}
        {own && !(ok.words && ok.marks) && (
          <span role="alert">Separa más el papel y la tinta para leer.</span>
        )}
      </div>
      <div className="printCards" ref={shelf} role="group" aria-label="Paleta">
        {cards.map(({ id, name, p }) => (
          <button
            key={id}
            type="button"
            aria-pressed={colours.palette === id}
            style={
              { "--p": p.tokens.ground, "--k": p.tokens.ink } as CSSProperties
            }
            onClick={() => choose({ palette: id })}
          >
            <b>{name}</b>
            <span aria-hidden="true">
              {[p.accents[0].tone, ...p.channels.slice(0, 5)].map(
                (color, i) => (
                  <i key={i} style={{ background: color }} />
                ),
              )}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
