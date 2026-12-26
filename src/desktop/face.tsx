import { codec, film } from "../film";
import book from "../lessons.json";

/* The same names as web/face.tsx, drawn in Kinu. */
export { Button, Segment } from "./kinu/parts";
export { Choose, Shelf } from "./Shelf";
export { Diagram } from "./Diagram";
/** Greenhouse can also be filmed here. */
export const movies = { codec, film };

// The manual is one. These three explanations name controls that only this face has.
const here: Record<string, string> = {
  "Si te pierdes":
    "**Deshacer** vuelve un cambio atrás. La flecha a la derecha lo recupera. Con **Esc** puedes cortar el sonido. Al pie eliges el acabado del instrumento, **Plata**, **Orchid** o **Frosted**.",
  Mezcla:
    "El fader cambia el nivel. La columna a su lado mide la señal. La perilla de arriba la mueve entre izquierda y derecha. **M** silencia una pista y **S** deja sonar solo las elegidas.",
  "Piano roll":
    "Con **Escribir**, toca un espacio y arrastra para darle duración a la nota. Muévela con el dedo o alarga su borde derecho. En **VEL** ajustas la fuerza. **Borrar** o Supr elimina la elegida.",
};
// The turntables are in the web and in the application, not in this reference.
const pages = book.filter((l) => l.panel !== "Platos").map((lesson) => ({
  ...lesson,
  items: lesson.items.map(([name, text]) => [name, here[name] ?? text]),
}));
export const lessons = () => pages;
