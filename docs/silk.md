# Silk en Modular Garden

La cara web, Invernadero, las imágenes, los vídeos y las emisiones usan Silk, el sistema de diseño de lofisons. Vive en [lofisons/lofisounds](https://github.com/lofisons/lofisounds), en su carpeta `silk/`, con sus leyes y sus pruebas.

## La copia

`src/components/silk/` es una copia. No se edita aquí. Cambia la pieza en lofisounds, pasa sus pruebas y vuelve a copiarla:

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
| `src/stage.ts` | La ilustración de Invernadero, para las dos caras. |

## Decisiones que conviene conservar

- Plata con acento naranja de entrada. Todas las paletas de Silk están en la app y en Invernadero.
- En el teléfono todo cabe en la pantalla. Tocar, detener y cambiar de parte no piden desplazarse, y nada se mueve mientras un dedo arrastra.
- Lo que se elige de una lista corta se desliza en una rueda. Los pads son cuadrados.
- Con movimiento reducido cada cosa aparece en su sitio.
- Un gesto deja un solo paso en Deshacer.
