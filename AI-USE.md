# How AI is used to make Song to Atari

Some people in the Atari 2600 scene would rather not use or support things made with AI. This page is here so they can decide with the facts in front of them. It will be updated as the work goes on.

## What generative AI models did

- **Spec.** Wrote [`docs/spec.md`](docs/spec.md) from an idea note made in conversation with me.
- **Code.** Wrote the MIDI reader, the note finder, the bass, the song maker, the clean-up and levels for Recording, the page, the build and the tests.
- **Pictures.** Drew the television, the console, the cassette and the icons on the page, as code. The picture for shared links is a shot of the page itself.
- **Text.** Wrote the page's words, the README, the journal and this file.

No AI model runs in the page. The notes in a recording are found by ordinary signal processing.

## What I did

The idea is mine: bring a piece of music, and hear the Atari play its tune and a bass on its two channels. I decided that it should be a project of its own, beside Two Voices, that visitors' songs never leave their browser, and the order to build it in. I asked for Recording after hearing the speech in Film to Atari. I asked whether the flat or sharp note should be a choice, and agreed to the two choices the page now has: the key, and the other note for one that sounds sour. I asked for recording to cover talking and singing, for a livelier page, and for the song on it to be plainly labelled as AI-generated. [`JOURNAL.md`](JOURNAL.md) records the decisions as they happen.

## The song

*Hum It to Me*, the song on this project's page, is an AI-generated song about Song to Atari, to listen to. Generative AI models wrote its words, from the project's README, and made its music and singing. Michael Borck picked it by ear from three takes. [How the song was made](https://third-voice.retroverse.studio/making-of.html) is told in the Third Voice project, which keeps our songs.

## What AI did not make

The sound chip is adapted from Christian Speckner's 6502.ts. The knowledge of which notes the console can play comes from Eckhard Stolberg and Paul Slocum's guides, the pitch-finding method from Alain de Cheveigné and Hideki Kawahara, and the key-finding figures from Carol Krumhansl and Edward Kessler. The [credits](https://github.com/retroverse-studios/song-to-atari#credits) name them all. The example tune is Beethoven's. The example recording, *Pole Ten*, was made with generative AI models, as [Third Voice's statement](https://third-voice.retroverse.studio/ai-use.html) says.

Playing a recording as levels comes from [Film to Atari](https://github.com/retroverse-studios/film-to-atari), and the song format and tuning search from [Two Voices](https://github.com/retroverse-studios/two-voices), both earlier projects of ours that were also made with AI. The filters follow Robert Bristow-Johnson's published formulas.

## How the work is checked

I check the work by using it: my own tunes through the page, and the results by ear. That is the plan for each stage of this project, with the cartridges to be played in Stella and on a real Atari 2600 from a Harmony cartridge once the page makes them. I do not review the code line by line; the automated checks below do that job.

`make test` does these:

- Tunes every song in the Two Voices folder, except its rounds, here and with Two Voices' own compiler. Every note has to match.
- Makes 282 songs, 280 of them with random rhythms in seven time signatures, many in a chosen key or with notes made flat or sharp on purpose, compiles their files with Two Voices' compiler, and compares every note.
- Compares the loudness of each TV frame with a recording of the Christmas cartridge, made in Two Voices' emulator.
- Finds the notes in computer-made hums, whistles and plucked strings: low, flat, very quiet, with vibrato and slides, speeding up, and loose with time. These are easier than a real voice in a real room.
- Checks Recording: Speech rounds to the same levels as Film to Atari, tones come out at their own pitch however quiet they were, silence is silent, and a hum keeps its tune. These checks cannot say which version sounds best.
- Opens the page in Chrome with no window, plays both examples, opens a MIDI file and a recording, records a hum, talking and singing from a pretend microphone and checks that it is switched off afterwards, chooses a key and the other note, switches to Recording and saves each version, fixes notes, plays, and saves both files. It checks that the page asks the network for nothing, is refused if it tries, and fits a phone.

Mistakes may remain. If you find one, please [open an issue](https://github.com/retroverse-studios/song-to-atari/issues) or send a pull request.

## The project history

Commits a model helped with carry a co-author line, from the first one on. Treat the whole project as made with AI help.

More of this kind of work is at [2600.retroverse.studio](https://2600.retroverse.studio/) and [worlds.retroverse.studio](https://worlds.retroverse.studio/), and the way of working is the subject of the book [*Design the Game, Direct the AI*](https://michael-borck.github.io/design-the-game-direct-ai/).
