# Modular Garden · Hoja de ruta

## Nuestra brújula

1. ¿Hace más placentero tocar?
2. ¿Hace más interesante escuchar?
3. ¿Hace más hermoso observar?

Antes de añadir una función, probémosla tocando. Si no mejora ninguna de las tres experiencias, probablemente sobra.

> Como quien tiene un jardín. Lo tocas, lo cuidas, lo dejas crecer y vuelves para descubrir qué cambió.

**Compose** permite tocar una idea antes de configurar el instrumento. **Grow** deja que la música evolucione sin perder aquello que decidiste conservar. **Watch** convierte la interpretación en una escena de Lowkey que puedes vivir o grabar.

## Estado de la edición web 0.10.0

[El instrumento](README.md) y el [manual](MANUAL.md) reúnen Roots, Bloom en vivo, armonía compartida, Ritmo, Cultivo, escenas, Cosecha, MIDI Learn e Invernadero. Las entregas y la compatibilidad están en el [historial](CHANGELOG.md). Los hitos que siguen conservan la visión original y sus pruebas musicales. Las propuestas de investigación y los formatos nativos permanecen fuera del paquete web.

La prueba de entrada sigue siendo tocar antes de configurar. Abrir Café al sol, escuchar la entrada de Mesas, cambiar el bajo y recuperar la última vuelta. Probar también [un acorde con una mano](MANUAL.md#bloom).

## First Harvest · Rumbo a la 1.0

La edición web 0.10.0 es el punto de partida. Lo que sigue es una propuesta de trabajo, sin fechas comprometidas. Queremos que incluso en un día pesado baste tocar un acorde para que den ganas de quedarse dos horas haciendo música.

### La prueba de fuego · Un EP con cinco semillas

Antes de ampliar el instrumento, terminar cinco canciones en Modular Garden. Publicar cada pieza junto con su semilla editable para que cualquiera pueda abrirla, estudiar el arreglo y transformarla. El EP también sería la presentación de la 1.0.

1. **Café al sol** · Lo-fi hip hop. Partir del ejemplo existente y trabajar la entrada del ritmo después de dos compases de acordes.
2. **Invernadero** · Ambient generativo. Dejar crecer una textura conservando una voz reconocible.
3. **Último tren** · Post-punk. Probar cuánto puede sostener el tema un bajo insistente bajo acordes cambiantes.
4. **Fotosíntesis** · House orgánico. Hacer entrar y salir capas sin romper el pulso.
5. **Después de la lluvia** · Neo soul. Explorar inversiones, articulación y dinámica en una misma progresión.

### Qué pulir al tocar

Durante varios días, anotar cada interrupción del proceso creativo. Guardar la semilla, el gesto que queríamos hacer, qué ocurrió y qué habría permitido seguir tocando. Volver a la misma toma después de cada ajuste.

- Dar a cada sintetizador un carácter propio y afinar la respuesta a la velocidad y la articulación.
- Revisar Follow y Grow en canciones completas. Escuchar si el acompañamiento sigue la armonía y si las variaciones conservan la identidad del motivo.
- Probar semillas de distintos géneros y tocar con controladores MIDI. Preparar el lanzamiento de la 1.0 en GitHub y lofisons.com tras estas pruebas.

### Desktop y escenario

Primero explorar una aplicación independiente y los formatos VST3 y CLAP. En el DAW, probar entrada MIDI, sincronización de tempo y transporte, salidas de audio separadas y exportación MIDI. Con MIDI Out, usar la armonía del jardín para tocar un sintetizador de Arturia o un bajo externo.

La cara de escritorio ya se puede tocar en un navegador con `pnpm build:desktop`. Sirve de referencia para la nativa. Falta lo siguiente, en orden.

1. **Plan musical en Rust.** Portar `score`, `harmony`, `rhythm`, `roots`, `motion` y `project`. Solo la lectura de muestras usa hoy Web Audio. La prueba es que cada semilla dé los mismos eventos, en los mismos tiempos, que la versión TypeScript.
2. **Motor de sonido en Rust.** Voces, percusión, muestras, filtro, eco, sala y compresor. Web Audio aporta hoy el filtro, el compresor y la convolución. Comparar cada timbre con el WAV de la web, por medida y de oído.
3. **Aplicación independiente.** Ventana en [Rune](https://github.com/anomalyco/rune) con Kinu, audio y MIDI del sistema, archivos `.garden`.
4. **Plugin CLAP y VST3.** El mismo motor y la misma ventana. Tempo y transporte del anfitrión, estado guardado en el proyecto, MIDI de entrada y salida y un bus por pista.
5. **Entrega.** Instaladores, firma en Mac y Windows y pruebas en varios DAW.

Rune puede dibujar en una ventana ajena con `LayerHost`, y su documentación menciona el editor de un plugin CLAP o VST3. Nadie lo ha probado aún con Garden. Antes del paso 3, abrir una perilla de Kinu dentro de un DAW real, cerrarla y volverla a abrir. Si falla, conservar el motor y cambiar solo la ventana.

Las órdenes compartidas de la sección Intelligence van sobre el plan musical, no sobre la ventana. Ya hay una primera versión en [`lab/`](lab/README.md), con su puerta MCP local. La aplicación nativa debería conservar las mismas órdenes.

Después, diseñar un modo de interpretación para M-VAVE FM1. Elegir acordes e inversiones, cultivar patrones, abrir filtros, tocar melodías y cambiar de escena sin mirar la computadora. Probar una plantilla física imprimible con la identidad de lofisons.

## Punto de partida

La versión 0.1 genera audio en el navegador. El patrón circular tiene ocho pasos. VCO A toca la melodía, VCO B construye acordes, SUB sigue la armonía y BEAT toca tres máscaras rítmicas. El teclado dispara A y B juntos. Los cables reparten cuatro fuentes entre filtro, eco, sala y salida directa. La reproducción sigue indefinidamente. El WAV reconstruye ocho compases desde el inicio y añade la cola de efectos. La opción Evolución combina una secuencia armónica fija y variaciones de melodía. Variar todavía usa azar sin guardar todas las decisiones del proceso.

Todo lo siguiente es una propuesta de producto. Las versiones indican orden y dependencias, sin fechas comprometidas. Mantener el instrumento local, utilizable sin cuenta, red, modelos ni controlador externo. La impresión de lofisounds, con grano, tinta y todas sus paletas, es la cara de la web, de Invernadero, los vídeos y cualquier emisión que dirija un agente. Kinu, con sus acabados y la forma natural de cada control, es la de la aplicación de escritorio y el plugin. Una vista general para tocar y un panel dedicado al instrumento seleccionado.

## Hitos y pruebas musicales

| Versión | Trabajo | Demostración para cerrar el hito |
| --- | --- | --- |
| 0.2 Roots | Pistas independientes, teclado asignable, grabación y overdub, mixer, patrones de resolución y longitud propias. Prototipo de Bloom. | Tocar cuatro acordes, grabarlos, cambiar al bajo y tocar encima sin interrumpir el pad. |
| 0.3 Rhythm | Drum machine, sampler, recorte, pads y edición por golpe. | Hacer un fill que solo suena cada cuatro compases y recuperar la toma anterior. |
| 0.4 Seeds | Semillas versionadas, Growth, bloqueos, historial y Harvest. | Recuperar los últimos 16 compases después de improvisar y repetir las decisiones musicales desde la semilla. |
| 0.5 Patch | Enrutamiento de audio, CV, Gate, Clock y Pitch. | Modular el filtro del pad con la batería y la probabilidad de notas con un LFO. |
| 0.6 Seasons | Escenas, arreglos, sesiones infinitas y exportación. API de control y CLI experimental. | Armar intro, verso y cierre, tocar cambios en vivo y llevar stems alineados y MIDI a un DAW. |
| 0.7 Hands | MIDI Learn, mapeos y estudio del M-VAVE FM1. | Cambiar de pista con un controlador y retomar un knob sin que salte su valor. |
| 0.8 Greenhouse | Eventos compartidos con Lowkey, pantalla en vivo y video. | Reproducir en pantalla una toma fiel a las notas, automatizaciones y cambios de escena escuchados. |
| 1.0 Garden | Escritorio, optimización, recuperación, distribución y compatibilidad de proyectos. | Abrir jardines anteriores, ensayar sesiones prolongadas sin acumular memoria y recuperar una sesión interrumpida. |

## Roots · La primera tarde con el instrumento

La prioridad es **Bloom**, un instrumento de acordes que también alimenta las otras pistas. Al abrirlo se puede tocar de inmediato. La teoría aparece cuando quieres entender lo que acabas de hacer.

- De [Orchid ORC–1](https://telepathicinstruments.com/products/orchid-orc-1) interesa el gesto de elegir una fundamental, combinar tipo y modificadores, escuchar distintas disposiciones de voces y grabar mientras se explora.
- De [NOPIA MK1](https://www.kickstarter.com/projects/nopia-mk1/nopia-a-semi-modular-harmony-generator) interesa pensar la armonía como un generador semimodular. Nuestra propuesta es compartir un evento armónico entre módulos con interpretaciones propias.
- Diseñar controles originales de MG. En modo guiado, siete grados de la tonalidad y una octava. En libre, doce fundamentales. Conservar el teclado cromático para solos. Ofrecer mayor, menor, disminuido, suspendido, séptimas, novenas y bajos alternativos compatibles.
- Mantener un acorde y explorar **Color** (extensiones), **Apertura** (distancia entre voces), **Movimiento** (conducción al siguiente acorde) y **Gesto** (bloque, rasgueo o arpegio). Mostrar las notas reales y permitir fijar la voz superior o el bajo. Escuchar antes de grabar.
- Primer ejercicio en do mayor. Tocar VI–IV–I–V. Con color de séptima salen Am7, Fmaj7, Cmaj7 y G7. Mantener las notas comunes, bajar el bajo una octava y repartir las notas entre pad y arpegio. Cosechar el bucle, silenciar el arpegio y tocar una melodía encima.

Cada pista (Lead, Pad, Bass, Drums, Air) tiene instrumento, secuencia, ganancia, panorama, mute, solo, envíos y selección de grabación. Elegir pista solo cambia el foco del teclado y los controles. Resolver notas sostenidas al cambiar el foco. Separar transporte global y modo de interpretación por pista.

| Modo | Qué suena |
| --- | --- |
| Manual | Lo que tocas. |
| Loop | El patrón grabado o editado, con sus condiciones explícitas. |
| Grow | Variaciones dentro de los límites elegidos. |
| Follow | Una interpretación de otra pista o del bus armónico, por ejemplo bajo en fundamentales y pad en inversiones cercanas. |

Un evento armónico guarda instante, duración, fundamental, grado si aplica, tipo, extensiones, bajo y notas realizadas. Permitir seguir en vivo o imprimir las notas a un patrón editable. Al imprimir se conserva la toma aunque cambie la armonía después. Evitar ciclos de seguimiento.

## Rhythm y Seasons · Tiempo musical

- **Patrón** por pista con longitud, resolución, swing, desplazamiento y dirección. Probar bajo de 16 pasos, melodía de 15 a igual resolución y pad de ocho blancas. Los primeros dos coinciden de nuevo tras 240 pasos.
- **Drums** con bombo, caja, hats, rim, percusión y samples propios. Por paso editar velocidad, probabilidad, microtiming, repeticiones, afinación, condición, decay y automatización puntual de parámetros. Añadir ritmos euclidianos y variaciones recuperables.
- **Escena** guarda patrones, sonidos, mezcla, conexiones y reglas de crecimiento. Cambiar al siguiente pulso, compás o frase, con opción de conservar colas de efectos.
- **Arreglo** ordena escenas, repeticiones y transiciones. Admitir canción finita, duración objetivo, improvisación grabada o reproducción continua. Poder volver de una improvisación al arreglo.
- Exportar patrón, escena, selección, canción, interpretación, intervalo de tiempo, WAV estéreo, stems con inicio común, MIDI y proyecto. Distinguir reconstrucción de una semilla y reproducción exacta de un audio capturado. Las guitarras, voces y mezcla de producción pueden continuar en el DAW.

## Seeds · Cómo se cultiva una idea

Un archivo `.garden` debe guardar versión del formato y motor, semilla numérica, generador pseudoaleatorio, tonalidad, escala, tempo, compás, motivos, patches, escenas, instrumentos, enrutamiento, límites, bloqueos y referencias a muestras con hash. Incluir recursos cuando sus licencias lo permitan. Avisar de dependencias ausentes. Guardar una copia de la sesión 0.1 antes de migrarla.

Crear desde controles manuales, azar reproducible, un motivo tocado, el análisis de un sample o una descripción en lenguaje natural. Ejemplo inicial *Rain on Saturday*, semilla 421, re menor, 78 BPM, novenas, densidad 32%, movimiento 16%, tensión 24%, humanización 19% y memoria 82%.

| Control de Growth | Decisión musical |
| --- | --- |
| Density | Cuántos eventos ocupan el espacio disponible. |
| Mutation | Con qué frecuencia cambia un motivo. |
| Memory | Cuánto se conserva y cuándo vuelve el motivo inicial. |
| Drift | Desplazamiento gradual y acotado del timbre. |
| Tension | Disonancia, extensiones y resolución. |
| Growth | Velocidad de evolución global. |

Por nota, variar intensidad y tiempo. Por compás, ritmo. Cada 4 compases, motivos. Cada 8, inversiones. Cada 16, entradas y salidas. Cada 32, textura. A más largo plazo, secciones. Son oportunidades configurables para cambiar algo. El silencio y la repetición también son decisiones. Bloquear un parámetro, patrón, pista o armonía por encima de cualquier regla o agente.

**Inteligencia musical local** desde Roots. Conducción de voces, notas comunes y registro por instrumento. Después, motivos con variaciones, cadenas de Markov, probabilidades condicionadas, caminatas acotadas, ritmos euclidianos, autómatas celulares y ruido continuo. Usar flujos de azar independientes por pista y propósito. Verificar que silenciar batería no reescribe la melodía.

**Harvest** conserva un búfer circular limitado de audio, eventos, tempo, controles humanos, decisiones externas y estados periódicos. Recuperar 4, 8, 16 o 32 compases, incluso sin pulsar grabar. Ofrecer audio exacto y copia editable. Para reproducir decisiones externas guardar el resultado aplicado en vez de volver a consultar al modelo. Para sesiones largas volcar por bloques a disco con límites configurables.

## Patch · Catálogo de módulos candidatos

| Familia | Piezas |
| --- | --- |
| Armonía | Bloom (acordes y pads), Roots (bajo), Petals (arpegios), Compass (cuantización) |
| Ritmo y forma | Sunlight (reloj), Rain (ritmos probabilísticos), Seasons (secciones), Prune (retirar eventos), Graft (cruzar motivos) |
| Timbre | Pollen (granular), Soil (ambientes y ruido), Hive (osciladores), Crystals (resonadores), Terrain (wavetable), Memory (sampler) |
| Efectos | Tape (saturación y fluctuación), Moss (reverb), Echo (delay) |
| Control | Orbit (LFO), Wind (azar suave), Tides (envolventes) |
| Observación | Flora (harmonógrafo y scope), Harvest (captura retrospectiva) |

Distinguir audio, control continuo, disparos, reloj y altura por forma y etiqueta además de color. Validar conexiones, rangos, ciclos y realimentación. Aplicar rampas al cambiar cables, proteger la salida y ofrecer deshacer y parada de emergencia.

## Hands y Greenhouse · Del escritorio a la cafetería

Primero MIDI estándar y MIDI Learn. Investigar si el FM1 expone notas, CC, transporte, luces y retorno de estado. Páginas Synth, Mix, Drums, FX, Grow y Live. Evaluar firmware de controlador solo tras verificar revisión, protocolo, recuperación y respaldo. Para un instrumento autónomo verificar además CPU, RAM, almacenamiento y salida de audio. Quedan abiertas ambas posibilidades.

**Greenhouse** empieza con una semilla, duración, velocidad de crecimiento, composición visual y paleta. Ejemplo *Sunday Afternoon*, tiempo infinito, crecimiento lento, MG–02 y ultramar. Cambios opcionales de luz, paleta y densidad por hora local. Salida de pantalla completa a HDMI u OBS, además de archivos. La persona puede intervenir y retirarse.

Compartir con Lowkey un reloj musical y posiciones de muestra, mapa de tempo, notas, velocidades, golpes, valores reales de ADSR, controles, niveles, cambios de cable, escenas, decisiones generativas y señal del máster. Mostrar eventos realmente ejecutados. Mantener el análisis de audio para sesiones externas. Grabar datos suficientes para renderizar de nuevo sin invocar al agente.

Paquete propuesto `.lowkey` con session.json, garden.json, audio/master.wav, stems opcionales, events/ para notas, automatización, patches y escenas, y artwork/. Probar primero importación de una toma y sincronía al principio y al final con cambios de tempo. Después ofrecer MP4 rápido desde MG con el renderizador compartido, paletas y formatos horizontal, cuadrado y vertical. Lowkey conserva edición avanzada, portadas, títulos, sesiones y composiciones. Evitar duplicar el renderizador.

## Investigación interna independiente del producto

Los experimentos de Intelligence quedan fuera de las versiones públicas y de los requisitos para llegar a 1.0. Ninguna función del instrumento necesita modelos ni agentes.

### Intelligence · El DJ residente y el estudio local

**Una interfaz de órdenes compartida** para la app, CLI, MIDI y MCP. El motor mantiene el reloj y sintetiza. El agente trabaja por frases. La primera versión está en [`lab/`](lab/README.md). Falta enviar los eventos a Lowkey.

1. Leer estado resumido con versión, compás, tempo, tonalidad, energía medida, motivos recientes, pistas bloqueadas, intervenciones humanas y próxima ventana de cambio.
2. Proponer una semilla o una modificación acotada. Preescuchar, validar y comparar con la toma actual. En modo asistente esperar aceptación. En modo residente aplicar solo las acciones delegadas.
3. Programar en un compás futuro con identificador único, versión esperada y vencimiento. Si llegó tarde, es inválida o alguien tomó el control, descartar y seguir con el patrón vigente. Registrar lo aplicado y ofrecer deshacer musical al siguiente límite.
4. Publicar eventos hacia Lowkey. Un proceso separado entrega la salida a OBS. El músico inicia y detiene la transmisión. El agente musical carece de acceso a claves de emisión, consola general y publicación.

Ejemplo de decisión para el compás 33, después de escuchar dos frases. La pista de bajo queda bloqueada y el pad lo toca una persona.

```json
{
  "id": "tarde-033",
  "expectedRevision": 12,
  "atBar": 33,
  "expiresAtBar": 33,
  "actions": [
    {"op": "pattern.vary", "track": "hats", "amount": 0.12, "bars": 8},
    {"op": "mix.ramp", "track": "air", "gainDb": -18, "bars": 4}
  ]
}
```

- **CLI** para ensayar guiones reproducibles y pruebas sin interfaz. Versionar el protocolo antes de conectar modelos.
- **MCP local** con herramientas limitadas para observar, crear semillas, proponer, programar, cancelar, cosechar y devolver el control. Empezar con lectura y preescucha. Un HTML aislado necesita un puente local o una app anfitriona. Mantener la edición portátil sin dependencias.
- **Skill de Hermes Agent** con DeepSeek como proveedor candidato. Definir estilo, curva de energía, economía de cambios, silencios, regreso de motivos, límites de mezcla y criterio para cosechar. El agente puede acompañar al músico, componer alternativas o dirigir una emisión. Enviar resúmenes musicales por defecto. Audio y secretos quedan locales. Aprendizaje opcional de gustos a partir de bloqueos, semillas guardadas y cosechas.
- **Prueba de residencia** de una hora. Limitar frecuencia de cambios y coste, respetar locks y prioridades humanas, simular desconexión, órdenes repetidas y retrasos. Medir cortes, deriva, repetición, cambios rechazados y recuperación. Un botón devuelve el control al músico y cancela órdenes pendientes.

**ACE Music v1 Flash** como experimento opcional en un proceso aparte. Cosechar ocho compases, reducir a melodía y acordes, exportar ABC y ensayar una maqueta instrumental o cantada. Comparar con el original y recuperar fragmentos en Memory o Pollen. Otra prueba es preparar interludios antes de una sesión. Comprobar duración, tonalidad, pulso, alineación, calidad, consumo y licencia antes de aprobar audio para emisión. Guardar el audio elegido, su procedencia y los parámetros. Evitar que la inferencia compita con el audio en vivo. Si falla, el instrumento sigue funcionando. El código y los pesos tienen licencias distintas.

## Ingeniería y referencias

Mantener React y TypeScript para el panel. Separar estado musical, planificación de eventos, síntesis, presentación y persistencia. Web Audio primero. Medir latencia y carga antes de migrar DSP a AudioWorklet, Rust o WebAssembly. Compartir pruebas entre directo y exportación. Medir memoria, notas atascadas y deriva audiovisual en sesiones largas.

- [Hermes Agent y MCP](https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp/)
- [ACE Music v1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash) y [licencia de pesos](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE)
- [Lowkey](https://github.com/lofisons/lowkey) y [Kinu](https://github.com/lofisons/ui)
- Referencias para estudiar por separado. Digitakt para secuenciación, OP-Z para actuación audiovisual, Marbles y Labyrinth para azar musical, Bloom de Brian Eno y Peter Chilvers para evolución ambiental y VCV Rack para conexiones.
