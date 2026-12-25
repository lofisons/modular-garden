import {
  Button,
  type ButtonProps,
} from "../components/lofisounds/react/ui/keys";
import book from "../lessons.json";
import translated from "../lessons.en.json";
import watch from "./watch.json";
import type { Movies } from "../film";
import { language } from "../language";

/* What Greenhouse, Hands, Manual and Prints take from the face they are in.
   vite.config.ts points "#face" at this file or at desktop/face.tsx, and both
   export the same names. */
export { Button };
export { Choose, Shelf } from "../desktop/Shelf";
export { Diagram } from "./Diagram";
/** The web saves pictures. Films belong to the desktop. */
export const movies: Movies | undefined = undefined;
/** One choice of a group. */
export const Segment = (props: ButtonProps) => <Button {...props} />;
const pages = book.map((l) => (l.key === watch.key ? watch : l));
/** The panel of a lesson keeps its Spanish name, which is its id. */
export const lessons = () => (language() === "en" ? translated : pages);
