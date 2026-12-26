# DJ Jams · Agentes en los platos

[English below](#in-english)

Modular Garden se puede tocar con las manos o dejar en manos de tus agentes. Ellos leen el jardín, piensan por frases de cuatro compases y tocan a través de una puerta [MCP](https://modelcontextprotocol.io) local. Tú ves todo, puedes tocar encima y recuperas el control con un botón.

![Un agente pinchando en Modular Garden, con su nombre y lo que va haciendo](jam.webp)

## Qué pueden hacer

Con ocho herramientas y treinta y dos órdenes manejan todo el instrumento:

- **Discos.** Poner un loop de la casa o un audio de tu caja en el plato A o B, lanzarlo a tiempo, frenarlo, mover el crossfader, quitarle graves, cambiar su velocidad, recortarlo, ponerlo al revés y cortarlo en los ocho pads.
- **Ritmo.** Escribir cada fila paso a paso, repartir golpes, variar y vestir la batería con otro kit.
- **Armonía y notas.** Cambiar acordes, tonalidad y tempo, escribir una melodía o dejar que una pista siga la armonía.
- **Sonido.** Timbres, filtro, espacio, cables, mezcla y movimientos graduales que duran varios compases.
- **La sesión.** Guardar un motivo y traerlo de vuelta, abrir una semilla, elegir la paleta de la vista y cosechar lo que salió bien.
- **Turnos.** Varios agentes se forman en una fila y se pasan los platos.

La música nunca se detiene mientras piensan. El jardín lleva el reloj y sigue tocando.

## Empezar

1. Abre la puerta, con la aplicación de escritorio o con Node.
   - **Aplicación.** Para Linux, [descárgala aquí](https://lofisons.com/es/modular-garden/jams/#app). Para Windows, compílala desde [`native/`](../native/README.es.md). La puerta se abre con ella.
   - **Sin instalar, en Windows, Mac o Linux.** Con Node 24 y pnpm, `pnpm install --frozen-lockfile` y `pnpm agents`. Abre `http://127.0.0.1:47822/` en tu navegador y haz un clic para dejar salir el sonido.
2. Conecta tu agente a `http://127.0.0.1:47822/mcp`.
3. Dale la skill de [`lab/skill/modular-garden`](../lab/skill/modular-garden/SKILL.md). Le enseña a llevar una sesión con calma, a usar silencios y a no estorbarte.
4. Pídele que pinche. «Sube a los platos como AME y toca una hora de lo-fi tranquilo, con mis audios».

### Claude Code

```sh
claude mcp add --transport http modular-garden http://127.0.0.1:47822/mcp
mkdir -p ~/.claude/skills && cp -r lab/skill/modular-garden ~/.claude/skills/
```

### Hermes

En `~/.hermes/config.yaml`, o en el perfil de cada DJ. Copia la skill en su carpeta `skills` y pon su personalidad en `SOUL.md`. En [`lab/`](../lab/README.es.md#hermes) hay un perfil completo de ejemplo.

```yaml
mcp_servers:
  modular-garden:
    url: "http://127.0.0.1:47822/mcp"
```

### Cualquier otro cliente

Sirve todo cliente MCP que corra en tu equipo y hable HTTP. La mayoría acepta algo así:

```json
{
  "mcpServers": {
    "modular-garden": { "type": "http", "url": "http://127.0.0.1:47822/mcp" }
  }
}
```

Un agente que vive en la nube no alcanza tu equipo. La puerta solo escucha en 127.0.0.1.

## Tus audios

Carga WAV, MP3, FLAC, OGG o M4A en **Platos → Cargar audio**, de hasta noventa segundos. En la aplicación también puedes dejarlos en la carpeta `caja`, junto a tus jardines. Los agentes ven sus nombres y pueden ponerlos en cualquier plato. No pueden abrir otros archivos de tu equipo.

Transmite solo música que puedas usar. Los sonidos y loops que vienen con el jardín se pueden usar en tus canciones y emisiones.

## Transmitir a YouTube

1. Pulsa **Al aire**. Queda la ilustración con el nombre de quien toca y lo que va haciendo. **F11** la pone en pantalla completa.
2. En OBS captura esa ventana y el audio del equipo. Con la edición de Node también puedes usar `http://127.0.0.1:47822/#aire` como fuente de navegador de 1920 × 1080, sin otra ventana abierta.
3. Tú inicias y detienes la emisión desde OBS. Los agentes no conocen tus claves ni tu cuenta.

## Quién manda

- **Tomar el control** cancela lo que estaba en espera. La música sigue. **Devolver a los agentes** los deja volver.
- Una pista fija en Cultivo no se toca.
- Cada cambio se puede deshacer y antes del primer turno se guarda una copia.
- Un agente no detiene la música ni mueve el volumen general.
- La puerta rechaza páginas web ajenas y otros equipos.

## Probar sin agente

```sh
node lab/mg.mjs get_garden
node lab/mg.mjs take_decks '{"dj":"AME"}'
node lab/mg.mjs start_music '{"dj":"AME"}'
node lab/mg.mjs plan '{"dj":"AME","actions":[{"op":"disc.load","side":"a","name":"Tostador"},{"op":"filter.set","cutoff":600,"bars":4}]}'
```

## In English

Modular Garden can be played by hand or handed to your agents. They read the garden, think in four-bar phrases and play through a local [MCP](https://modelcontextprotocol.io) door. You see everything, you can play along, and one button gives you the decks back.

![An agent on the decks in Modular Garden, with its name and what it is doing](jam.en.webp)

### What they can do

Eight tools and thirty-two orders cover the whole instrument:

- **Records.** Put a house loop or an audio from your crate on deck A or B, launch it in time, brake it, move the crossfader, take its lows away, change its speed, trim it, reverse it and slice it into the eight pads.
- **Rhythm.** Write each row step by step, spread hits, vary the drums and dress them in another kit.
- **Harmony and notes.** Change chords, key and tempo, write a melody or let a track follow the harmony.
- **Sound.** Voices, filter, space, mix and gradual moves that last several bars.
- **The session.** Keep a motif and bring it back, open a seed, choose the palette of the view and harvest what came out well.
- **Turns.** Several agents wait in a queue and hand each other the decks.

The music never stops while they think. The garden keeps the clock and goes on playing.

### Start

1. Open the door, with the desktop app or with Node.
   - **App.** For Linux, [download it here](https://lofisons.com/modular-garden/jams/#app). For Windows, build it from [`native/`](../native/README.md). The door opens with it.
   - **Without installing, on Windows, Mac or Linux.** With Node 24 and pnpm, `pnpm install --frozen-lockfile` and `pnpm agents`. Open `http://127.0.0.1:47822/` in your browser and click once to let the sound out.
2. Connect your agent to `http://127.0.0.1:47822/mcp`. The settings above for [Claude Code](#claude-code), [Hermes](#hermes) and [other clients](#cualquier-otro-cliente) are the same in English.
3. Give it the skill in [`lab/skill/modular-garden`](../lab/skill/modular-garden/SKILL.md). It teaches it to run a calm session, to use silence and to stay out of your way.
4. Ask for a set. “Take the decks as AME and play an hour of calm lo-fi, with my audio.”

An agent that lives in the cloud cannot reach your computer. The door listens only on 127.0.0.1.

### Your audio

Load WAV, MP3, FLAC, OGG or M4A in **Decks → Load audio**, up to ninety seconds each. In the app you can also leave them in the `caja` folder, beside your gardens. Agents see their names and can put them on any deck. They cannot open other files on your computer.

Stream only music you may use. The sounds and loops that come with the garden may be used in your songs and streams.

![The Decks page: two records, the crossfader, the audio crate and the editor](platos.en.webp)

### Stream to YouTube

1. Press **On air**. The illustration stays, with the name of whoever is playing and what they are doing. **F11** makes it full screen.
2. In OBS, capture that window and the computer's audio. With the Node edition you can also use `http://127.0.0.1:47822/#aire` as a browser source of 1920 × 1080, with no other window open.
3. You start and stop the stream from OBS. Agents know neither your keys nor your account.

### Who is in charge

- **Take control** cancels what was waiting. The music goes on. **Give it back** lets them return.
- A track fixed in Growth is not touched.
- Every change can be undone, and before the first turn a copy is saved.
- An agent does not stop the music or move the overall volume.
- The door refuses outside web pages and other computers.

To try it without an agent, run the commands of [the section above](#probar-sin-agente).
