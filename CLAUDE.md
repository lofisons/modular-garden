# Claude Code · Modular Garden

Empieza por [la brújula y la hoja de ruta](ROADMAP.md), el [manual](MANUAL.md) y el [historial](CHANGELOG.md). La edición de este repo es la 0.10.0. Hay una edición publicada en [lofisons.com](https://lofisons.com/modular-garden/app/). Algunas secciones del roadmap describen versiones anteriores o propuestas. Verifica el código antes de implementar una función desde cero.

## Antes de editar

Abre Sesión → Café al sol → Tocar canción. Espera la entrada del ritmo y cambia el bajo. Vuelve a Bloom en vivo y toca E + 1, añade F y luego S. Guarda una semilla, ábrela de nuevo y recupera una vuelta desde Cosecha. Registra qué interrumpió la interpretación. Cada cambio debería mejorar al menos una de estas experiencias.

- ¿Hace más placentero tocar?
- ¿Hace más interesante escuchar?
- ¿Hace más hermoso observar?

El instrumento público debe poder tocarse sin cuenta, conexión, controlador, agente ni modelo. Hay dos caras y no se mezclan. La web usa Silk (`src/web`), con todas sus paletas, y sigue [su guía](docs/silk.md). La aplicación de escritorio y el plugin usan Kinu (`src/desktop`). Ahí parte de la forma de sus piezas y sigue [la guía de adopción](docs/kinu.md). Invernadero, las imágenes, los vídeos y las sesiones dirigidas por agentes son siempre de Silk, en las dos. Un acabado de Kinu nunca cambia una grabación. La música, los archivos y la sesión (`src/useGarden.ts`) se comparten. Un cambio de comportamiento va ahí o en las dos caras. Mantén los controles táctiles, atajos y navegación por teclado. Conserva los proyectos de usuarios y su biblioteca local.

La web habla español e inglés. Cada texto se escribe en español dentro de `tr()` (`src/language.ts`) y su traducción va en `src/english.json`. Los ejercicios se traducen en `src/lessons.en.json`. Los nombres que guarda un proyecto (escalas, timbres, destinos, paneles) siguen en español en el código y en el archivo, y se traducen al dibujarlos. El escritorio está en español.

Solo el escritorio y el laboratorio graban vídeo (`src/film.ts`, `movies` en `#face`). La web guarda imágenes y su página del manual sobre Invernadero está en `src/web/watch.json`.

## Mapa de trabajo

| Área | Dónde empezar | Prueba de salida |
| --- | --- | --- |
| Acordes y acompañamiento | web/Bloom.tsx, desktop/Bloom.tsx, roots.ts, harmony.ts, score.ts | Cambiar acorde en directo, alternar Manual, Follow y Grow y respetar las pistas bloqueadas. |
| Ritmos y arreglos | rhythm.ts, Drums.tsx, RollEditor.tsx, Session.tsx, motion.ts | Hacer un arreglo de más de ocho compases y cambiar de escena sin notas colgadas. |
| Sonido y grabación | engine.ts, player.ts, instruments.ts, harvest.ts, exports.ts | Comparar la interpretación con el WAV, incluidos silencios y colas. Comprobar que el máster se graba sin micrófono. |
| Cara web | web/, components/silk/ (copia, se cambia en lofisounds) | Tocar con dedo, teclado y ratón en claro, oscuro y a 320 px. Un gesto deja un solo paso en Deshacer. |
| Cara de escritorio | desktop/, desktop/kinu/ | Lo mismo en los tres acabados. Pasar `pnpm test:desktop`. Un gesto deja un solo paso en Deshacer. |
| Aplicación nativa | native/ (core, engine, agents, app) | `cargo test` y `node native/compare.mjs`. Un cambio en score, harmony, rhythm, roots, motion, project, engine o lessons.json va también en native/. Privada: no entra en la web ni en los ZIP. |
| Agentes | lab/ (fuera de src/), player.conductor | Pasar las pruebas de [lab/README.md](lab/README.md). Borrar lab/ no cambia el instrumento ni las descargas. |
| Semillas y documentación | project.ts, files.ts, examples.ts, lessons.json | Abrir un .garden anterior, exportarlo y volverlo a abrir. Conservar enlaces existentes y regenerar la guía si cambian los pasos. |
| MIDI e imagen | midi.ts, Hands.tsx, Greenhouse.tsx, Prints.tsx, stage.ts, webm.ts | Desconectar el controlador durante una nota. Comprobar la sincronía de imagen y audio al final de la toma. |

Los archivos de la tabla están en src/. Los paneles (Drums, RollEditor, Session y los demás) existen en web/ y en desktop/. `#face` elige los controles que usan las piezas compartidas. Añade pruebas de regresión en tests/ y usa tools/ para flujos del navegador.

## Trabajo propuesto, en orden

1. **First Harvest, 1.0.** Terminar las cinco piezas del EP de ROADMAP.md. Guardar una semilla editable por tema. Usar los problemas encontrados al tocar para priorizar timbres, dinámica, articulación, armonía y MIDI. Una segunda persona debería poder abrir cada semilla y modificar una parte sin perder las demás.
2. **Escritorio y plugins.** Separar el plan musical del reloj y la salida Web Audio. Crear pruebas con las mismas semillas, tempos y eventos antes de escribir el motor nativo. La ruta propuesta, con Rust y Rune, está en ROADMAP.md. Probar primero una aplicación independiente y luego VST3 y CLAP. Integrar transporte del anfitrión, restauración de estado, MIDI de entrada y salida y buses por pista. Verificar el exportador MIDI existente. Probar un sintetizador externo y reabrir el proyecto del DAW.
3. **M-VAVE FM1.** Empezar por MIDI Learn y los mensajes documentados del equipo. Probar acordes, inversiones, cambios de pista, filtros, crecimiento y escenas sin mirar la pantalla. Guardar un mapa y dibujar una plantilla imprimible. Validar con hardware antes de prometer compatibilidad. Mantener el firmware fuera de esta etapa.
4. **Lowkey.** Capturar eventos ejecutados y sus posiciones de muestra junto al máster y la semilla. Empezar con una toma y un cambio de tempo. Comparar primer y último ataque en Lowkey, añadir controles, cables y escenas y conservar la reproducción determinista. Reutilizar el renderizador y el diseño de Invernadero.
5. **Laboratorio privado.** Mantener The Gardener, la integración de agentes, Radio y los experimentos opcionales en un entorno independiente. Usar la nota interna de Notion. La prueba de integración es poder retirar todo el laboratorio sin alterar la reproducción, los archivos ni las descargas públicas. No publicar credenciales, prompts ni servicios internos.

## Entregar y comprobar

Usa Node 24 actualizado y la versión de pnpm indicada en cada repo. Requisitos de navegador y empaquetado en README.md. Trabaja con clones hermanos de modular-garden y lofisons.

```sh
pnpm install --frozen-lockfile
pnpm audit
pnpm test
pnpm test:ui
# Si cambian lecciones, instrucciones o versión, ejecuta pnpm guide antes de empaquetar.
pnpm package
sha256sum -c SHA256SUMS
pnpm test:browser
pnpm test:desktop
```

Revisa los ZIP, las licencias, las semillas y los cambios de versión. Sigue [la guía de integración de lofisons](https://github.com/lofisons/lofisons/blob/main/CLAUDE.md) para copiar la distribución, compilar Astro y comprobar Cloudflare Pages. El Site de ChatGPT es una copia privada separada. Actualizar GitHub no lo modifica.

Después de verificar el despliegue y desde este repo, ejecuta `GARDEN_URL=https://lofisons.com/modular-garden/app/ node tools/hosted.mjs`. Si el navegador administrado restringe file://, usa ISOLATE_HTML=1 para probar el HTML en un origen aislado y deja constancia de esa diferencia. Prueba también el acceso directo a #seed=cafe y #manual. Documenta lo observado y distingue las pruebas automatizadas de las sesiones musicales con personas.
