import {
  Button,
  type ButtonProps,
} from "../components/lofisounds/react/ui/keys";
import book from "../lessons.json";
import translated from "../lessons.en.json";
import { language } from "../language";

/* What Greenhouse, Hands, Manual and Prints take from the face they are in.
   vite.config.ts points "#face" at this file or at desktop/face.tsx, and both
   export the same names. */
export { Button };
export { Diagram } from "./Diagram";
/** One choice of a group. */
export const Segment = (props: ButtonProps) => <Button {...props} />;
/** The panel of a lesson keeps its Spanish name, which is its id. */
export const lessons = () => (language() === "en" ? translated : book);
