# Kinu en Modular Garden

La aplicación de escritorio y el plugin usan Kinu 0.3.1, el sistema de diseño de lofisons. El paquete está en `vendor/` y se instala desde ahí. El motor, el formato `.garden` y el recorrido son de Garden.

## Dos caras

| Quién está delante | Diseño | Dónde |
| --- | --- | --- |
| Una persona que toca en la web | [Silk](silk.md) | `src/web/` |
| Una persona que toca en el escritorio o en el plugin | Kinu, con el acabado Plata de entrada | `src/desktop/` |
| Un público: vídeos, imágenes y directos | Silk, con todas sus paletas | El lienzo de Invernadero, `src/stage.ts` |

Cada elección se guarda por separado, `mg-ink` en la web, `mg-kinu` en el escritorio y `mg-print` en Invernadero. `pnpm build:desktop` y `pnpm test:desktop` construyen y prueban la cara de Kinu. `vite.config.ts` decide con `#face` qué controles usan las piezas compartidas. Un acabado de Kinu nunca cambia una grabación.

## Dónde está cada cosa

| Archivo | Qué hace |
| --- | --- |
| `src/desktop/kinu/parts.tsx` | Une los controles de Kinu al estado de React. Botón, segmento, perilla, fader, medidor, teclas, pads, envolvente, plano y recorte. |
| `src/kinu/Steps.tsx`, `Roll.tsx`, `PatchLead.tsx` | Pasos y acentos, piano roll, cables con sus tomas. |
| `src/desktop/Look.tsx` | Selector de acabados Plata, Orchid y Frosted. |
| `src/desktop/pads.css` | Pads de `tacto`, con asiento, luz engastada y resplandor interior. Niebla en Plata y Frosted, Arcilla en Orchid. |
| `src/desktop/garden.css`, `screens.css`, `stage.css`, `manual.css` | Marco de la app, pantallas, modo Enfocar y manual. |
| `src/Prints.tsx`, `src/print.css` | Paletas de Invernadero. |
| `src/components/silk/` | Paletas, escenas y controles de Silk. Los usa la web, y sus escenas y paletas Invernadero en las dos caras. |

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

La versión 0.3.1 añade la salida `socket.css`, la clavija de hielo, tiempos y pendientes propios en `adsrEditor`, y textos, marcas y rejilla configurables en piano, roll, perilla y fader.

Para actualizar, genera el paquete en lofisons/ui con `npm pack`, cámbialo en `vendor/`, ajusta la ruta en `package.json` y ejecuta `pnpm install`.

## Límites

- El HTML autónomo del escritorio debe quedar por debajo de 1,25 MB y el de la web, que lleva dos idiomas, por debajo de 1,32 MB. Llevan dentro las fuentes y texturas.
- Kinu figura como `UNLICENSED`. Se incluye por decisión de su autoría y queda fuera de la licencia MIT. Consulta `vendor/LICENSE-kinu.txt`.
- Sin probar todavía en Safari, Firefox, un teléfono real ni con lector de pantalla.
