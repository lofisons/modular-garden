<img src="brand/icon/modular-garden.png" width="120" alt="Modular Garden">

# Modular Garden

[English](README.md)

**Un instrumento de música en vivo, modular e infinito · 0.11.0**

> [!WARNING]
> **Un experimento en etapa temprana.** Algunas funciones pueden no andar bien todavía, y cualquier cosa puede cambiar o romperse antes de las próximas versiones. Guarda una copia de la música que te importe y [avísanos](https://github.com/lofisons/modular-garden/issues) si algo falla.

Toca un acorde y escucha cómo lo siguen el bajo y el arpegio. Graba dos compases, cambia el ritmo o deja que una pista invente pequeñas variaciones. Si sonó algo que te gustó, puedes rescatarlo aunque se te haya olvidado pulsar Grabar.

[Tocar en el navegador](https://lofisons.com/modular-garden/app/) · [Descargar el instrumento](Modular-Garden.zip) · [Aplicación de escritorio](https://lofisons.com/es/modular-garden/jams/#app) · [DJ Jams con agentes](docs/agentes.md)

[Escuchar Café al sol](docs/cafe.mp3) · [Manual ilustrado](docs/Manual-Modular-Garden.pdf) · [Guía de texto](MANUAL.md)

![Invernadero con la tornamesa, el máster y el teclado de Café al sol](docs/invernadero.webp)

## DJ Jams con agentes

Pon dos discos, carga tus propios audios y deja que tus agentes pinchen por ti. La aplicación de escritorio abre una puerta MCP local con la que pueden hacer todo lo que haces tú: poner discos, mover el crossfader, cortar un loop en pads, escribir ritmos y pasarse los platos. Cuando nadie toca con las manos, **Al aire** deja una ilustración lista para transmitir.

![Un agente en los platos, listo para transmitir](docs/jam.webp)

[Cómo conectar tus agentes · How to connect your agents](docs/agentes.md)

## Toca en un minuto

1. Extrae el ZIP y abre `Modular-Garden.html` en un navegador actual. Puedes tocar sin conexión y sin cuenta.
2. Abre **Sesión → Café al sol → Tocar canción**. A los dos compases se suman los demás instrumentos. Abre **Invernadero** para ver qué están tocando.
3. Para tocar tú, vuelve al instrumento, detén la canción y abre **Bloom en vivo**. Mantén **E + 1**. Sin soltar, añade **F** y después **S**. Oirás do mayor, Cadd9 y Cmaj9. En pantalla puedes fijar **Maj**, tocar **C3** y sumar **9** y **M7**.
4. Pulsa **?** o **Manual**. Elige un ejercicio y usa **Ir a** para seguir los pasos junto a los controles. **Esc** corta el sonido fuera de los diálogos.
5. Para conservar tu música, usa **Sesión → ↓ .garden**. **Abrir archivo** recupera el proyecto en otro equipo.

Los tres ejemplos vienen dentro del instrumento y en la carpeta `ejemplos` del ZIP.

| Semilla | Prueba |
| --- | --- |
| **Café al sol** · 76 BPM | Cambia las repeticiones de Mesas. Escucha la entrada y el cierre en **Tocar canción**. |
| **Marea baja** · 62 BPM | Pulsa **Tocar**, baja **Densidad** en Cultivo y deja que vuelvan los silencios. |
| **Andén 7** · 94 BPM | Cuenta siete pasos de bajo sobre la batería. Silencia Hat en Ritmo y contesta con un pad. |

Todo habla español e inglés: la web, la aplicación de escritorio y el manual. Empieza en el idioma de tu sistema y **EN** o **ES** lo cambia mientras tocas. Un enlace puede pedir uno con `?lang=es`.

**Desayuno · 82 BPM** lanza Tostador en A y Cafetera en B. **Solo platos** silencia el jardín sin borrar sus ajustes. **+ Pads** suma el ritmo y **+ Jardín** recupera la mezcla completa.

En B pulsa **Cortar en 8 pads**. B se pausa, A sigue sonando y Ritmo abre un kit nuevo sin pasos. Toca **Z X C V · A S D F** y pulsa **Grabar pads**. Deshacer recupera el kit anterior.


## Dónde tocar

| Panel | Lo que puedes hacer |
| --- | --- |
| [Bloom en vivo](MANUAL.md#bloom) | Tocar con una mano, cambiar de inversión y grabar acordes con sus silencios. **Enfocar** reúne el teclado y la grabación. |
| [Jardín](MANUAL.md#roll) | Pasar de Pad a Bajo, dibujar notas en el piano roll y mezclar Lead, Pad, Bajo, Drums y Aire. |
| [Ritmo](MANUAL.md#drums) | Tocar ocho pads, elegir un kit, importar muestras propias, recortarlas y elegir acentos, repeticiones y condiciones por golpe. |
| [Platos](MANUAL.md#plates) | Poner dos discos a tiempo, con loops de la casa o audios tuyos. Mezclarlos, scratchearlos, editarlos y cortarlos en los pads. |
| [Panel de sonido](MANUAL.md#sound) | Elegir timbres, mover el contorno de volumen y conectar las fuentes al filtro, el eco, la sala o la salida directa. |
| [Cultivo](MANUAL.md#growth) | Guardar la parte que te gusta y variar las demás. Conectar una modulación o grabar con el dedo un recorrido de filtro y eco. |
| [Sesión](MANUAL.md#session) | Guardar semillas, combinar escenas, lanzar cambios a tiempo y recuperar el audio o las notas recientes. |
| [Invernadero](MANUAL.md#watch) | Ver la interpretación en tres formatos, con todas las paletas de Silk o tu propia mezcla, y guardar una imagen. |

**Manual** deja una pista en tus manos. **Loop** repite lo que grabaste. **Follow** escucha la armonía compartida. **Grow** varía la frase según la semilla y tus límites. **Arp** en Lead recorre las notas del acorde. Una pista con tu propio patrón mantiene las notas que escribiste.

## Guarda lo que tocaste

- El instrumento funciona en el navegador. No requiere servidor de audio, cuenta, micrófono ni servicios externos. **Guardar copia** escribe en la biblioteca de este navegador. Al cambiar de jardín puedes recuperar la sesión anterior. La biblioteca y el autoguardado dependen del espacio y de los permisos del sitio. Descarga un `.garden` antes de mover el HTML o borrar datos.
- Una semilla guarda el arreglo y las muestras que usaste. Comprime en un enlace solo proyectos pequeños sin muestras y pide confirmación antes de abrirlos. Comparte únicamente material que puedas distribuir. Los archivos admiten hasta 12 MB. Cada muestra de un pad toma hasta los primeros cuatro segundos, en mono a 24 kHz. Un disco dura hasta noventa segundos.
- **Cosecha** conserva hasta 160 segundos del máster en memoria. Para rescatar una vuelta aunque hayas parado tarde, elige **A compás**. Se toman hasta 32 compases completos del reloj. El WAV respeta los cambios de tempo y las notas se ajustan al tempo del jardín. **Libre** recorta hacia atrás desde el último instante y funciona sin reloj. Guarda el audio antes de volver a tocar después de detener. La copia editable recupera las notas con los sonidos actuales. El WAV en vivo conserva el audio capturado. Si el navegador pierde fragmentos bajo carga, Cosecha avisa cuántos milisegundos faltaron y conserva el pulso con silencio. Para una mezcla del patrón o la canción sin depender del tiempo real, elige **Mezcla WAV**.
- **Mezcla WAV** vuelve a tocar el patrón o una selección de escenas. Admite ocho minutos, estéreo a 44.1 kHz y 16 bits, con 2.5 segundos extra para las colas. El ajuste de pico a −1 dB es opcional. **Pistas ZIP** da cinco WAV alineados hasta cuatro minutos. El compresor de la mezcla puede hacer que su suma difiera del máster. **Archivo MIDI** exporta notas, velocidades, tempos y marcas de escena.
- **Web MIDI** requiere permiso y un navegador compatible. Prueba Chrome o Edge por HTTPS o localhost. Puedes tocar con pantalla, ratón o teclado sin controlador.
- La gota de arriba abre los **Colores**. Elige una paleta y su acento, inventa la tuya o suma un grano de papel.
- **Invernadero** empieza con esa misma tinta. En **Paletas** puedes darle otra. Esa elección se guarda aparte y es la que sale en las imágenes.
- En **Invernadero**, **↓ PNG** guarda la imagen sin controles. **Ligero** reduce el dibujo y conserva el mismo audio. En horizontal puedes elegir 1920 × 1080 o 1280 × 720.

## Desarrollo web

Usamos Node 24 y pnpm. El sonido se sintetiza con Web Audio, junto a un banco de muestras propio. React presenta el instrumento. Un mismo plan musical alimenta la reproducción, el piano roll y las exportaciones.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

| Comando | Resultado |
| --- | --- |
| `pnpm test` | Pruebas de música, proyectos, MIDI, reloj, mezcla y límites de reproducción. |
| `pnpm test:ui` | Geometría, teclas y paletas heredadas de lofisounds. |
| `pnpm build` | Compila TypeScript y crea `dist/Modular-Garden.html` con sus fuentes integradas. |
| `pnpm build:web` | Genera `web-dist/` con rutas relativas, licencias, manifiesto y caché para volver sin conexión. Sirve esa carpeta completa por HTTPS, con barra final en la ruta. |
| `pnpm test:browser` | Con ambos builds presentes, prueba el instrumento en Chromium. Instala Chromium con `pnpm exec playwright install chromium` o define `CHROMIUM`. Requiere `unzip`. `node tools/check.mjs live roll` corre solo esas pruebas. |
| `pnpm guide` | Regenera los dos PDF y las guías de texto a partir de las lecciones y las ilustraciones del instrumento. Requiere Chromium. |
| `pnpm package` | Construye las dos versiones web y dos archivos de distribución, instrumento y código fuente. Usa un shell POSIX, `zip` y `unzip`. |
| `pnpm agents` | Abre el laboratorio, el instrumento con su [puerta para agentes](docs/agentes.md). `pnpm test:agents` prueba sus órdenes. |

La aplicación de escritorio está en Rust y vive en [`native/`](native/README.es.md). Antes de proponer un cambio, lee [cómo contribuir](CONTRIBUTING.md).

`SOAK=900 ON_BAR=1 node tools/soak.mjs` reproduce 15 minutos y comprueba la memoria de audio. Para probar otros motores instala el navegador correspondiente de Playwright y ejecuta `BROWSER=firefox node tools/hosted.mjs` o `BROWSER=webkit node tools/hosted.mjs`.

La versión alojada admite `#manual`, `#seed=cafe`, `#seed=marea` y `#seed=anden`. El servidor solo entrega archivos estáticos. Las semillas de enlace viajan en el fragmento de la URL. La caché de la aplicación se limita a su propia carpeta.

## Nuestra brújula

1. ¿Hace más placentero tocar?
2. ¿Hace más interesante escuchar?
3. ¿Hace más hermoso observar?

Antes de añadir una función, probémosla tocando. Si no mejora ninguna de las tres experiencias, probablemente sobra.

> Como quien tiene un jardín. Lo tocas, lo cuidas, lo dejas crecer y vuelves para descubrir qué cambió.

[Historial](CHANGELOG.md) · [Hoja de ruta](ROADMAP.md) · [Licencia MIT](LICENSE) · lofisons

Todo el instrumento usa [Silk](docs/silk.md), el sistema de diseño de lofisons. Sus controles incluyen primitivas de Audio UI bajo su [licencia MIT](src/components/lofisounds/primitives/LICENSE-audio-ui.txt). Las fuentes y demás dependencias mantienen sus propias licencias, incluidas en `NOTICES.txt`.

El código es MIT. La ventana de la aplicación de escritorio, `native/app`, es GPL-3.0, porque Rune lo pide. Los [sonidos, kits y loops](src/bank/README.md) que vienen con el jardín se pueden usar en tus canciones, vídeos y emisiones.
