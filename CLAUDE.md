# Claude Code · Modular Garden

Empieza por [la brújula y la hoja de ruta](ROADMAP.md), el [manual](MANUAL.md) y el [historial](CHANGELOG.md). La edición de este repo es la 0.11.0. Hay una edición publicada en [lofisons.com](https://lofisons.com/modular-garden/app/). Algunas secciones del roadmap describen versiones anteriores o propuestas. Verifica el código antes de implementar una función desde cero.

## Antes de editar

Abre Sesión → Café al sol → Tocar canción. Espera la entrada del ritmo y cambia el bajo. Vuelve a Bloom en vivo y toca E + 1, añade F y luego S. Guarda una semilla, ábrela de nuevo y recupera una vuelta desde Cosecha. Registra qué interrumpió la interpretación. Cada cambio debería mejorar al menos una de estas experiencias.

- ¿Hace más placentero tocar?
- ¿Hace más interesante escuchar?
- ¿Hace más hermoso observar?

El instrumento debe poder tocarse sin cuenta, conexión, controlador, agente ni modelo. Todo se dibuja en Silk y sigue [su guía](docs/silk.md): la web (`src/web`), la aplicación de escritorio (`native/app`), el laboratorio y lo que ve el público. La música, los archivos y la sesión (`src/useGarden.ts`) no saben cómo se dibujan. Mantén los controles táctiles, atajos y navegación por teclado. Conserva los proyectos de usuarios y su biblioteca local.

La web habla español e inglés. Cada texto se escribe en español dentro de `tr()` (`src/language.ts`) y su traducción va en `src/english.json`. Los ejercicios se traducen en `src/lessons.en.json`. Los nombres que guarda un proyecto (escalas, timbres, destinos, paneles) siguen en español en el código y en el archivo, y se traducen al dibujarlos. El escritorio, el laboratorio y la bitácora de los agentes también: su inglés va en `native/english.json`, y `native/app/src/tongue.rs` y `lab/english.ts` lo leen. Cada documento público tiene su versión en inglés (`.en.md` o una sección al final).

Solo el escritorio y el laboratorio graban vídeo (`src/film.ts`, `lab/face.tsx`). La web guarda imágenes y su página del manual sobre Invernadero está en `src/web/watch.json`.

## Mapa de trabajo

| Área | Dónde empezar | Prueba de salida |
| --- | --- | --- |
| Acordes y acompañamiento | web/Bloom.tsx, roots.ts, harmony.ts, score.ts | Cambiar acorde en directo, alternar Manual, Follow y Grow y respetar las pistas bloqueadas. |
| Ritmos y arreglos | rhythm.ts, Drums.tsx, RollEditor.tsx, Session.tsx, motion.ts | Hacer un arreglo de más de ocho compases y cambiar de escena sin notas colgadas. |
| Sonido y grabación | engine.ts, player.ts, instruments.ts, harvest.ts, exports.ts | Comparar la interpretación con el WAV, incluidos silencios y colas. Comprobar que el máster se graba sin micrófono. |
| La web | web/, components/silk/ (copia, no se edita aquí) | Tocar con dedo, teclado y ratón en claro, oscuro y a 320 px. Un gesto deja un solo paso en Deshacer. |
| Discos y caja | decks.ts, platters.ts, crate.ts, bank.ts, web/Turntables.tsx | `node tools/check.mjs plates`. Cargar un audio propio, cortarlo en pads, guardar y volver a abrir la semilla. |
| Aplicación nativa | native/ (core, engine, agents, app) | `cargo test` y `node native/compare.mjs`. Un cambio en score, harmony, rhythm, roots, motion, project, engine o lessons.json va también en native/. Con `GARDEN_PICTURES` las pruebas guardan una imagen de cada página. |
| Agentes | lab/ (fuera de src/), native/agents, player.conductor | Pasar las pruebas de [lab/README.es.md](lab/README.es.md). Una orden nueva va en lab/commands.ts y en native/agents, y en [la guía](docs/agentes.md). Borrar lab/ no cambia el instrumento ni las descargas. |
| Semillas y documentación | project.ts, files.ts, examples.ts, lessons.json | Abrir un .garden anterior, exportarlo y volverlo a abrir. Conservar enlaces existentes y regenerar la guía si cambian los pasos. |
| MIDI e imagen | midi.ts, Hands.tsx, Greenhouse.tsx, Prints.tsx, stage.ts, webm.ts | Desconectar el controlador durante una nota. Comprobar la sincronía de imagen y audio al final de la toma. |

Los archivos de la tabla están en src/. Los paneles (Drums, RollEditor, Session y los demás) están en web/. `#face` elige los controles que usan las piezas compartidas. Añade pruebas de regresión en tests/ y usa tools/ para flujos del navegador.

## Trabajo propuesto, en orden

1. **First Harvest, 1.0.** Terminar las cinco piezas del EP de ROADMAP.md. Guardar una semilla editable por tema. Usar los problemas encontrados al tocar para priorizar timbres, dinámica, articulación, armonía y MIDI. Una segunda persona debería poder abrir cada semilla y modificar una parte sin perder las demás.
2. **Escritorio y plugins.** La aplicación ya existe en `native/`. Usarla en equipos reales y luego hacer VST3 y CLAP con el mismo motor. Integrar transporte del anfitrión, restauración de estado, MIDI de entrada y salida y buses por pista. Verificar el exportador MIDI existente. Probar un sintetizador externo y reabrir el proyecto del DAW.
3. **M-VAVE FM1.** Empezar por MIDI Learn y los mensajes documentados del equipo. Probar acordes, inversiones, cambios de pista, filtros, crecimiento y escenas sin mirar la pantalla. Guardar un mapa y dibujar una plantilla imprimible. Validar con hardware antes de prometer compatibilidad. Mantener el firmware fuera de esta etapa.
4. **Lowkey.** Capturar eventos ejecutados y sus posiciones de muestra junto al máster y la semilla. Empezar con una toma y un cambio de tempo. Comparar primer y último ataque en Lowkey, añadir controles, cables y escenas y conservar la reproducción determinista. Reutilizar el renderizador y el diseño de Invernadero.
5. **DJ Jams.** Aprender de sesiones públicas largas y mejorar la skill, las órdenes y los residentes. La prueba de integración es poder retirar `lab/` sin alterar la reproducción, los archivos ni las descargas. No publicar credenciales ni datos personales.

## Entregar y comprobar

Usa Node 24 actualizado y la versión de pnpm indicada en cada repo. Requisitos de navegador y empaquetado en README.es.md.

```sh
pnpm install --frozen-lockfile
pnpm audit
pnpm test
pnpm test:ui
# Si cambian lecciones, instrucciones o versión, ejecuta pnpm guide antes de empaquetar.
pnpm package
sha256sum -c SHA256SUMS
pnpm test:browser
pnpm test:agents
```

Revisa los ZIP, las licencias, las semillas y los cambios de versión. Quien mantiene lofisons.com copia ahí la distribución.

Después de verificar el despliegue y desde este repo, ejecuta `GARDEN_URL=https://lofisons.com/modular-garden/app/ node tools/hosted.mjs`. Si el navegador administrado restringe file://, usa ISOLATE_HTML=1 para probar el HTML en un origen aislado y deja constancia de esa diferencia. Prueba también el acceso directo a #seed=cafe y #manual. Documenta lo observado y distingue las pruebas automatizadas de las sesiones musicales con personas.
