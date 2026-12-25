// How the bars are counted, for all that stands on time.
import { createContext } from "react";
import { FOUR, type Meter } from "../core/time.ts";
export const Counted = createContext<Meter>(FOUR);
