# Adopción de Kinu · Piloto del patch bay

Kinu 0.3.0, revisión `af57ac0` de lofisons/ui. El piloto cambia el cable de VCO A y las dos tomas que une. Los otros tres cables, el motor y el resto de la app siguen como en la 0.9.0.

![Original, piloto en reposo, arrastre e intercambio](kinu-piloto.webp)

## Ruta del gesto

`Patchbay` en `src/Sound.tsx` → `route` en `src/music.ts` → `change` → historial, guardado y `player.set` → ganancias en `src/engine.ts`. `route` decide los intercambios. `src/PatchLead.tsx` recibe la ruta ya decidida y solo la dibuja.

## Matriz de piezas

| Pieza de Garden | Candidata de Kinu | Decisión |
| --- | --- | --- |
| Toma dibujada con CSS | `audio/socket` | Adoptada en VCO A y su destino. Es decorativa y el botón de Garden conserva nombre, foco y gestos. |
| Cable SVG | `drawCable`, incluido en `audio/patchBay` | Adoptado en VCO A con el color de la paleta activa. Se dibuja al cambiar ruta, tamaño o tema, sin bucle de animación. |
| Selección, arrastre e intercambio | `audio/patchCords` | Se queda la de Garden. `patchCords` rechaza una salida ocupada y exige su propia sesión. Garden intercambia los cables. |
| Cuatro rutas fijas | `audio/patchBay` | Se queda la de Garden. La pieza edita un grafo libre. |
| `Envelope` | `audio/adsrEditor` | Sin probar. Garden guarda valores de 0 a 1 con curva propia y habría que convertirlos a tiempo. |
| `Knob` | `audio/dial` | Sin probar. Necesita un adaptador entre `createDesk` y el estado de React, con un paso de historial por gesto. |
| Flor, línea del máster, Bloom, paletas | Ninguna | Son propias de Garden y se quedan. |

## Huecos para Kinu

- `hardware.css` reúne todas las texturas de herrajes. Integrada en el HTML autónomo superaría su límite de 1,25 MB. Garden copia las reglas de la toma en `src/kinu.css` y carga dos WebP por su ruta en `node_modules`, porque el paquete no los exporta. Haría falta una hoja solo para la toma.
- La clavija existe en menta, cobre y lila. Con una paleta propia el cable cambia de color y la clavija no. Para los cuatro cables harían falta un azul o una clavija que se pueda teñir.
- `patchCords` podría ofrecer el intercambio como política opcional.

## Comprobado

Con Node 24 y Chromium, comparando el HTML original con el nuevo.

| Prueba | Resultado |
| --- | --- |
| `pnpm test`, `pnpm test:ui` | 46 y 109 pruebas correctas |
| `tools/smoke.mjs` y los otros 14 guiones de `tools/check.mjs` | Correctos |
| `tools/patchbay.mjs`, nuevo | Ambos órdenes, intercambio, deshacer, teclado, arrastre cancelado o soltado fuera, un dedo a 390, 360, 340 y 320 px, sin red |
| Cableado durante la reproducción | Mediana de 16,7 ms por cuadro en ambas versiones, máximo de 33,4 ms. La flor sigue cambiando. |
| WAV de bajo y WAV con la configuración de silencio | Idénticos al original |
| WAV de la mezcla | Igual longitud. Difiere como mucho en 3 unidades de 16 bits, lo mismo que el original entre dos ejecuciones. |
| HTML autónomo | De 1 189 173 a unos 1 240 140 bytes. Quedan unos 9,8 KB hasta el límite. |

Corregido de paso: en el móvil, el aviso se acortaba al arrastrar y las tomas subían, así que el dedo soltaba el cable fuera del destino. Ahora el espacio queda reservado.

## Pendiente

- Móvil y lápiz reales, lector de pantalla, Safari y Firefox. El tacto de estas pruebas es simulado.
- Decidir la licencia antes de publicar. Kinu figura como `UNLICENSED` y Garden se distribuye con MIT. `NOTICES.txt` aún no menciona Kinu.
- Decidir qué hacer con el ZIP de código fuente. `tools/package.mjs` no copia `vendor/`, así que ese ZIP no se podría instalar. No se ha ejecutado `pnpm package` y los ZIP del repo siguen siendo los de la 0.9.0.

## Fases propuestas

1. Revisar este piloto y resolver la licencia, el límite de tamaño y las clavijas.
2. Pasar los otros tres cables y retirar el SVG.
3. Probar una envolvente y un dial, cada uno con su adaptador.
4. Revisar por separado teclas, pasos y superficies de Bloom.

## Revertir

Revierte el commit del piloto y ejecuta `pnpm install --frozen-lockfile`. El formato `.garden` no cambia.
