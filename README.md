<img src="brand/icon/modular-garden.png" width="120" alt="Modular Garden">

# Modular Garden

[Español](README.es.md)

**An instrument for live, modular, endless music · 0.11.0**

> [!WARNING]
> **An experiment at an early stage.** Some features may not work well yet, and anything may change or break before the next versions. Keep a copy of the music you care about, and [tell us](https://github.com/lofisons/modular-garden/issues) when something fails.

Play a chord and hear the bass and the arpeggio follow it. Record two bars, change the rhythm or let a track invent small variations. If you liked something you heard, you can rescue it even if you forgot to press Record.

[Play in the browser](https://lofisons.com/modular-garden/app/?lang=en) · [Download the instrument](Modular-Garden.zip) · [Desktop app](https://lofisons.com/modular-garden/jams/#app) · [DJ Jams with agents](docs/agentes.md#in-english)

[Listen to Café al sol](docs/cafe.mp3) · [Illustrated guide](docs/Modular-Garden-Guide.pdf) · [Text guide](MANUAL.en.md)

![Greenhouse with the turntable, the master and the keyboard of Café al sol](docs/invernadero.webp)

## DJ Jams with agents

Put on two records, load your own audio and let your agents DJ for you. The desktop app opens a local MCP door through which they can do everything you do: put records on, move the crossfader, slice a loop into pads, write beats and hand each other the decks. When nobody is playing by hand, **On air** leaves an illustration ready to stream.

![An agent on the decks, ready to stream](docs/jam.en.webp)

[How to connect your agents](docs/agentes.md#in-english)

## Play in a minute

1. Extract the ZIP and open `Modular-Garden.html` in an up-to-date browser. You can play with no connection and no account.
2. Open **Session → Café al sol → Play song**. After two bars the other instruments join in. Open **Greenhouse** to see what they are playing.
3. To play yourself, go back to the instrument, stop the song and open **Live Bloom**. Hold **E + 1**. Without letting go, add **F** and then **S**. You will hear C major, Cadd9 and Cmaj9. On screen you can latch **Maj**, play **C3** and add **9** and **M7**.
4. Press **?** or **Manual**. Choose an exercise and use **Go to** to follow its steps beside the controls. **Esc** cuts the sound outside the dialogs.
5. To keep your music, use **Session → ↓ .garden**. **Open file** brings the project back on another computer.

The three examples come inside the instrument and in the `ejemplos` folder of the ZIP.

| Seed | Try |
| --- | --- |
| **Café al sol** · 76 BPM | Change the repeats of Mesas. Listen to the entrance and the ending with **Play song**. |
| **Marea baja** · 62 BPM | Press **Play**, lower **Density** in Growth and let the silences come back. |
| **Andén 7** · 94 BPM | Count seven bass steps over the drums. Mute Hat in Rhythm and answer with a pad. |

Everything speaks English and Spanish: the web, the desktop app and the manual. It starts in the language of your system, and **EN** or **ES** changes it while you play. A link can ask for one with `?lang=en`.

**Breakfast · 82 BPM** starts Tostador on A and Cafetera on B. **Decks only** silences the garden while preserving its settings. **+ Pads** adds the rhythm and **+ Garden** restores the full mix.

On B press **Slice to 8 pads**. B pauses, A keeps playing and Rhythm opens a fresh kit with no steps. Play **Z X C V · A S D F** and press **Record pads**. Undo restores the previous kit.


## Where to play

| Panel | What you can do |
| --- | --- |
| [Live Bloom](MANUAL.en.md#bloom) | Play with one hand, change inversions and record chords with their silences. **Focus** brings the keyboard and the recording together. |
| [Garden](MANUAL.en.md#roll) | Go from Pad to Bass, draw notes on the piano roll and mix Lead, Pad, Bass, Drums and Air. |
| [Rhythm](MANUAL.en.md#drums) | Play eight pads, choose a kit, bring in and trim your own samples and set accents, repeats and conditions for each hit. |
| [Decks](MANUAL.en.md#plates) | Put on two records in time, with house loops or your own audio. Mix, scratch, edit and slice them into the pads. |
| [Sound panel](MANUAL.en.md#sound) | Choose sounds, move the volume contour and connect the sources to the filter, the echo, the room or the direct output. |
| [Growth](MANUAL.en.md#growth) | Keep the part you like and vary the rest. Connect a modulation or record a path of filter and echo with your finger. |
| [Session](MANUAL.en.md#session) | Save seeds, combine scenes, launch changes in time and recover recent audio or notes. |
| [Greenhouse](MANUAL.en.md#watch) | Watch the performance in three formats, with every Silk palette or your own mix, and save a picture. |

**Manual** leaves a track in your hands. **Loop** repeats what you recorded. **Follow** listens to the shared harmony. **Grow** varies the phrase within the seed and your limits. **Arp** on Lead runs through the notes of the chord. A track with a pattern of its own keeps the notes you wrote.

## Keep what you played

- The instrument runs in the browser. It needs no audio server, account, microphone or outside service. **Save copy** writes to this browser's library, and when you change gardens you can recover the previous session. The library and the autosave depend on the space and permissions of the site. Download a `.garden` before you move the HTML or clear data.
- A seed holds the arrangement and the samples you used. Only small projects without samples fit in a link, and it asks before opening one. Share only material you may distribute. Files go up to 12 MB. Each pad sample takes up to its first four seconds, in mono at 24 kHz. A record lasts up to ninety seconds.
- **Harvest** keeps up to 160 seconds of the master in memory. To rescue a loop even if you stopped late, choose the cut by bars. It takes up to 32 whole bars of the clock. The WAV respects tempo changes and the notes adjust to the garden's tempo. The free cut trims back from the last instant and works without the clock. Save the audio before you play again after stopping. The editable copy recovers the notes with the current sounds. If the browser drops fragments under load, Harvest says how many milliseconds were missing and keeps the pulse with silence. For a mix of the pattern or the song that does not depend on real time, export the WAV mix.
- **The WAV mix** plays the pattern or a selection of scenes again. It allows eight minutes, stereo at 44.1 kHz and 16 bits, plus 2.5 seconds for the tails. The peak gain to −1 dB is optional. **The track ZIP** gives five aligned WAVs of up to four minutes. The compressor of the mix can make their sum differ from the master. **The MIDI file** exports notes, velocities, tempos and scene markers.
- **Web MIDI** needs permission and a browser that supports it. Try Chrome or Edge over HTTPS or localhost. You can play with the screen, the mouse or the keyboard without a controller.
- The drop at the top opens the **Colors**. Choose a palette and its accent, make your own or add a paper grain.
- **Greenhouse** starts with that same ink. In **Palettes** you can give it another one. That choice is kept apart and is the one your pictures use.
- In **Greenhouse**, **↓ PNG** saves the picture without controls. **Light** makes the drawing smaller and keeps the same audio. In landscape you can choose 1920 × 1080 or 1280 × 720.

## Web development

We use Node 24 and pnpm. The sound is synthesized with Web Audio, together with a sample bank of our own. React presents the instrument. One musical plan feeds the playback, the piano roll and the exports.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

| Command | Result |
| --- | --- |
| `pnpm test` | Tests of music, projects, MIDI, clock, mix and playback limits. |
| `pnpm test:ui` | Geometry, keys and palettes inherited from lofisounds. |
| `pnpm build` | Compiles TypeScript and makes `dist/Modular-Garden.html` with its fonts inside. |
| `pnpm build:web` | Makes `web-dist/` with relative paths, licenses, a manifest and a cache for coming back offline. Serve that whole folder over HTTPS, with a trailing slash in the path. |
| `pnpm test:browser` | With both builds present, tests the instrument in Chromium. Install Chromium with `pnpm exec playwright install chromium` or set `CHROMIUM`. Needs `unzip`. `node tools/check.mjs live roll` runs only those tests. |
| `pnpm guide` | Makes both PDFs and text guides again from the lessons and the drawings of the instrument. Needs Chromium. |
| `pnpm package` | Builds the two web versions and two distribution files, instrument and source. Uses a POSIX shell, `zip` and `unzip`. |
| `pnpm agents` | Opens the laboratory, the instrument with its [door for agents](docs/agentes.md#in-english). `pnpm test:agents` tests its orders. |

The desktop app is in Rust and lives in [`native/`](native/README.md). Before proposing a change, read [how to contribute](CONTRIBUTING.md#in-english).

`SOAK=900 ON_BAR=1 node tools/soak.mjs` plays 15 minutes and checks the audio memory. To try other engines, install that Playwright browser and run `BROWSER=firefox node tools/hosted.mjs` or `BROWSER=webkit node tools/hosted.mjs`.

The hosted version accepts `#manual`, `#seed=cafe`, `#seed=marea` and `#seed=anden`. The server only delivers static files. Seeds in links travel in the fragment of the URL. The app's cache keeps to its own folder.

## Our compass

1. Does it make playing more of a pleasure?
2. Does it make listening more interesting?
3. Does it make watching more beautiful?

Before adding a feature, let's try it by playing. If it improves none of the three, it probably isn't needed.

> Like someone who has a garden. You touch it, you tend it, you let it grow and you come back to find out what changed.

[Changelog](CHANGELOG.en.md) · [Roadmap](ROADMAP.en.md) · [MIT license](LICENSE) · lofisons

The whole instrument uses [Silk](docs/silk.md#in-english), lofisons' design system. Its controls include Audio UI primitives under their [MIT license](src/components/lofisounds/primitives/LICENSE-audio-ui.txt). Fonts and other dependencies keep their own licenses, included in `NOTICES.txt`.

The code is MIT. The window of the desktop app, `native/app`, is GPL-3.0, because Rune requires it. The [sounds, kits and loops](src/bank/README.md) that come with the garden may be used in your songs, videos and streams.
