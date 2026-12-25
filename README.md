# Song to Atari

*Your song, as the Atari would sing it.*

**Use it at [song-to-atari.retroverse.studio](https://song-to-atari.retroverse.studio/).**

A web page that takes a MIDI file, a recording of one voice or instrument, or a hum into the microphone, and plays it on the Atari 2600's two sound channels: one for the tune, one for the bass. Or talk or sing into the microphone, and it plays your own voice, words and all. Fix any wrong notes, then save the sound as a WAV or the song as a [Two Voices](https://github.com/retroverse-studios/two-voices) song file. Your voice, or any recording, is played in the console's 16 levels of volume. The page has an example of each. Nothing is uploaded.

"Put it on a cartridge" sends a tune to [Two Voices' Build your own](https://two-voices.retroverse.studio/mix.html), where you can add words and make a cartridge of up to nine songs. [`docs/spec.md`](docs/spec.md) has the plan for the rest.

## Building it

You need Node.

```
make          # site/index.html, the whole tool in one file
make test     # every check, side by side
make share    # site/share.png, the picture for shared links
make serve    # http://localhost:8604
make pages    # the spec, journal and AI statement as pages of the site
```

`make pages` and `make test` need [landing-kit](https://github.com/retroverse-studios/landing-kit) beside this folder. The checks against the cartridge need `two-voices` there too, built, and Python 3. Without it they are skipped, and say so.

| Path | What it is |
| --- | --- |
| [`src/core/midi.js`](src/core/midi.js) | Reads MIDI files, and guesses the tune and the bass |
| [`src/core/hum.js`](src/core/hum.js) | Finds notes, beat and bars in a recording |
| [`src/core/harmony.js`](src/core/harmony.js) | Chooses the bass |
| [`src/core/song.js`](src/core/song.js) | Makes the song, and writes the song file |
| [`src/core/tuning.js`](src/core/tuning.js) | Fits it to the notes the console can play. A port of the search in Two Voices |
| [`src/core/play.js`](src/core/play.js), [`tia.js`](src/core/tia.js) | Plays it as the cartridge would, on the console's sound chip |
| [`src/core/recording.js`](src/core/recording.js) | Plays the recording itself, as levels. The rounding is from [Film to Atari](https://github.com/retroverse-studios/film-to-atari) |
| [`src/app.js`](src/app.js), [`page/page.html`](page/page.html) | The page |
| [`test/`](test/), [`tools/`](tools/) | The checks |
| [`JOURNAL.md`](JOURNAL.md) | What was asked, tried and decided |

## Credits

- The sound chip is adapted from [6502.ts](https://github.com/6502ts/6502.ts) by Christian Speckner (MIT, in [`THIRD-PARTY.txt`](THIRD-PARTY.txt)).
- Eckhard Stolberg's frequency guide (2000) and Paul Slocum's music guide (2003) worked out which notes the 2600 can play and which tones suit a tune.
- Pitches are found with YIN, by Alain de Cheveigné and Hideki Kawahara (2002). Keys are found with Carol Krumhansl and Edward Kessler's key profiles (1982).
- The filters in Recording follow Robert Bristow-Johnson's Audio EQ Cookbook.
- The examples are Beethoven's Ode to Joy (1824), in the public domain, and the chorus of *Pole Ten* from [Third Voice](https://third-voice.retroverse.studio/).

## Who made this, and how

I have watched the Atari 2600 scene for years and I am not an expert on this machine. The people above are.

The code, the spec and the words here were written by generative AI models under my direction. [`AI-USE.md`](AI-USE.md) has the details.

## Licence

[MIT](LICENSE), except [`page/pole-ten.mp3`](page/pole-ten.mp3), which is under Third Voice's licence, CC BY-NC-SA 4.0. It claims nothing over the songs you make. This project is not made or approved by Atari.
