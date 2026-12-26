# Native Modular Garden

[Español](README.es.md)

> [!WARNING]
> **An experiment at an early stage.** Some features may not work well yet, and anything may change or break before the next versions.

The app for Windows and Linux, in Rust and [Rune](https://github.com/anomalyco/rune). No browser and no Node. It also opens the MCP door through which [your agents DJ](../docs/agentes.md#in-english).

| Folder | What it does | Reference |
| --- | --- | --- |
| `core/` | Musical plan and `.garden` format. | `src/score.ts`, `harmony.ts`, `rhythm.ts`, `roots.ts`, `motion.ts`, `project.ts` |
| `engine/` | Voices, percussion, effects and WAV. | `src/engine.ts`, `player.ts`, `exports.ts` |
| `agents/` | Orders, turns and the MCP door on 127.0.0.1:47822. | `lab/` |
| `app/` | The window, Greenhouse and the videos in [Silk](../docs/silk.md#in-english), system audio and MIDI. | `src/web/`, `lab/Air.tsx`, `src/Greenhouse.tsx` |
| `pack/` | The installers. | |

`core`, `engine` and `agents` are MIT. `app` is GPL-3.0.

## Install on Linux

Download [the package](https://lofisons.com/modular-garden/jams/#app). On Debian, Ubuntu or Mint use the `.deb`. On another distribution, the `.tar.xz` installs for your user only.

```sh
sudo apt install ./Modular-Garden-0.11.0-amd64.deb
# or
tar xf Modular-Garden-0.11.0-linux-x64.tar.xz && ./modular-garden/install.sh
```

## From the source

```sh
cd native
cargo run --release -p garden-app
```

`GARDEN_PORT` changes the door and `GARDEN_DATA` the folder of the gardens. By default they are in `%APPDATA%\Modular Garden` or `~/.local/share/modular-garden`. It needs Rust, in the version of `rust-toolchain.toml`, and on Linux `libasound2-dev`.

At the foot you choose the palette of the window, its accent, the paper grain and the language. They are remembered.

## Language

The window is written in Spanish, and Spanish is the key of each text, as on the web. The English is in `src/english.json`, shared with the web, and in `native/english.json`, for what only the window and the agents say. `app/src/tongue.rs` translates while drawing. A test walks through every page in English and fails if anything is left in Spanish.

## Decks and crate

**Decks** turns two records in time. The crate holds the house loops and your audio, in `caja/`, inside the folder of the gardens. Drop files on the window or copy them there. Agents see the same names. A record travels inside the `.garden`.

## Greenhouse

**Greenhouse** opens the Silk illustration with its controls. **On air** opens it clean, for a stream. **F11** toggles full screen and **Esc** goes back.

- **View and color** chooses the instrument (**MG–02**, **MG–01** or both taking turns, every sixteen bars), the camera, the paper, the accent and one of the forty palettes. It also mixes your own. The colors are kept with the window.
- The illustration is `silk-film`. It paints on its own, at 30 frames, so a busy window does not hold up the stream. Written notes are seen coming, and those played by hand arrive as they sound.
- **PNG** saves the frame. **Record video** captures what is played, with a camera of its own that does not depend on the window.
- **Video of the song** is computed apart, with another session and another engine. It does not touch what is playing.
- Videos are MP4 with H.264 and AAC at 30 frames, in 16:9, 1:1 and 9:16. A take with no destination stays in `videos/`, inside the folder of the gardens.

## Wheels and keys

Bloom has two wheels beside the keys. **Pitch** bends two semitones and returns on its own. **Mod** adds vibrato and stays. Z, X and the wheels of a MIDI controller move them too, with nothing to set up. They reach what the hand plays and the tracks that follow its chord. Patterns do not move. They are heard in Harvest and in the videos of a performance, but are not kept in the chord take, the `.garden` or the MIDI. The keys fill the width, from one to four octaves.

## Christmas

The two Christmas palettes dress the illustration: snow, lights that come on with the notes, baubles, and a poinsettia on the record. It looks the same on air, in PNG and in the videos, in the three formats. The drawing is in `app/src/feast.rs` and depends only on the bar.

- **Music box**, in the agents' strip, plays carols without stopping and without a model. It uses the orders of any DJ. If someone joins the queue, it finishes its carol and leaves them the decks.
- **Session → Carols** opens one as a song with scenes, to edit, film or export it.
- The songbook is `src/carols.json`: seventeen public-domain melodies, in phrases of four bars. Phrase 0 is the entrance. The web and `lab/commands.ts` read the same file.
- **Patch → Warm sounds** dresses what is already playing. It changes sounds, contour, filter, space and levels, and puts a sleigh bell on Shaker if that row has no sample. It does not touch notes, tempo or harmony. They are in `src/looks.json`, and an agent puts them on with `sound.dress`.

`MINUTES=60 cargo test -p garden-app the_music_box_lasts -- --ignored --nocapture` plays an hour in a couple of minutes.

Links are those of the web and open in both. The manual comes from `src/lessons.json` and `src/lessons.en.json`. What only happens in a browser is changed in `app/src/manual.rs` and `app/src/here.en.json`, and a test warns if the lesson changed.

## Silk

`app/silk/` and `app/silk-film/` are copies of Silk and are not edited here. Whoever maintains Silk copies them again:

```sh
node ../lofisounds/silk/rune/copy.mjs native/app/silk
node ../lofisounds/silk/film-rs/copy.mjs native/app/silk-film
node native/app/palettes.mjs
```

The last command writes `app/src/born.rs` with the four palettes that were born in the garden, from `src/palettes.ts`.

## Check

```sh
cd native
cargo test
node compare.mjs
node parity.mjs
```

`compare.mjs` measures each sound against Web Audio in Chromium. `parity.mjs` compares events with the TypeScript version. The tests in `app/src/qa.rs` play the window without a screen. With `GARDEN_PICTURES=folder` they save a picture of each page and the videos.

## Package

```sh
python3 pack/pack.py
```

On Linux, with `mingw-w64`, `nsis`, `libasound2-dev` and `dpkg-deb`. `windows` or `linux` builds just one. The files are left in `native/dist`. The executables are not signed.

## Still missing

The CLAP and VST3 plugin, with the same engine and the same window. Using it on real computers with Windows, a graphics card and a MIDI controller.
