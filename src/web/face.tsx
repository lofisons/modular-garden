import { useMemo, type ComponentProps } from "react";
import { Key, Reel } from "../components/silk/react";
import book from "../lessons.json";
import translated from "../lessons.en.json";
import watch from "./watch.json";
import here from "./here.json";
import type { Movies } from "../film";
import type { usePrint } from "../Prints";
import { language, tr } from "../language";
import { Colouring } from "./Ink";

/* What Greenhouse, Hands, Manual and Christmas take from the face they are in.
   vite.config.ts points "#face" at this file. The laboratory adds films to it
   in lab/face.tsx. */

type ChooseProps<T extends string> = {
  label: string;
  title?: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  disabled?: boolean;
};

type ButtonProps = Omit<ComponentProps<typeof Key>, "voice" | "size"> & {
  variant?: "primary";
  size?: "sm" | "lg";
};
/** A key of Silk, asked for as the shared pieces ask. */
export function Button({ variant, size, ...props }: ButtonProps) {
  const on = props["aria-pressed"];
  return (
    <Key
      {...props}
      pressed={on === undefined ? undefined : on === true || on === "true"}
      voice={variant ?? "neutral"}
      size={size === "sm" ? "compact" : size === "lg" ? "roomy" : "normal"}
    />
  );
}
/** One of a list, by scrolling. It also works inside a native dialog. */
export function Choose<T extends string>({
  label,
  title,
  value,
  options,
  onChange,
  disabled,
}: ChooseProps<T>) {
  const words = useMemo(() => new Map(options), [options]);
  const long = Math.max(...options.map(([, word]) => word.length));
  return (
    <span title={title} data-choose={label}>
      <Reel
        label={label}
        options={options.map(([id]) => id)}
        value={value}
        format={(id) => words.get(id) ?? id}
        width={Math.max(72, Math.min(210, long * 9.5 + 22))}
        disabled={disabled}
        onValueChange={onChange}
      />
    </span>
  );
}
/** The colours of a film, on their shelf. */
export function Shelf({ colours, choose }: ReturnType<typeof usePrint>) {
  return (
    <section className="shelf-of" aria-label={tr("Paletas")}>
      <Colouring colours={colours} choose={choose} />
    </section>
  );
}
export { Diagram } from "./Diagram";
/** The web saves pictures. The laboratory and the desktop also film. */
export const movies: Movies | undefined = undefined;
// The manual is one. here.json puts it in the words of this face, as HERE does
// in native/app/src/manual.rs.
const pages = (
  JSON.parse(
    here.reduce((all, [from, to]) => all.replace(from, to), JSON.stringify(book)),
  ) as typeof book
).map((l) => (l.key === watch.key ? watch : l));
/** The panel of a lesson keeps its Spanish name, which is its id. */
export const lessons = () => (language() === "en" ? translated : pages);
