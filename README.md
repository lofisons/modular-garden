# Modular Garden · MG–01

[Hoja de ruta · Compose, Grow, Watch](ROADMAP.md)

Sintetizador generativo para navegador. La flor cambia con la onda del VCO A y el nivel de salida. La línea que corre debajo muestra la señal del máster.

[Descarga el ZIP](Modular-Garden.zip) · [Escucha Jardín de lluvia](docs/jardin.mp3) · [Ve la escena de Lowkey](https://github.com/lofisons/lowkey/blob/main/docs/capturas/garden2.mp4)

![Panel de Modular Garden](docs/jardin.webp)

## Primera sesión

1. Descomprime el ZIP y abre **Modular-Garden.html** en Chrome o Edge. El instrumento lleva las fuentes y el motor de audio integrados.
2. Pulsa **Tocar**. Prueba los cuatro sonidos del menú Patch. Cambiar de preset reemplaza tus ajustes. Deshacer recupera la edición anterior. El último estado se guarda donde el navegador permite almacenamiento local.
3. Arrastra VCO A a Eco. Si el destino ya tiene cable, las dos fuentes intercambian destinos. También puedes pulsar primero la fuente y luego el destino. Repite la misma conexión para silenciar esa fuente. Corte y Res afectan solo a la fuente conectada a Filtro.
4. Cambia la forma de onda pulsando su dibujo. Arrastra los puntos de la envolvente para las notas siguientes. Toca el piano con el mouse o con A W S E D F T G Y H U J K.
5. En el círculo, un clic sube una nota y Mayús + clic la baja. El guion es un silencio. Evolución cambia la armonía cada dos compases y añade variaciones. Bucle repite el patrón. Los cuadros de ritmo encienden bombo, caja y hi-hat.
6. **WAV** genera ocho compases desde el inicio con la configuración actual y 2.5 segundos de cola de efectos en estéreo a 44.1 kHz y 16 bits. Las notas tocadas a mano y las ediciones en vivo quedan fuera de la exportación.

## Desarrollo

Con Node 24 y pnpm, ejecuta `pnpm install --frozen-lockfile`, `pnpm dev`, `pnpm test` y `pnpm build`. El build deja la versión web y un HTML autónomo en dist. Ejecuta `node tools/smoke.mjs` con Chromium de Playwright o indica su ruta en CHROMIUM. La prueba sirve el HTML en memoria, toca el instrumento, cambia cables, exporta audio y revisa la vista móvil.

Motor Web Audio con dos osciladores melódicos, bajo, percusión sintetizada, filtro, retardo con realimentación y reverberación por convolución. Esta primera versión usa rutas de audio fijas con cuatro destinos intercambiables. Aún no tiene MIDI, CV ni entrada externa.

Componentes y guías de [lofisounds](https://github.com/lofisons/lofisounds/tree/001c93a1f7e88a8190d2ad7c64e3b45d9a7d0073).

Para crear el ZIP con las licencias usa `sh tools/package.sh` desde la raíz del repo.
