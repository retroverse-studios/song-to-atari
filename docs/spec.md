# Song to Atari: spec

*Your song, as the Atari would sing it.*

## What it is

A web page that takes a tune, gives it a bass, and plays both on the Atari 2600's two sound channels. Wobbly is fine. The aim is a song you can still recognise.

Everything happens in the browser. The page is one file, and its security policy stops it sending anything. Uploads are often other people's songs, so they stay on the visitor's computer.

It makes songs for the [Two Voices](https://two-voices.retroverse.studio/) engine. Two Voices itself stays a curated series, with a source for every song. This is where people bring their own.

## Stages

| Stage | What | State |
| --- | --- | --- |
| 1 | MIDI and humming in; fix the notes; listen; save a WAV and the song file | Built |
| 1b | Recording: the sound itself, not notes | Built, versions waiting to be chosen by ear |
| 1c | A recorded voice with the Atari playing the bass | An experiment, not started |
| 1d | Talk, Sing or Hum: the microphone, for each way of playing | Built |
| 2 | Words typed in; a cartridge of one or a few songs | Built, in Two Voices' Build your own |
| 3 | Full songs, with a band and vocals | Proposed |
| 4 | Words heard from the vocals | Proposed |

## Stage 1: from a tune to a song

| Comes in | How the notes are found |
| --- | --- |
| MIDI file | They are written in it. The page picks the tune and the bass from the parts, and the visitor can choose others. Drums are left out |
| Recording, or the microphone | One voice, a whistle or one instrument. Pitch tracking in the page |

### MIDI

- Parts are scored to guess the tune: its name, how high it sits, whether it plays one note at a time, and how much of the song it covers. The bass is the lowest other part, helped by its name and instrument.
- Where a part plays chords, the tune is its top line.
- The time signature and speed are the ones in force for the most beats. Changes part-way through are ignored.

### Humming

1. The sound is brought down to 16 kHz, and turned up if it is quiet.
2. YIN (de Cheveigné and Kawahara, 2002) finds the pitch every 10 ms, from 70 Hz up.
3. The singer's own tuning is measured first, so someone who sings a little flat throughout still gets the right notes.
4. A best path through the pitches picks the notes. Changing note has a cost, so vibrato and slides do not turn into runs of tiny notes.
5. A dip in loudness, or a sudden rise, splits a note sung or struck twice.
6. The beat is found from the gaps between notes, then followed from note to note, because singers drift.
7. Three or four beats to a bar is a guess from where the long notes fall. The visitor can change it.

A recording can be up to two minutes.

### The bass

Two Voices' song format takes one chord root for each stretch of a bar and builds the bass from it.

- With a bass part, the root is the note the part leans on in each half bar (each bar, in 3/4 and 2/4).
- Without one, the page finds the key and picks from its plain chords the ones that suit the tune and follow each other as they do in folk songs.

### Flat, sharp and the key

Most pitches fall between two notes the console can play, one a little flat and one a little sharp. By default the page tries every key and small shifts of the whole song, keeps the version most in tune, and gives each note the nearer of its two.

Two choices are the visitor's:

- **Key.** "Choose for me", or any of the twelve, named from the key the page hears in the tune. A chosen key moves the tune as little as the console's range allows. The song can still shift by up to half a semitone, to be better in tune.
- **The other one.** For a note that sounds sour, the console's note on the other side of the pitch. It changes every note of that pitch in the tune. The search ignores these choices, so they never change the key. They hold only for the tuning they were made in: if the tuning changes, the two notes on offer are different ones and the page goes back to the nearest. If the old tuning returns, so do they.

There is no "always flat", "always sharp", "random" or "sharp when rising, flat when falling". They were measured and turned down; the figures are in the [journal](../JOURNAL.md).

The song file carries both, as `transpose: +2` and a `+` or `-` at the end of a note, so the cartridge plays what the page plays.

### One song, two outputs

The page makes a Two Voices song, and both the sound and the file come from it, so the two cannot differ. `src/core/tuning.js` and the bass in `src/core/song.js` are ports of parts of Two Voices' compiler, `songc.py`. The sound follows the cartridge's own rules: a note starts loud, loses a step of volume every four TV frames, and goes silent for its last two.

The song format sets some limits:

- 255 notes in a tune. A longer one stops at the end of a bar, and the visitor can choose which bars to use.
- Speed is a whole number of TV frames, so it can be a few per cent off what was asked. Tunes with sixteenth notes have the fewest speeds to choose from.
- A note lasts at most 255 frames, a little over four seconds. Songs slower than 60 beats a minute are written in notes twice as long.
- The tune has about three octaves. It is moved by octaves to fit, and stray notes are folded in.
- Triplets are rounded to sixteenths.

### Fixing notes

Kept small: choose a note, move it up or down, delete it, undo. Choosing the other note (above) sits beside them. No full editor. The buttons appear when a note is chosen. The page says in words how well in tune the song is, with the figures in cents folded away. Notes the Atari can only play more than 35 cents out are striped.

## Stage 1b: Recording

A second way to make the sound, beside Atari notes. The recording itself is played, as [Film to Atari](https://film-to-atari.retroverse.studio/) does for its films: a level from 0 to 15 written to the volume register every two TV lines. That is 131 a TV frame, about 7,850 a second, on a plain console.

- Atari notes is the default, and is unchanged.
- It needs sound to play, so it is offered for a recording or the microphone. A MIDI file is only notes, and the page says so. The choice between Atari notes and Recording is shown only when both are possible.
- Two examples, one press each: Ode to Joy in Atari notes, and the chorus of *Pole Ten* from Third Voice as a recording. The clip is kept inside the page, so nothing is fetched.
- If the page hears no clear tune in a recording, Atari notes is switched off and Recording is chosen.
- It saves as a WAV. There is no song file, since there are no notes.

The sound is brought to one loudness, then goes through these steps in the page. Four versions are there to be compared by ear:

| | Speech | Singing | Band | Plain |
| --- | --- | --- | --- | --- |
| Bass cut below | 180 Hz | 90 Hz | 55 Hz | none |
| Steady noise taken down | 12 dB | no | no | no |
| Treble lift | 7 dB at 2.2 kHz | 3 dB at 2.2 kHz | 4 dB at 1.8 kHz | none |
| Loud parts held down | 4 to 1, let go in 0.08 s | 2.5 to 1, 0.25 s | 3 to 1, 0.4 s | no |
| Quiet moments brought up | a lot (0.45) | some (0.3) | a little (0.15) | no |
| Allows for the chip's uneven steps | no | yes | yes | yes |

Speech uses Film to Atari's settings and rounds to the same levels. The others differ from it in two ways. In the sound chip as 6502.ts models it, the 16 volumes are not evenly spaced: the louder ones are closer together. They pick the level that comes out nearest. They also rest on level 6, the middle of what comes out, so silence is silent. Film to Atari's rounding flickers between 7 and 8 in silence, which makes a faint whine near 3,900 Hz.

## Stage 1c: a recorded voice and an Atari bass (experiment)

The recording on one channel, and the console playing the bass on the other. As a WAV first.

- The bass must keep the recording's own time. A singer drifts, so each bass note should start where the beat falls in the recording, not on a steady count.
- It must be in the recording's own key. The recording cannot move to suit the console, as the tune in Atari notes does, so the bass has only its octave to choose, and some notes will be sour.
- Both channels go through the same uneven mixing, so a loud bass will squash the recording. How loud it can be is the first thing to find out.

Nobody has tested this mix, on the page or in a cartridge.

## Stage 1d: Talk, Sing or Hum

The visitor chooses before recording, so the page need not guess what it was given.

| Button | How it is played at first | Version |
| --- | --- | --- |
| Talk | Recording | Speech |
| Sing | Recording | Singing |
| Hum a tune | Atari notes | |

If the page also hears a tune in talking or singing, Atari notes can be chosen afterwards. The television at the top shows how loud the microphone is. The voice can be saved as it was recorded, for Picture Cart, which does its own conversion: giving it the Atari's version would convert it twice.

## Stage 2: words and a cartridge

### Which project makes which cartridge

The second is agreed and built (2026-12-25). The others are proposals.

- **Your voice with pictures: Picture Cart.** It can already play a recording for up to about two minutes while photos change. The page links to it. Picture Cart could gain its own Record button and a drawing tool.
- **Your tunes to sing along to: Two Voices' Build your own.** "Put it on a cartridge" opens it with the tune in the part of the link after the #, which a browser does not send to a server. Words are typed there, and several tunes can be added one after another. Its thirteen volumes stay curated.
- **A tune in a game: Cartwright.** It could import a song file. Its tunes are one to eight bars of 16 steps, so a long song would be cut. A recording cannot play all the way through a game, since it takes most of the processor's time. Short ones can, while the picture is still or dark: Mawkin does it when your eyes are shut, and the 2002 voices for *Berzerk* do it with the screen blank.

The first plan, below, was to build cartridges in this page. It is kept as a record.


- Words typed or pasted, matched to notes a syllable at a time, in Two Voices' format.
- Python in the page (Pyodide, served from our own site) can run `songc.py` as it is. A port to JavaScript only if the download, about 10 MB, turns out to matter.
- The Two Voices program is assembled when the site is built, and the page writes the song's data into it.
- A cartridge also needs a picture and a volume name.
- An emulator (6502.ts) plays the cartridge in the page.

### Proposal: a cartridge that plays a recording

For later. Nothing here has been built.

- Film to Atari's cartridges store one sample a byte, about 8K a second. 512K holds about a minute.
- Two samples in a byte should double that, to about two minutes. Untested: taking the second one out of the byte costs time in a program that has little.
- Playing samples takes most of the processor's time, and each must come exactly two lines after the last. Film to Atari does it while drawing a picture. Words on the screen at the same time need working out: Two Voices' text display uses nearly every cycle of its lines.
- The biggest file each kind of cartridge takes is still being found out in Film to Atari.

## Stage 3: full songs

A small open-source note-finding model in the browser, such as Basic Pitch. A short warning on the page: busy songs with vocals can garble both the tune and the words.

## Stage 4: words from vocals

Speech recognition does worse with singing than with speech, and worse again over a band. Matching syllables to notes will be rough, and the words can always be edited.

## Other ideas

- A silent, flashing beat to hum along to, which would make the rhythm easier to find.
- Choosing the chords, a simpler bass, or no bass.
- Counting long notes for more when judging how well a song is in tune, since a long sour note is easier to hear.
- Choosing the tone. The page picks between two of the console's sounds by tuning alone.

## Not included

- PAL. NTSC first, as with Two Voices.
- An AI or credit line in any cartridge. The README, [`AI-USE.md`](../AI-USE.md) and the page carry it.
