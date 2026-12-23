# Modular Garden nativo

La aplicación para Windows y Linux, en Rust y [Rune](https://github.com/anomalyco/rune). Sin navegador ni Node. Es privada: no entra en la web ni en las descargas públicas.

| Carpeta | Qué hace | Referencia |
| --- | --- | --- |
| `core/` | Plan musical y formato `.garden`. | `src/score.ts`, `harmony.ts`, `rhythm.ts`, `roots.ts`, `motion.ts`, `project.ts` |
| `engine/` | Voces, percusión, efectos y WAV. | `src/engine.ts`, `player.ts`, `exports.ts` |
| `agents/` | Órdenes, turnos y puerta MCP en 127.0.0.1:47822. | `lab/` |
| `app/` | La ventana en Kinu, la vista al aire en lofisounds, audio y MIDI del sistema. | `src/desktop/`, `lab/Air.tsx` |
| `pack/` | Los instaladores. | |

`core`, `engine` y `agents` son MIT. `app` es GPL-3.0.

## Abrir

```sh
cd native
cargo run --release -p garden-app
```

`GARDEN_PORT` cambia la puerta y `GARDEN_DATA` la carpeta de los jardines. Por defecto están en `%APPDATA%\Modular Garden` o `~/.local/share/modular-garden`. Lo que guardó la edición de Electron no aparece aquí. Descarga antes sus `.garden` y ábrelos.

En la vista al aire, **F11** alterna la pantalla completa y **Esc** vuelve.

## Comprobar

```sh
cd native
cargo test
node compare.mjs
node parity.mjs
```

`compare.mjs` mide cada timbre contra Web Audio en Chromium. `parity.mjs` compara eventos con la versión TypeScript. Las pruebas de `app/src/qa.rs` tocan la ventana sin pantalla. Con `GARDEN_PICTURES=carpeta` guardan una imagen de cada página.

## Empaquetar

```sh
python3 pack/pack.py
```

En Linux, con `mingw-w64`, `nsis`, `libasound2-dev` y `dpkg-deb`. `windows` o `linux` arma uno solo. Los archivos quedan en `native/dist`. Los ejecutables van sin firma.

## Falta

Vídeos e imágenes de Invernadero, enlaces para compartir, manual y lecciones, y la mezcla propia de papel, tinta y acento. El plugin CLAP y VST3 usará el mismo motor.
