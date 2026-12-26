# Modular Garden · Roadmap

[Español](ROADMAP.md)

## Our compass

1. Does it make playing more of a pleasure?
2. Does it make listening more interesting?
3. Does it make watching more beautiful?

Before adding a feature, let's try it by playing. If it improves none of the three, it probably isn't needed.

> Like someone who has a garden. You touch it, you tend it, you let it grow and you come back to find out what changed.

**Compose** lets you play an idea before setting up the instrument. **Grow** lets the music evolve without losing what you decided to keep. **Watch** turns the performance into a scene you can live or record.

## Where 0.11.0 stands

[The instrument](README.en.md) and the [manual](MANUAL.en.md) bring together Roots, Live Bloom, shared harmony, Rhythm, Decks, Growth, scenes, Harvest, MIDI Learn and Greenhouse. What was delivered, and its compatibility, is in the [changelog](CHANGELOG.en.md). The milestones that follow keep the original vision and its musical tests. The native app is downloaded apart.

The entrance test is still to play before setting up. Open Café al sol, hear Mesas come in, change the bass and recover the last loop. Try also [a chord with one hand](MANUAL.en.md#bloom).

## First Harvest · Towards 1.0

0.11.0 is the starting point. What follows is a proposal, with no promised dates. We want one chord to be enough, even on a heavy day, to make you feel like staying two hours making music.

### The trial by fire · An EP with five seeds

Before widening the instrument, finish five songs in Modular Garden. Publish each piece with its editable seed so that anyone can open it, study the arrangement and transform it. The EP would also introduce 1.0.

1. **Café al sol** · Lo-fi hip hop. Start from the existing example and work on the beat coming in after two bars of chords.
2. **Invernadero** · Generative ambient. Let a texture grow while keeping one voice recognizable.
3. **Último tren** · Post-punk. Find out how much of the song an insistent bass can hold up under changing chords.
4. **Fotosíntesis** · Organic house. Bring layers in and out without breaking the pulse.
5. **Después de la lluvia** · Neo soul. Explore inversions, articulation and dynamics in one progression.

### What to polish by playing

For several days, write down each interruption of the creative process. Save the seed, the gesture we wanted to make, what happened and what would have let us keep playing. Go back to the same take after each adjustment.

- Give each synthesizer a character of its own and tune its response to velocity and articulation.
- Review Follow and Grow in whole songs. Listen for whether the accompaniment follows the harmony and whether variations keep the motif's identity.
- Try seeds of different genres and play with MIDI controllers. Prepare the launch of 1.0 on GitHub and lofisons.com after these trials.

### Desktop and stage

First explore a standalone app and the VST3 and CLAP formats. In the DAW, try MIDI input, tempo and transport sync, separate audio outputs and MIDI export. With MIDI Out, use the garden's harmony to play an outside synthesizer or bass.

The standalone app already exists in [`native/`](native/README.en.md), with the musical plan and engine in Rust and a window in [Rune](https://github.com/anomalyco/rune) with Silk. This is what is missing, in order.

1. **Using it on real computers.** Windows with WASAPI, Linux with PipeWire, a MIDI controller, an hour-long stream with OBS.
2. **Hearing the differences.** `native/compare.mjs` measures each sound against Web Audio. Ears are still needed.
3. **CLAP and VST3 plugin.** The same engine and the same window. Tempo and transport from the host, state saved in the project, MIDI in and out and a bus for each track.
4. **Delivery.** Installers, signing on Mac and Windows and trials in several DAWs.

Rune can draw in someone else's window with `LayerHost`, and its documentation mentions the editor of a CLAP or VST3 plugin. Nobody has tried it with Garden yet. Before the plugin, open one knob inside a real DAW, close it and open it again. If it fails, keep the engine and change only the window.

The agents' orders work on the musical plan, not on the window.

Then design a performance mode for the M-VAVE FM1. Choose chords and inversions, tend patterns, open filters, play melodies and change scenes without looking at the computer. Try a printable physical template with lofisons' identity.

## Where it started

Version 0.1 made audio in the browser. The circular pattern had eight steps. VCO A played the melody, VCO B built chords, SUB followed the harmony and BEAT played three rhythmic masks. The keyboard triggered A and B together. The cables shared four sources among filter, echo, room and direct output. Playback went on indefinitely. The WAV rebuilt eight bars from the start and added the tail of the effects. The Evolution option combined a fixed harmonic sequence with variations of the melody.

Everything that follows is a product proposal. Versions show order and dependencies, with no promised dates. Keep the instrument local and usable without an account, a network, models or an outside controller. Silk's print, with its grain, its ink and all its palettes, is the face of everything: the web, the desktop, the plugin, the videos and the streams.

## Milestones and musical tests

| Version | Work | Demonstration that closes it |
| --- | --- | --- |
| 0.2 Roots | Independent tracks, assignable keyboard, recording and overdub, mixer, patterns with their own resolution and length. Bloom prototype. | Play four chords, record them, move to the bass and play over them without interrupting the pad. |
| 0.3 Rhythm | Drum machine, sampler, trimming, pads and editing by hit. | Make a fill that sounds only every four bars and recover the previous take. |
| 0.4 Seeds | Versioned seeds, Growth, locks, history and Harvest. | Recover the last 16 bars after improvising and repeat the musical decisions from the seed. |
| 0.5 Patch | Routing of audio, CV, Gate, Clock and Pitch. | Modulate the pad's filter with the drums and the probability of notes with an LFO. |
| 0.6 Seasons | Scenes, arrangements, endless sessions and export. Control API and experimental CLI. | Build an intro, a verse and an ending, play changes live and take aligned stems and MIDI to a DAW. |
| 0.7 Hands | MIDI Learn, mappings and a study of the M-VAVE FM1. | Change tracks with a controller and pick up a knob without its value jumping. |
| 0.8 Greenhouse | Events shared with the films, a live screen and video. | Play on screen a take faithful to the notes, automation and scene changes that were heard. |
| 1.0 Garden | Desktop, optimization, recovery, distribution and project compatibility. | Open earlier gardens, rehearse long sessions without piling up memory and recover an interrupted session. |

## Roots · The first afternoon with the instrument

The priority is **Bloom**, a chord instrument that also feeds the other tracks. You can play as soon as you open it. Theory shows up when you want to understand what you just did.

- From [Orchid ORC–1](https://telepathicinstruments.com/products/orchid-orc-1) we like the gesture of choosing a root, combining type and modifiers, hearing different voicings and recording while exploring.
- From [NOPIA MK1](https://www.kickstarter.com/projects/nopia-mk1/nopia-a-semi-modular-harmony-generator) we like thinking of harmony as a semi-modular generator. Our proposal is to share one harmonic event among modules that interpret it their own way.
- Design original controls. In guided mode, seven degrees of the key and an octave. In free mode, twelve roots. Keep the chromatic keyboard for solos. Offer major, minor, diminished, suspended, sevenths, ninths and compatible alternate basses.
- Hold a chord and explore **Color** (extensions), **Spread** (distance between voices), **Movement** (leading to the next chord) and **Gesture** (block, strum or arpeggio). Show the real notes and allow the top voice or the bass to be fixed. Listen before recording.
- First exercise in C major. Play VI–IV–I–V. With seventh color you get Am7, Fmaj7, Cmaj7 and G7. Hold the common notes, lower the bass an octave and share the notes between pad and arpeggio. Harvest the loop, mute the arpeggio and play a melody on top.

Each track (Lead, Pad, Bass, Drums, Air) has an instrument, a sequence, gain, pan, mute, solo, sends and a recording switch. Choosing a track only changes the focus of the keyboard and the controls.

| Mode | What sounds |
| --- | --- |
| Manual | What you play. |
| Loop | The recorded or edited pattern, with its explicit conditions. |
| Grow | Variations within the limits you chose. |
| Follow | An interpretation of another track or of the harmony bus, such as bass on roots and pad in close inversions. |

A harmonic event keeps its moment, length, root, degree if it applies, type, extensions, bass and the notes played. It can be followed live or printed as notes in an editable pattern. Once printed, the take stays even if the harmony changes later. Avoid loops of tracks following each other.

## Rhythm and Seasons · Musical time

- A **pattern** for each track with length, resolution, swing, offset and direction. Try a bass of 16 steps, a melody of 15 at the same resolution and a pad of eight half notes. The first two meet again after 240 steps.
- **Drums** with kick, snare, hats, rim, percussion and samples of your own. For each step, edit velocity, probability, microtiming, repeats, tuning, condition, decay and momentary automation. Add Euclidean rhythms and variations that can be recovered.
- A **scene** keeps patterns, sounds, mix, connections and rules of growth. Change on the next beat, bar or phrase, with the option of keeping the tails of the effects.
- An **arrangement** orders scenes, repeats and transitions. Allow a finite song, a target length, a recorded improvisation or endless playback. Be able to return from an improvisation to the arrangement.
- Export a pattern, scene, selection, song, performance or stretch of time as stereo WAV, stems with a common start, MIDI and project. Tell the rebuilding of a seed apart from the exact playback of captured audio.

## Seeds · How an idea is tended

A `.garden` file should keep the version of the format and engine, the numeric seed, the pseudorandom generator, key, scale, tempo, meter, motifs, patches, scenes, instruments, routing, limits, locks and references to samples with a hash. Include resources when their licenses allow it. Warn about missing dependencies.

Create from manual controls, reproducible chance, a played motif, the analysis of a sample or a description in plain language. First example, *Rain on Saturday*: seed 421, D minor, 78 BPM, ninths, density 32%, movement 16%, tension 24%, humanization 19% and memory 82%.

| Growth control | Musical decision |
| --- | --- |
| Density | How many events take up the space available. |
| Mutation | How often a motif changes. |
| Memory | How much is kept and when the first motif returns. |
| Drift | Gradual, bounded movement of the timbre. |
| Tension | Dissonance, extensions and resolution. |
| Growth | Speed of the overall evolution. |

By note, vary intensity and time. By bar, rhythm. Every 4 bars, motifs. Every 8, inversions. Every 16, entrances and exits. Every 32, texture. Further out, sections. They are chances to change something, and can be set. Silence and repetition are decisions too. A locked parameter, pattern, track or harmony stands above any rule or agent.

**Local musical intelligence** from Roots on. Voice leading, common notes and a register for each instrument. Then motifs with variations, Markov chains, conditional probabilities, bounded walks, Euclidean rhythms, cellular automata and continuous noise. Use independent streams of chance for each track and purpose. Check that muting the drums does not rewrite the melody.

**Harvest** keeps a limited circular buffer of audio, events, tempo, human controls, outside decisions and periodic states. Recover 4, 8, 16 or 32 bars, even without pressing record. Offer the exact audio and an editable copy. To play outside decisions again, keep the result that was applied instead of asking the model again.

## Patch · Catalog of candidate modules

| Family | Pieces |
| --- | --- |
| Harmony | Bloom (chords and pads), Roots (bass), Petals (arpeggios), Compass (quantizing) |
| Rhythm and form | Sunlight (clock), Rain (probabilistic rhythms), Seasons (sections), Prune (removing events), Graft (crossing motifs) |
| Timbre | Pollen (granular), Soil (ambience and noise), Hive (oscillators), Crystals (resonators), Terrain (wavetable), Memory (sampler) |
| Effects | Tape (saturation and flutter), Moss (reverb), Echo (delay) |
| Control | Orbit (LFO), Wind (smooth chance), Tides (envelopes) |
| Observation | Flora (harmonograph and scope), Harvest (looking back) |

Tell audio, continuous control, triggers, clock and pitch apart by shape and label as well as color. Check connections, ranges, loops and feedback. Ramp when cables change, protect the output and offer undo and an emergency stop.

## Hands and Greenhouse · From the desk to the café

First standard MIDI and MIDI Learn. Find out whether the FM1 exposes notes, CC, transport, lights and state feedback. Pages Synth, Mix, Drums, FX, Grow and Live. Consider controller firmware only after checking revision, protocol, recovery and backup.

**Greenhouse** starts with a seed, a length, a speed of growth, a visual composition and a palette. Example *Sunday Afternoon*: endless, slow growth, MG–02 and ultramarine. Optional changes of light, palette and density by the local hour. Full-screen output to HDMI or OBS, as well as files. The person can step in and step away.

Share with the films a musical clock and sample positions, a tempo map, notes, velocities, hits, real ADSR values, controls, levels, cable changes, scenes, generative decisions and the master signal. Show events that were really played. Record enough data to render again without calling the agent.

## DJ Jams · Live agents

The instrument needs no models or agents, and never will. Whoever wants to can invite their own. The [MCP door](docs/agentes.md#in-english) and its thirty-two orders already work in the desktop app and in [`lab/`](lab/README.en.md). The engine keeps the clock and the agent works in phrases. What comes next:

1. **Hour-long sessions in public.** Measure repetition, refused changes and recovery, and adjust the skill with what is learned.
2. **More residents.** Ready profiles with a style, an energy curve and a sense of when to harvest, like Rodolfo's.
3. **Assistant mode.** The agent proposes, the person listens and decides whether it goes in.
4. **Cueing.** Compare an idea with what is playing before launching it.
5. **Events for the films.** Take a session to video with its notes, not only its audio.

One button always gives control back. Agents have no access to stream keys, to the computer's console or to publishing.

## Engineering and references

Keep React and TypeScript for the panel. Separate musical state, event planning, synthesis, presentation and persistence. Web Audio first. Measure latency and load before moving DSP to AudioWorklet, Rust or WebAssembly. Share tests between live and export. Measure memory, stuck notes and audiovisual drift in long sessions.

- [Hermes Agent and MCP](https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp/)
- [lofisons](https://lofisons.com)
- References to study on their own. Digitakt for sequencing, OP-Z for audiovisual performance, Marbles and Labyrinth for musical chance, Bloom by Brian Eno and Peter Chilvers for ambient evolution and VCV Rack for connections.
