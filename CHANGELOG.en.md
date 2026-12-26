# Releases of Modular Garden

[Español](CHANGELOG.md)

## 0.11.0 · Records and DJ Jams

A garden for playing live without end, with your hands or with your agents. Earlier `.garden` files open as before. A file with records or the new sounds needs this release.

Decks

- Two records turn in time with the garden. They are mixed with a crossfader, and each has its level, filter, echo and speed. Play them by hand to scratch or brake.
- The **audio crate** brings house loops and keeps your own, WAV, MP3, FLAC, OGG or M4A of up to ninety seconds. The tempo is recognized on its own and you can correct it.
- The **editor** marks the part that turns, trims it, normalizes it, reverses it, softens its edges and slices it into the eight pads.

Sounds

- New recorded sounds for Lead, Pad, Bass and Air, and six drum kits: Carbon, Concrete, Dust, Circuit, Mahogany and Asphalt.

DJ Jams

- The Linux app is published for the first time, in Rust. It opens a local MCP door so that agents of any client can play: records, kits, rhythm, harmony, sound and turns, with thirty-two orders. The guide is in `docs/agentes.md`.
- The laboratory, `pnpm agents`, offers the same door in a browser.

In two languages

- The desktop app, the laboratory, the agents' log and the picture on air speak English and Spanish, like the web. **EN** or **ES** at the foot of the window changes it.
- The text guide, the PDF and the documentation come in both languages.

Everything in Silk

The web, the desktop app, the laboratory and the videos are drawn with Silk. The old desktop face is retired.

- It starts in **Silver**, a neutral black with an orange accent. The drop at the top opens the **Colors**, with thirty-six palettes, seven accents, your own mix and an optional paper grain.
- BPM, root, scale and the other short lists are reels that slide. You can also type them.
- On the phone each page is split into parts with their tabs. The keys and the transport are always in sight.
- **Focus** leaves only the chords and the keys, also with the phone on its side.
- In **Rhythm**, a hit is accented by dragging it up. In **Session**, scenes are ordered by dragging them and repeated by pulling their edge.
- Piano roll notes can be written without a mouse, with Enter or Insert.
- Greenhouse has a new Silk illustration in its three formats, with paper texture and every palette.
- The desktop window chooses among the same palettes. Its videos use the same illustration, with a choice of instrument, camera, paper, accent and palette.
- The icon is “Mg” in white on a neutral circle, with its mint shadow and モジュラーガーデン around the edge. It is the same on the web and on the desktop.
- The manual and its PDF describe the new controls.

## 0.10.0 · Two faces, one garden

The web keeps its lofisounds print. The same instrument now has another face for the desktop app and the plugin. The `.garden` format does not change. There are four new sounds, and a file that uses them needs this release.

The sound

- **Fieltro** is a muted piano, **Cajita** a music box, **Lana** soft strings and **Fuelle** a harmonium. The six from before sound the same.

Christmas

- **Session → Christmas mode** plays seventeen public-domain carols, one after another, and opens Greenhouse with snow, lights and a poinsettia on the record. The link `#seed=navidad` also opens it.
- Each carol can be opened as a song, with a scene for each phrase, to change or export it.
- **Patch → Warm sounds** changes the sound of what you play and leaves your notes alone. They carry a sleigh bell on Shaker that is too heavy to copy the garden as a link.
- The two Christmas palettes work with any garden or picture.

On the web

- The instrument speaks **Spanish and English**, with its fourteen exercises. It starts in the browser's language, and **EN** or **ES** changes it without stopping the music. Links accept `?lang=en` and `?lang=es`. The `.garden` file is the same in both.
- The web no longer records video. Greenhouse is still seen in three formats and saves pictures. For a song, export the audio from Session.
- Greenhouse and the pictures offer every lofisounds palette, light and dark, and your own mix of paper, ink and accent.
- On the phone, the sockets no longer move while you carry a cable with your finger, and they accept a touch a little below the ring.

The desktop face

- It still runs inside a browser. It is the reference for the native app and is not in the public download.
- The mixer is a console with five channels, faders, pan knobs and meters. Cables are objects with plugs, and the piano roll gains an overview, multiple selection and a velocity lane.

## 0.9.0 · The garden in the browser

This release brings together the instrument, its manual and three projects to play. It can be served from a static folder or opened from a single HTML. The interface and the manual are in Spanish.

### Play

- Bloom can latch voices, play chords with the fingers and record a take of up to 32 bars. Overdubbing keeps the stretches you did not play.
- Garden adds a piano roll, five channels with meters and individual patterns of up to 64 steps. You can change the length, direction, resolution, start and swing of each.
- Rhythm combines eight pads, samples you can trim, Euclidean patterns and controls for each hit. A roll can appear just once every four bars.
- The sound panel offers six sounds, envelope, filter, echo, room and audio connections. MIDI Learn accepts notes and controls and picks values up softly.

### Tend

- Variations start from a seed. Lock the tracks you want to keep, connect a modulation or draw a movement of filter and echo.
- Fixing a loop takes the result to the piano roll. Harvest keeps up to 160 seconds of local audio and can recover recent notes. The cut by bars respects the timing of each scene and leaves out the last loop if you stopped halfway.
- The library holds copies and a backup of the previous session. The `.garden` project includes the music and the samples, and is checked before it opens. Small links open after a confirmation.

### Share

- Order up to twelve scenes, change in time while it plays and export a song or a stretch to WAV, MIDI or aligned tracks.
- The lofisons palette is inherited on opening. The garden can keep its own mix of paper, ink and accent and use it in the recording.
- Greenhouse listens to the master and draws the notes during the performance. It can save pictures and record with the internal audio in landscape, square or portrait.
- The manual includes 14 exercises. Follow them on the instrument's screen, read the text guide or print the PDF in A5.

### Compatibility

Earlier saves from the same browser and origin are read, if available, and are kept. A moved HTML, a new local path or a different site can have storage of its own. Make a copy of the project before you change environments.

## 0.2.2 · Shared harmony

Pad, Bass, Lead and Air can take Bloom's chord. The arpeggiator and the modes of each track let you switch between performance and accompaniment.

## 0.2.1 · Live Bloom

The keyboard can hold chord types and extensions, change the inversion and receive MIDI notes.

## 0.2 · Roots and Bloom

First five-track mixer, capture by bar, recording over the pattern and choice of the voice the keyboard plays.
