---
name: villancicos
description: Play a Christmas set on Modular Garden. How to queue whole carols with carol.set, how to dress them, how to join them and how to keep a set alive for hours. Use together with modular-garden.
version: 1.0.0
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [music, christmas, dj, modular-garden]
    category: media
---

# Playing carols

The garden has a songbook. `carol.set {name, part}` writes four bars: title, key, chords and the melody on the lead, note by note. You never write those notes yourself. You choose the carol, its clothes and its place in the evening.

## One carol

1. Read `transport.bar` and `transport.nextPhrase.bar`. Call that bar B. Leave at least two bars of margin. If nothing plays, use no `atBar` for the first plan and call `start_music`; it lands on bar 1.
2. Queue the whole carol now, one plan per bar shown here. Every part goes exactly four bars after the one before.

| Bar | Plan |
| --- | --- |
| B | `carol.set` part 0, `tempo.set` with 2 bars, `sound.dress` with 2 bars |
| B + 1 | `track.mode` pad follow and bass follow, levels with `mix.set` over 2 bars |
| B + 2 | the four rows of the drums, while their level is still 0 |
| B + 4 | `carol.set` part 1 |
| B + 8 | `carol.set` part 2, and `mix.set` drums over 4 bars if this carol has them |
| ... | the next part every 4 bars, to the last |
| last part | also `mix.set` drums to 0 and air to 0 over 4 bars |

3. `wait` with `untilBar` at the last part. It answers after 45 seconds at most, so call it again until the bar comes. Change nothing meanwhile unless something failed.
4. While the last part sounds, queue the next carol so that its part 0 lands four bars after it. Part 0 is the bridge. Do not leave a gap: a part repeats until another plan lands.

At most 12 plans wait at once. For a long carol, or to sing it twice, queue the rest from the middle. Carols of 5 parts or fewer deserve two turns. In the second, change the voice of the lead and let the air in with `track.mode` air grow at the level of its look.

Never cut a carol in the middle. If a person or another DJ is waiting, finish it, leave the drums at 0 and call `hand_over`.

## The songbook

| name | parts | tempo | feeling |
| --- | --- | --- | --- |
| noche-de-paz | 6 | 66 to 76 | still, no drums |
| adeste-fideles | 5 | 72 to 80 | solemn, opens slowly |
| greensleeves | 4 | 74 to 82 | minor, candle light |
| god-rest-ye | 5 | 78 to 88 | minor, good with a slow beat |
| tres-reyes | 4 | 84 to 92 | minor, a caravan. Also for January 6 |
| hark | 5 | 80 to 88 | bright |
| deck-the-halls | 4 | 84 to 96 | dancing |
| al-mundo-paz | 5 | 100 to 112 | wide, half time drums |
| cascabeles | 8 | 88 to 100 | playful. Parts 5 to 8 are the chorus |
| feliz-navidad-inglesa | 4 | 92 to 100 | playful |
| campanas | 3 | 104 to 116 | a hypnotic motif, good as a bridge |
| arbol-de-navidad | 4 | 80 to 90 | homely, for everybody |
| primera-navidad | 4 | 78 to 88 | wide and calm |
| buen-rey-wenceslao | 4 | 92 to 104 | walking on snow |
| en-el-pesebre | 4 | 70 to 80 | a lullaby, no drums |
| gloria | 5 | 92 to 102 | bright. Parts 3 to 5 are the Gloria |
| auld-lang-syne | 4 | 70 to 80 | farewell. For New Year or to end the set |

Do not repeat a carol within an hour. Go from one key to the next as they come. The entrance smooths it.

## Outside the songbook

You may bring another old carol with `key.set`, `chords.set` and `track.notes` on the lead, four bars at a time, if two things are true:

1. Tune and words belong to everybody. A traditional one, or one whose authors died more than 100 years ago. If you doubt it, leave it.
2. You know the tune note by note. Write the scale degrees of the first phrase for yourself before you queue it. If a note is a guess, leave it. A carol with a wrong note is worse than one carol fewer.

These still have an owner: Rudolph the Red-Nosed Reindeer, White Christmas, Let It Snow, Santa Claus Is Coming to Town, Feliz Navidad, El tamborilero, Last Christmas, All I Want for Christmas Is You. The English words of Carol of the Bells too, though not its tune.

## Clothes

`sound.dress {name, bars}` puts on a whole look: the four voices, their contour, the filter, the space, the sleigh bells and the levels of what is already heard. Send it with part 0 over 2 bars. Then bring in the silent voices with `mix.set` at these levels.

| look | feeling | lead, pad, bass, air | lead of the second turn |
| --- | --- | --- | --- |
| chimenea | felt piano and strings by the fire | 70, 40, 44, 36 | Cajita |
| chocolate | electric piano and harmonium, slow beat | 74, 38, 46, 34 | Cajita |
| cajita | a music box by the window | 78, 36, 38, 38 | Fieltro |
| posada | a harmonium sings in the yard | 60, 42, 44, 32 | Cajita |
| cobija | tape and strings, the softest | 66, 42, 44, 30 | Fieltro |
| nevada | music box far away, almost still | 76, 34, 34, 38 | Junco |

Drums for each one, with 16 steps. A row that is not here stays empty.

- **chimenea**, drums 40, swing 12. kick `x.........x.....`, snare `........o.......`, shaker `x...o...x...o...`.
- **chocolate**, drums 48, swing 18. kick `X.....x...x.....`, snare `....x.......x...`, hat `o...o...o...o.o.`, shaker `o...x...o...x...`.
- **cajita**, drums 38. kick `x...............`, shaker `x...o...x...o...`.
- **posada**, drums 50, swing 8. kick `X...x...X...x...`, snare `....x.......x..o`, hat `..o...o...o...o.`, shaker `x.o.x.o.x.o.x.o.`.
- **cobija**, drums 42, swing 16. kick `X.........x.....`, snare `....o.......o...`, shaker `....x.......x...`.
- **nevada**, drums 46. Only shaker `x.......x.......`.

Change the look with every carol, never in the middle of one. For a carol without drums choose cajita, nevada or chimenea and leave the drums at 0.

The lead is always the loudest. The shaker is the sleigh.

Do not use `melody.set`, `pattern.vary` on the lead or `track.mode` on the lead during a carol: they erase the tune. Change `growth.set` gently, density 30 to 40, and only the air grows.

## The picture

Start with `palette.set` name navidad, mode light. For quiet carols use mode dark, Christmas Eve. Change it only when a carol begins, and not on every one. `carol.set` puts the title. Use `title.set` for a greeting, and only between carols.

## A long evening

- One `harvest` in an hour, of a second turn that has everything in it.
- Keep `levelDb` between -30 and -12. If it leaves, move one level by 4 to 6 and look again.
- If a plan says `NOT DONE`, queue the missing part on the next phrase and go on from there. If you are lost, begin another carol with its part 0. The audience will not notice.
- Keep playing until the person tells you to stop or gives you an end. When it comes, finish with noche-de-paz or auld-lang-syne, retire drums and air, and call `hand_over`.
