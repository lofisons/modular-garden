# Silk en Modular Garden

[English below](#in-english)

Todo Modular Garden usa Silk, el sistema de diseño de lofisons: la web, la aplicación de escritorio, Invernadero, las imágenes, los vídeos y las emisiones. Silk se mantiene aparte y aquí viaja una copia.

## La copia

`src/components/silk/` es una copia. Si le falta algo a una pieza, abre un issue. Quien mantiene Silk la cambia en su origen y la vuelve a copiar:

```sh
node tools/silk.mjs ../lofisounds
```

`src/components/lofisounds/` guarda lo que Silk hereda de allí, geometría, teclas, paletas y el comportamiento de perillas y faders.

## Dónde está cada cosa

| Archivo | Qué hace |
| --- | --- |
| `src/web/app.css` | La distribución de las páginas, el teléfono, Enfocar y el manual. El aspecto de cada pieza está en Silk. |
| `src/web/parts.tsx` | Las partes numeradas de una página, sus pestañas en el teléfono y los controles que repite el jardín. |
| `src/web/Ink.tsx` | Colores, acento, papel y la mezcla propia. |
| `src/web/here.json` | Lo que el manual dice de otra manera en la web. |
| `src/stage.ts` | La ilustración de Invernadero. |
| `native/app/src/kit.rs` | Las tintas, planos y botones de la ventana de escritorio. |
| `native/app/silk/`, `native/app/silk-film/` | Las copias de Silk en Rust. |

## Decisiones que conviene conservar

- Plata con acento naranja de entrada. Todas las paletas de Silk están en la web, en el escritorio y en Invernadero.
- En el teléfono todo cabe en la pantalla. Tocar, detener y cambiar de parte no piden desplazarse, y nada se mueve mientras un dedo arrastra.
- Lo que se elige de una lista corta se desliza en una rueda. Los pads son cuadrados.
- Con movimiento reducido cada cosa aparece en su sitio.
- Un gesto deja un solo paso en Deshacer.

## In English

All of Modular Garden uses Silk, lofisons' design system: the web, the desktop app, Greenhouse, the pictures, the videos and the streams. Silk is maintained apart and a copy travels here, in `src/components/silk/` and `native/app/silk*/`. If a piece lacks something, open an issue. Whoever maintains Silk changes it at its source and copies it again with `node tools/silk.mjs ../lofisounds`. `src/components/lofisounds/` holds what Silk inherits: geometry, keys, palettes and the behavior of knobs and faders. The table above says where the rest lives.

Decisions worth keeping:

- Silver with an orange accent to start with. Every Silk palette is on the web, on the desktop and in Greenhouse.
- On the phone everything fits on the screen. Playing, stopping and changing parts ask for no scrolling, and nothing moves while a finger drags.
- What is chosen from a short list slides on a reel. Pads are square.
- With reduced motion each thing appears in its place.
- One gesture leaves a single step in Undo.
