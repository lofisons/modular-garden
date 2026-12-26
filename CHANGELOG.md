# Ediciones de Modular Garden

## Sin publicar · El jardín en Silk

La cara web se dibuja ahora con Silk, el sistema de diseño que une la impresión de lofisounds con el tacto de Kinu. El sonido y el formato `.garden` no cambian. La cara de escritorio sigue en Kinu y lo que ve el público, en Silk.

- Empieza en **Plata**, un negro neutro con acento naranja. La gota de arriba abre los **Colores**, con treinta y seis paletas, siete acentos, tu propia mezcla y un grano de papel opcional.
- BPM, raíz, escala y las demás listas cortas son ruedas que se deslizan. También se escriben.
- En el teléfono cada página se divide en partes con sus pestañas. Las teclas y el transporte quedan siempre a la vista.
- **Enfocar** deja solo los acordes y las teclas, también con el teléfono acostado.
- En **Ritmo**, un golpe se acentúa al arrastrarlo hacia arriba. En **Sesión**, las escenas se ordenan arrastrándolas y se repiten al tirar de su orilla.
- Las notas del piano roll se escriben sin ratón con Intro o Insert.
- Invernadero estrena la ilustración de Silk en sus tres formatos, con textura de papel y todas las paletas.
- En el escritorio, Invernadero, Al aire y los vídeos usan la misma ilustración, con el instrumento, la cámara, el papel, el acento y la paleta a elegir. Quien pinchaba con otra paleta la conserva.
- El icono es «Mg» en blanco sobre un círculo neutro, con su sombra menta y モジュラーガーデン en la orilla. Es el mismo en la web y en el escritorio.
- El manual y su PDF describen los controles nuevos.

## 0.10.0 · Dos caras, un jardín

La web conserva la impresión de lofisounds. El mismo instrumento tiene ahora otra cara, en Kinu, para la aplicación de escritorio y el plugin. El formato `.garden` no cambia. Hay cuatro timbres nuevos, y un archivo que los use necesita esta edición.

El sonido

- **Fieltro** es un piano apagado, **Cajita** una caja de música, **Lana** unas cuerdas suaves y **Fuelle** un armonio. Los seis de antes suenan igual.

Navidad

- **Sesión → Modo Navidad** toca diecisiete villancicos de dominio público, uno tras otro, y abre Invernadero con nieve, luces y una flor de nochebuena en el disco. También se entra con el enlace `#seed=navidad`.
- Cada villancico se puede abrir como canción, con una escena por frase, para cambiarlo o exportarlo.
- **Patch → Sonidos cálidos** cambia el sonido de lo que tocas y deja tus notas. Son Chimenea, Chocolate caliente, Cajita de música, Posada, Cobija y Nevada. Llevan un cascabel en Shaker que pesa demasiado para copiar el jardín como enlace.
- Las paletas **Navidad** y **Nochebuena** sirven para cualquier jardín o imagen.

En la web

- El instrumento habla **español e inglés**, con sus catorce ejercicios. Empieza en el idioma del navegador y el botón **EN** o **ES** lo cambia sin parar la música. Los enlaces aceptan `?lang=en` y `?lang=es`. El archivo `.garden` es el mismo en los dos.
- La web ya no graba vídeo. Invernadero se sigue viendo en tres formatos y guarda imágenes. Para una canción, exporta el audio desde Sesión.
- Invernadero y las imágenes ofrecen todas las paletas de lofisounds, claras y oscuras, además de Ume, Pino y tu mezcla de papel, tinta y acento. Empiezan con la tinta del instrumento y puedes darles otra.
- El título queda sin la flor. El icono de la app es ahora una piedra en arena rastrillada.
- En el móvil, los conectores ya no se mueven mientras llevas un cable en el dedo y aceptan el toque un poco por debajo del anillo.

La cara de escritorio, `pnpm build:desktop`

- Funciona todavía dentro de un navegador. Es la referencia para la aplicación nativa y no va en la descarga pública.
- La mezcla es una consola con cinco canales, faders, perillas de paneo y medidores. Los cables son objetos con clavijas y el piano roll suma vista general, selección múltiple y carril de velocidad.
- Los pads son los táctiles de Kinu, de Niebla, y de Arcilla en Orchid. Tres acabados, **Plata**, **Orchid** y **Frosted**. Ninguno cambia una grabación.

## 0.9.0 · El jardín en el navegador

Esta edición reúne el instrumento, su manual y tres proyectos para tocar. Se puede servir desde una carpeta estática y también abrir desde un único HTML. La interfaz y el manual están en español.

### Tocar

- Bloom permite fijar voces, tocar acordes con los dedos y grabar una toma de hasta 32 compases. La sobregrabación conserva los tramos que no tocaste.
- Jardín añade un piano roll, cinco canales con medidores y patrones individuales de hasta 64 pasos. Puedes cambiar la longitud, dirección, resolución, inicio y swing de cada uno.
- Ritmo combina ocho pads, muestras recortables, patrones euclidianos y controles por golpe. Un redoble puede aparecer una sola vez cada cuatro compases.
- El panel de sonido ofrece seis timbres, envolvente, filtro, eco, sala y conexiones de audio. MIDI Learn admite notas y controles con captura suave de los valores.

### Cultivar

- Las variaciones parten de una semilla. Bloquea las pistas que quieras conservar, conecta una modulación o dibuja un movimiento de filtro y eco.
- Fijar una vuelta lleva el resultado al piano roll. Cosecha guarda hasta 160 segundos de audio local y permite recuperar las notas recientes. El corte a compás respeta los tiempos de cada escena y deja fuera la última vuelta si paraste a la mitad.
- La biblioteca admite copias y un respaldo de la sesión anterior. El proyecto `.garden` incluye la música y las muestras, con validación antes de abrir. Los enlaces pequeños se abren con confirmación.

### Compartir

- Ordena hasta doce escenas, cambia a tiempo durante la reproducción y exporta una canción o un tramo a WAV, MIDI o pistas alineadas.
- La paleta de lofisons se hereda al abrir. El jardín puede conservar su propia mezcla de papel, tinta y acento y usarla en la grabación.
- Invernadero escucha el máster y dibuja las notas durante la interpretación. Puede guardar imágenes y grabar con el audio interno en horizontal, cuadrado o vertical.
- El manual incluye 14 ejercicios. Puedes seguirlos en la pantalla del instrumento, leer la guía de texto o imprimir el PDF en A5.

### Compatibilidad

Se leen las claves de guardado anteriores del mismo navegador y origen, si están disponibles. Esas claves se conservan. Un HTML movido, una nueva ruta local o un sitio diferente pueden tener su propio almacenamiento. Haz una copia del proyecto antes de cambiar de entorno.

## 0.2.2 · Armonía compartida

Pad, Bajo, Lead y Aire pueden tomar el acorde de Bloom. El arpegiador y los modos por pista permiten alternar entre interpretación y acompañamiento.

## 0.2.1 · Bloom en vivo

El teclado permite sostener tipos y extensiones de acordes, cambiar la inversión y recibir notas MIDI.

## 0.2 · Roots y Bloom

Primer mezclador de cinco pistas, captura por compás, grabación encima del patrón y selección de la voz que toca el teclado.
