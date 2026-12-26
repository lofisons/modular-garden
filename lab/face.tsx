import { codec, film } from "../src/film";
import type { Movies } from "../src/film";

/* The face of the web, plus films. */
export * from "../src/web/face";
export const movies: Movies | undefined = { codec, film };
