---
name: lofisounds-illustrations
description: Draw and animate original lofisons hardware illustrations in the Lowkey ultramar print style. Use for risograph instrument art, audio visualizers, turntables, tape decks, samplers, album covers, thumbnails, empty states and music app scenes inspired by Patch Bay, Tape Room or Chop Shop. Includes three visual references and a portable layout and motion example.
---

# Instrument illustrations

Build the image around one recognizable machine doing a specific job. The same drawing should work as a still, a paused player and a long-running background. For playable controls also follow the lofisounds skill, including its access and gesture rules.

## Choose a reference before drawing

Open the closest local WebP at full size. Compare again at 360 px wide.

| Reference | Study | Adaptation |
| --- | --- | --- |
| [Patch Bay](assets/patchbay.webp) | Wide keyboard, two wheels, six measured knobs, four faders and a small LCD | A performance instrument. Put changing detail on the LCD so the chassis holds still. |
| [Tape Room](assets/reeltape.webp) | Tape path, flanges, counter, twin VU meters | A recorder or archive. Use visible mechanical motion to tell elapsed time. |
| [Chop Shop](assets/sampler.webp) | Waveform slices and 4 × 4 bank | A sampler or loop tool. Link the large readout and the active pad with the same time index. |

Name the source, the measured signal and the main instrument. In Lowkey the source is a record, the meter shows the master and the instrument is connected by cable. In another app choose the device that explains that app. For a small empty state draw just that device. A tuner might need a needle, a pitch readout and one reference dial. Omit the keyboard and deck there.

## Compose in local coordinates

1. Use the host's palette and type. Paper, ink, accent and track colours come from the theme. Use Dela Gothic One for the title or model, Geist Mono for labels, Geist Pixel for numeric screens. Set Japanese text with a face that contains the glyphs. Use meaningful names, for example サンプラー for sampler.
2. Make an outline study first. On the 1920 × 1080 board reserve 70 units on each side and 220 above the devices. Deck 536 × 480 at (70,220), player 536 × 250 at (70,750), instrument 1100 × 780 at (750,220). Keep a clear cable channel. Place jacks on the edge of each case, then connect their tips with smooth cubic curves.
3. Give each device a single transform. In square and portrait stack the instrument below the source and meter. Use the same scale on both axes. In a narrow host remove a whole secondary unit before shrinking keys, pads or labels. See [portable geometry](scripts/board.mjs).
4. Draw square chassis, fine seams, mounting screws, sockets, then controls and legends. At reference size use 3 units for chassis, 2 for boundaries, 1 for ticks. Reserve saturated ink for active states. Keep the master trace in its own display.
5. Reuse lofisounds geometry from the host copy or the lofisounds repo. Use core/geometry.ts for knob, keyboard and envelopePoints, core/disc.ts for disc proportions and core/scope.ts for triggering and the ink trace. Keep eleven ticks, the single hard cap shadow, narrow fader thread, outlined ADSR handles and full-width keys. A 25-note C-to-C keyboard has 15 white and 10 black keys.
6. Clip the cover inside the disc annulus, expose the hub and curve the inscription inside the rim. Rotate cover and type together. For an ASCII print, sample luminance in glyph cells and map density to ink coverage. Keep output in the active palette. Leave the record legible with no image.
7. Finish with a stationary, seeded paper texture. Use two grain masks in ink and paper with different offsets. Start at 0.16 and 0.22 opacity for sparse masks. Inspect at delivery resolution. Never regenerate grain per video frame. Keep contrast high enough to read the smallest unit. Render thumbnails from the same geometry, reserving the header for editable type.

## Give motion a cause

- Derive state from absolute audio time. Use session time for the duration rail, track time for the arm, bars and controls. Draw track markers only for later tracks. At a track boundary lift, park, exchange the record, then cue the outside groove.
- Separate measured motion from choreography. Compute VU from channel RMS over roughly 230 ms. Use real audio samples for the master scope. For the sampler divide eight beats into 16 equal slices, reuse each slice's peaks on its pad, and update the bank at the next boundary.
- For hands, schedule one edit at a time, with rests. Move the selector just before changing pages. Drag an ADSR handle and recompute its connected segments from the same state as its knob. Stagger chord attacks slightly. Leave whole bars silent. Recorded gestures take priority from their first point. Never imply that illustrative movement processes sound.
- For reels conserve wound area and match tangential speed. Draw the strand behind the **opaque** circular flange, then the tape windows and hub. Check the outer rim throughout a turn. This prevents a dangling line over a spoke.
- Respect reduced motion in app surfaces. Use a representative still when paused. For a functional control use the host's accessible component with pointer, keyboard and value semantics. Keep decorative drawing out of the tab order.

## Verify the result

Run `node scripts/board.mjs` from this skill folder for the geometry checks. Render light and dark, a long title, no image, photo and ASCII. Inspect landscape, square and portrait. Compare a seek with uninterrupted playback at the same timestamp, especially during a gesture and near a track change. Watch a full cycle with audio, then mute it. The signal should remain understandable and the machine should still feel calm. Report which actions are measured and which are scripted.
