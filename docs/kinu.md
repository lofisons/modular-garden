# Kinu en Modular Garden

El instrumento usa Kinu 0.3.1, el sistema de diseño de lofisons. El paquete está en `vendor/` y se instala desde ahí. El motor, el formato `.garden` y el recorrido son de Garden.

## Dos caras

| Quién está delante | Diseño | Dónde |
| --- | --- | --- |
| Una persona que toca, en la web y en el futuro plugin | Kinu, con el acabado Niwa de entrada | Todo el panel y los botones de Invernadero |
| Un público: vídeos, imágenes y sesiones dirigidas por agentes | lofisounds, con todas sus paletas | El lienzo de Invernadero, `src/printRoom.ts` |

Cada cara guarda su elección, `mg-kinu` y `mg-print`. Un acabado de Kinu nunca cambia una grabación.

## Dónde está cada cosa

| Archivo | Qué hace |
| --- | --- |
| `src/kinu/parts.tsx` | Une los controles de Kinu al estado de React. Botón, segmento, perilla, fader, medidor, teclas, pads, envolvente, plano y recorte. |
| `src/kinu/Steps.tsx`, `Roll.tsx`, `PatchLead.tsx` | Pasos y acentos, piano roll, cables con sus tomas. |
| `src/Look.tsx` | Selector de acabados. `src/niwa.css` dibuja Niwa, el único claro, sobre los tokens de Kinu. Kinu pone la textura y la operación de cada pieza y Niwa decide el color con libertad. Los pasteles salen del matiz de `--tone`, con `oklch(from …)`. Reserva el naranja intenso para el botón principal, lo que suena y lo que se toca. |
| `src/garden.css`, `screens.css`, `stage.css`, `manual.css` | Marco de la app, pantallas, modo Enfocar y manual. |
| `src/Prints.tsx`, `src/print.css` | Paletas de Invernadero. |
| `src/drawing/` | Copia de lofisounds: `schemes.ts` con sus paletas, sin cambios, y la geometría de la tornamesa, el osciloscopio y las teclas. |

## Qué pieza se usa

| Garden | Kinu |
| --- | --- |
| Mezcla | Consola con fader, perilla de paneo y medidor por canal |
| Bloom y pads | Pads con luz |
| Teclas | Piano con volumen |
| Ritmo | Teclas de paso |
| Piano roll | Roll con vista general y carril de velocidad |
| ADSR | Editor de curvas con eje de tiempo |
| Cables | `drawCable` y toma, en cobre, hielo, lila y menta |
| Trazo X/Y, recorte de muestra | Plano y recortador |

## Decisiones que conviene conservar

- El estado vive en Garden. Cada pieza de Kinu recibe el valor y avisa de los cambios. Un gesto deja un solo paso en Deshacer. Las suscripciones se sueltan al desmontar.
- `patchCords` rechaza una salida ocupada. Garden intercambia los cables, así que conserva su gesto y usa el dibujo de Kinu.
- El piano roll de Kinu no admite dos notas solapadas en la misma altura ni notas que pasen del final. `show` las muestra recortadas y `merge` solo reescribe las que se editaron. Una toma libre conserva sus tiempos.
- La envolvente guarda valores de 0 a 1. El eje los muestra en los tiempos reales del motor.

## Cambios que pidió Kinu

La versión 0.3.1 añade la salida `socket.css`, la clavija de hielo, tiempos y pendientes propios en `adsrEditor`, y textos, marcas y rejilla configurables en piano, roll, perilla y fader. Están en la rama de trabajo de lofisons/ui.

Para actualizar, genera el paquete en lofisons/ui con `npm pack`, cámbialo en `vendor/`, ajusta la ruta en `package.json` y ejecuta `pnpm install`.

## Límites

- El HTML autónomo debe quedar por debajo de 1,25 MB. Lleva dentro las fuentes y texturas.
- Kinu figura como `UNLICENSED`. Se incluye por decisión de su autoría y queda fuera de la licencia MIT. Consulta `vendor/LICENSE-kinu.txt`.
- Sin probar todavía en Safari, Firefox, un teléfono real ni con lector de pantalla.
