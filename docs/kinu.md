# Kinu en Modular Garden

Toda la interfaz usa Kinu 0.3.1, el sistema de diseño de lofisons. El paquete está en `vendor/` y se instala desde ahí. El motor, el formato `.garden`, el recorrido y la ilustración de Invernadero son de Garden.

## Dónde está cada cosa

| Archivo | Qué hace |
| --- | --- |
| `src/kinu/parts.tsx` | Une los controles de Kinu al estado de React. Botón, segmento, perilla, fader, medidor, teclas, pads, envolvente, plano y recorte. |
| `src/kinu/Steps.tsx`, `Roll.tsx`, `PatchLead.tsx` | Pasos y acentos, piano roll, cables con sus tomas. |
| `src/Look.tsx` | Acabados Plata, Orchid y Frosted. También da los colores a Invernadero. |
| `src/garden.css`, `screens.css`, `stage.css`, `manual.css` | Marco de la app, pantallas, modo Enfocar y manual. |
| `src/drawing/` | Geometría de la tornamesa, el osciloscopio y las teclas que dibuja Invernadero. |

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
