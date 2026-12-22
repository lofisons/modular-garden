# Ediciones de Modular Garden

## 0.10.0 · Piezas de Kinu

Toda la interfaz pasa a Kinu, el sistema de diseño de lofisons. El motor de sonido y el formato `.garden` no cambian.

- La mezcla es una consola con cinco canales, faders, perillas de paneo y medidores. Bloom y Ritmo usan pads y pasos con luz. Las teclas tienen volumen y se hunden al tocarlas.
- Los cuatro cables del panel de sonido son objetos con clavijas. Al cruzarlos se siguen intercambiando.
- El piano roll suma vista general, selección múltiple, cuantización con intensidad, duplicado y un carril de velocidad.
- La envolvente se edita arrastrando sus puntos sobre un eje de tiempo real.
- El instrumento es oscuro y ofrece cuatro acabados. **Niwa** es el propio del jardín y el que ves al entrar. Es claro, sobre verde matcha, con arena rastrillada, cedro y pasteles limpios de durazno, cielo, lila, menta y mantequilla. Cada acorde conserva su color en el pad y en la progresión. El naranja intenso queda para el botón principal, lo que suena y lo que tocas. **Plata**, **Orchid** y **Frosted** vienen de Kinu.
- Invernadero, las imágenes y los vídeos son de lofisounds. Ofrecen todas sus paletas, claras y oscuras, además de Ume, Pino y tu mezcla de papel, tinta y acento. La primera vez usan los colores que ya habías guardado. El acabado del instrumento no los cambia.
- El título queda sin la flor. El icono de la app es ahora una piedra en arena rastrillada.
- En el móvil, los conectores ya no se mueven mientras llevas un cable en el dedo.
- El panel deja de usar los controles de lofisounds. Se retiran Audio UI, Remix Icon y UI SDK.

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
