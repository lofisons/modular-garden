# Modular Garden · 0.2.2 · Armonía compartida

## Nuestra brújula

1. ¿Hace más placentero tocar?
2. ¿Hace más interesante escuchar?
3. ¿Hace más hermoso observar?

Antes de añadir una función, probémosla tocando. Si no mejora ninguna de las tres experiencias, probablemente sobra.

[Hoja de ruta · Compose, Grow, Watch](ROADMAP.md)

Sintetizador generativo para navegador. La flor cambia con la onda del VCO A y el nivel de salida. La línea que corre debajo muestra la señal del máster.

[Descarga el ZIP](Modular-Garden.zip) · [Escucha Roots](docs/roots.mp3) · [Ve la escena de Lowkey](https://github.com/lofisons/lowkey/blob/main/docs/capturas/garden2.mp4)

## Prueba el ensamble

1. Entra a **Bloom en vivo → Conectar ensamble**. Con el transporte detenido, activa **Hold** y toca una tecla. El pad sostiene las voces, el bajo sigue la fundamental y Lead responde al tempo del proyecto. Con **Aire → Follow** se suma la voz superior una octava arriba.
2. Pon **Lead → Arp**. Elige el recorrido ascendente, descendente o de ida y vuelta y la resolución de negra, corchea o semicorchea. Añade 9 y gira Voicing. El arpegio recorre las notas de la nueva posición sin cambiar la fundamental del bajo.
3. Prueba **Bajo → Manual** para desconectarlo o **Loop** para conservar su propia línea grabada durante la reproducción. Cambiar el modo aquí también lo cambia en Jardín. **Soltar** libera el acorde y desactiva Hold. El botón Ensamble cierra la escucha conjunta y conserva los modos de pista.
4. Activa **Tocar** para sumar batería, clips y progresión. Un acorde en vivo tiene prioridad sobre la progresión y al soltarlo vuelve el acompañamiento en los siguientes pasos. Los cables muestran las voces automáticas y sostenidas, antes de la cola de los efectos. El ritmo y los clips grabados conservan su independencia.

La prueba de integración se ejecuta con `node tools/ensemble.mjs` después de compilar. Comprueba las frecuencias de los osciladores, los cambios de modo y el retorno al arreglo.

## Bloom en vivo

Abre **Bloom en vivo** sin iniciar el transporte. Mantén E y 1 para Do mayor, suma F para añadir la novena y S para la séptima mayor. Suelta un dedo y escucha qué voz desaparece. Los corchetes mueven una voz por octava. Activa Bajo y prueba otra inversión.

- Q W E R eligen Dim, Min, Maj y Sus4. A S D F suman 6, M7, 7 y 9. Las teclas físicas desde 1 hasta Retroceso recorren una octava cromática. Guía baja las notas ajenas a la escala al grado inferior. Con Pentatónica usa Menor para armonizar. Nota toca la fundamental sola.
- Fijar conserva los botones elegidos con el ratón. Pulsar los mantiene mientras haya contacto. Hold sostiene la última fundamental. Esc suelta las voces. La última tecla tiene prioridad.
- MIDI solicita acceso a los dispositivos de entrada del navegador. Admite notas, velocidad y pedal CC64. Prueba en Chromium sobre localhost o HTTPS si el navegador restringe archivos locales. El mapeo específico del FM1 queda pendiente.
- Con Hold activo, pulsa Capturar y vuelve a Jardín. Cada captura guarda las voces del acorde para un compás. La octava del bajo en vivo es independiente. El WAV reproduce el arreglo guardado. La ejecución libre aún no se graba en tiempo real.
- Con el transporte activo, Follow consulta la armonía en vivo al programar nuevos pasos. Los clips grabados mantienen sus propias notas.

Para probar la vista, ejecuta `pnpm build` y `node tools/live.mjs` con Chromium de Playwright o la variable CHROMIUM apuntando al navegador.


![Panel de Modular Garden](docs/roots.webp)

## Primera sesión con Roots y Bloom

Descomprime el ZIP y abre **Modular-Garden.html** en Chrome o Edge. Todo el audio se genera en el navegador. Prueba con volumen bajo.

1. Pulsa **Capturar**. Toca **6 · 4 · 1 · 5** en la fila de números, a tu ritmo. También puedes pulsar los grados VI, IV, I y V. Cada acorde ocupa un compás. Pulsa **Terminar** y **Tocar**.
2. Pulsa **Bajo** en el mezclador y elige **Manual**. Toca con A W S E D F T G Y H U J K o con el piano en pantalla. El pad sigue sonando. Para grabar los cuatro compases completos, elige **16 pasos** y **1/4**.
3. Pulsa **Grabar teclas**, toca y suelta las notas. Al cerrar la toma con **Fin de toma**, lo grabado sigue en bucle. Vuelve a grabar para añadir notas. El primer evento grabado en Manual cambia la pista a Loop. La posición y la duración se cuantizan a la resolución elegida. Pulsar una celda borra sus notas y Deshacer recupera la edición.
4. Escucha la mezcla. Cada tira tiene volumen, panorama, M para silenciar y S para aislar. El piano toca la pista seleccionada. La preescucha de acordes en Jardín usa Pad. Aire es una voz sinusoidal lenta conectada a Sala. Drums reparte bombo, caja y hat en grupos de tres semitonos desde C.
5. Pulsa **WAV**. Elige de 1 a 32 compases entre las duraciones disponibles. El archivo reconstruye los patrones, acordes y notas grabadas desde el principio con la mezcla actual y 2.5 segundos de cola de efectos, a 44.1 kHz y 16 bits estéreo. Para escuchar una sola toma, usa Loop y S. La interpretación sin grabar y los gestos de mezcla en vivo quedan fuera.

## Bloom

**Guiado** ofrece los siete grados de la tonalidad. En la escala pentatónica, los acordes usan la menor de referencia. **Libre** permite elegir una de doce fundamentales y combinarla con el tipo y el color. Movimiento favorece posiciones cercanas al acorde anterior. Apertura desplaza voces de octava y Rasgueo separa las entradas en milisegundos. Los ajustes afectan al siguiente acorde que toques.

Captura hasta 16 compases. Para reemplazar uno, selecciónalo y toca otro acorde. Para quitarlo, selecciónalo y pulsa Quitar. Al capturar, las notas quedan fijas aunque cambies la escala. Con el ensamble desconectado, Lead pasa de Grow a Follow al iniciar la progresión. El mezclador conserva el control de qué pistas suenan.

## Modos por pista

- **Manual** toca el teclado sin acompañamiento en esa pista.
- **Loop** reproduce exclusivamente las celdas grabadas.
- **Follow** acompaña la progresión de Bloom. Sin progresión usa la armonía del panel de sonido. La batería mantiene su patrón rítmico.
- **Grow** usa el motor de patrones y la evolución del panel. Con un acorde de Bloom, adapta las alturas a sus notas y conserva los silencios. En Grow, Follow y Arp una celda grabada sustituye al evento secuenciado de ese paso.
- **Arp** recorre las voces del acorde en Lead. Su dirección y resolución también se aplican al WAV de la progresión capturada.

Cada pista admite de 1 a 32 pasos a resolución de 1/16, 1/8, 1/4 o 1/2. Al acortar el patrón se conservan los pasos ocultos. La progresión avanza siempre un acorde por compás.

## Panel de sonido

Abre **Panel de sonido** para usar la vista original. VCO A controla Lead, VCO B controla Pad, SUB corresponde a Bajo y BEAT a Drums. El teclado de esta vista toca Lead. Arrastra una fuente a otro destino para intercambiar cables. Repite la conexión para desconectar. Corte y Res afectan a Filtro. La envolvente se aplica a las siguientes notas. El círculo edita el patrón de ocho notas de Lead y la rejilla controla los tres ritmos base.

Cambiar de preset reemplaza el proyecto activo, incluida la progresión. Deshacer permite recuperarlo durante la sesión. El navegador recuerda el último estado cuando permite almacenamiento local para ese archivo. La versión 0.2 lee el ajuste anterior de 0.1 y guarda en una clave independiente.


## Desarrollo

Con Node 24 y pnpm, ejecuta `pnpm install --frozen-lockfile`, `pnpm dev`, `pnpm test` y `pnpm build`. El build deja la versión web y un HTML autónomo en dist. Ejecuta `node tools/smoke.mjs` con Chromium de Playwright o indica su ruta en CHROMIUM. La prueba sirve el HTML en memoria, toca el instrumento, cambia cables, exporta audio y revisa la vista móvil.

Motor Web Audio con dos osciladores melódicos, bajo, percusión sintetizada, filtro, retardo con realimentación y reverberación por convolución. Esta versión usa rutas de audio fijas con cuatro destinos intercambiables. Aún no tiene MIDI, CV ni entrada externa.

Componentes y guías de [lofisounds](https://github.com/lofisons/lofisounds/tree/001c93a1f7e88a8190d2ad7c64e3b45d9a7d0073).

Para crear el ZIP con las licencias usa `sh tools/package.sh` desde la raíz del repo.
