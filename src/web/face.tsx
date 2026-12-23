import {
  Button,
  type ButtonProps,
} from "../components/lofisounds/react/ui/keys";
import book from "../lessons.json";

/* What Greenhouse, Hands, Manual and Prints take from the face they are in.
   vite.config.ts points "#face" at this file or at desktop/face.tsx, and both
   export the same names. */
export { Button };
export { Diagram } from "./Diagram";
/** One choice of a group. */
export const Segment = (props: ButtonProps) => <Button {...props} />;
export const lessons = book;
