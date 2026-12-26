import english from "../english.json";
import { greet } from "../language";

/* First import of the web edition, so that every module after it already
   speaks the language of the player. The laboratory brings both dictionaries (lab/english.ts). */
greet(english);
