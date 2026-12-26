# Modular Garden nativo

[English](README.md)

> [!WARNING]
> **Un experimento en etapa temprana.** Algunas funciones pueden no andar bien todavía, y cualquier cosa puede cambiar o romperse antes de las próximas versiones.

La aplicación para Windows y Linux, en Rust y [Rune](https://github.com/anomalyco/rune). Sin navegador ni Node. Abre además la puerta MCP con la que [tus agentes pinchan](../docs/agentes.md).

| Carpeta | Qué hace | Referencia |
| --- | --- | --- |
| `core/` | Plan musical y formato `.garden`. | `src/score.ts`, `harmony.ts`, `rhythm.ts`, `roots.ts`, `motion.ts`, `project.ts` |
| `engine/` | Voces, percusión, efectos y WAV. | `src/engine.ts`, `player.ts`, `exports.ts` |
| `agents/` | Órdenes, turnos y puerta MCP en 127.0.0.1:47822. | `lab/` |
| `app/` | La ventana, Invernadero y los vídeos en [Silk](../docs/silk.md), audio y MIDI del sistema. | `src/web/`, `lab/Air.tsx`, `src/Greenhouse.tsx` |
| `pack/` | Los instaladores. | |

`core`, `engine` y `agents` son MIT. `app` es GPL-3.0.

## Instalar en Linux

Descarga [el paquete](https://lofisons.com/es/modular-garden/jams/#app). En Debian, Ubuntu o Mint usa el `.deb`. En otra distribución, el `.tar.xz` se instala solo para tu usuario.

```sh
sudo apt install ./Modular-Garden-0.11.0-amd64.deb
# o
tar xf Modular-Garden-0.11.0-linux-x64.tar.xz && ./modular-garden/install.sh
```

## Desde el código

```sh
cd native
cargo run --release -p garden-app
```

`GARDEN_PORT` cambia la puerta y `GARDEN_DATA` la carpeta de los jardines. Por defecto están en `%APPDATA%\Modular Garden` o `~/.local/share/modular-garden`. Necesita Rust, con la versión de `rust-toolchain.toml`, y en Linux `libasound2-dev`.

Al pie eliges la paleta de la ventana, su acento, el grano de papel y el idioma. Se recuerdan.

## Idioma

La ventana se escribe en español, que es la clave de cada texto, como en la web. El inglés está en `src/english.json`, que comparte con la web, y en `native/english.json`, con lo que solo dicen la ventana y los agentes. `app/src/tongue.rs` traduce al dibujar. Una prueba recorre todas las páginas en inglés y falla si algo queda en español.

## Platos y caja

**Platos** gira dos discos a tiempo. La caja junta los loops de la casa y tus audios, en `caja/`, dentro de la carpeta de los jardines. Suelta archivos en la ventana o cópialos ahí. Los agentes ven los mismos nombres. Un disco viaja dentro del `.garden`.

## Invernadero

**Invernadero** abre la ilustración de Silk con sus controles. **Al aire** la abre limpia, para una emisión. **F11** alterna la pantalla completa y **Esc** vuelve.

- **Vista y color** elige el instrumento (**Jardín MG–02**, **Modular MG–01** o los dos **Por turnos**, cada dieciséis compases), la cámara, el papel, el acento y una de las cuarenta paletas. También mezcla la tuya. Los colores se guardan con la ventana.
- La ilustración es `silk-film`, la misma que usan los vídeos de Lowkey. Pinta aparte, a 30 cuadros, así que una ventana ocupada no detiene la emisión. Las notas escritas se ven venir y las que toca una mano llegan al sonar.
- **PNG** guarda el cuadro. **Grabar vídeo** captura lo que se toca, con una cámara propia que no depende de la ventana.
- **Vídeo de la canción** la calcula aparte con otra sesión y otro motor. No toca lo que suena.
- Los vídeos son MP4 con H.264 y AAC a 30 cuadros, en 16:9, 1:1 y 9:16. Una toma sin destino queda en `videos/`, dentro de la carpeta de los jardines.

## Ruedas y teclas

Bloom tiene dos ruedas junto a las teclas. **Pitch** dobla dos semitonos y vuelve sola. **Mod** añade vibrato y se queda. También las mueven Z, X y las de un controlador MIDI, sin configurarlas. Alcanzan lo que toca la mano y las pistas que siguen su acorde. Los patrones no se mueven. Suenan en Cosecha y en los vídeos de una interpretación, pero no se guardan en la toma de acordes, el `.garden` ni el MIDI. Las teclas llenan el ancho, de una a cuatro octavas.

## Navidad

Las paletas **Navidad** y **Nochebuena** visten la ilustración: nieve, luces que se encienden con las notas, esferas, y una flor de nochebuena en el disco. Sale igual al aire, en PNG y en los vídeos, en los tres formatos. El dibujo está en `app/src/feast.rs` y depende solo del compás.

- **Caja de música**, en la franja de agentes, toca villancicos sin parar y sin modelo. Usa las órdenes de cualquier DJ. Si alguien se forma en la fila, termina su villancico y le deja los platos.
- **Sesión → Villancicos** abre uno como canción con escenas, para editarla, filmarla o exportarla.
- El cancionero es `src/carols.json`. Son diecisiete melodías de dominio público, por frases de cuatro compases. La frase 0 es la entrada. La web y `lab/commands.ts` leen el mismo archivo.
- **Patch → Sonidos cálidos** viste lo que ya suena: Chimenea, Cajita de música, Chocolate caliente, Posada, Nevada y Cobija. Cambia timbres, contorno, filtro, espacio y niveles, y pone un cascabel en Shaker si esa fila no tiene muestra. No toca notas, tempo ni armonía. Están en `src/looks.json` y un agente se los pone con `sound.dress`. El cascabel va dentro del jardín y pesa unos 20 kB, demasiado para copiarlo como enlace.

`MINUTES=60 cargo test -p garden-app the_music_box_lasts -- --ignored --nocapture` toca una hora en un par de minutos.

Los enlaces son los de la web. Se abren allí y aquí. El manual sale de `src/lessons.json` y `src/lessons.en.json`. Lo que solo pasa en un navegador se cambia en `app/src/manual.rs` y `app/src/here.en.json`, y una prueba avisa si la lección cambió.

## Silk

`app/silk/` y `app/silk-film/` son copias de Silk. No se editan aquí. Quien mantiene Silk las vuelve a copiar:

```sh
node ../lofisounds/silk/rune/copy.mjs native/app/silk
node ../lofisounds/silk/film-rs/copy.mjs native/app/silk-film
node native/app/palettes.mjs
```

La última orden escribe `app/src/born.rs` con las cuatro paletas que nacieron en el jardín, desde `src/palettes.ts`.

## Comprobar

```sh
cd native
cargo test
node compare.mjs
node parity.mjs
```

`compare.mjs` mide cada timbre contra Web Audio en Chromium. `parity.mjs` compara eventos con la versión TypeScript. Las pruebas de `app/src/qa.rs` tocan la ventana sin pantalla. Con `GARDEN_PICTURES=carpeta` guardan una imagen de cada página y los vídeos.

## Empaquetar

```sh
python3 pack/pack.py
```

En Linux, con `mingw-w64`, `nsis`, `libasound2-dev` y `dpkg-deb`. `windows` o `linux` arma uno solo. Los archivos quedan en `native/dist`. Los ejecutables van sin firma.

## Falta

El plugin CLAP y VST3, con el mismo motor y la misma ventana. Usarla en equipos reales con Windows, tarjeta gráfica y controlador MIDI.
