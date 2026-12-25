# Journal

What was asked, what came back, what was turned down and why, in the order it happened. Newest at the bottom. Michael's words are shortened and tidied. "The model" is the generative AI model in the session. This is the raw material for a `MAKING-OF.md` later.

The full record of each session is kept on Michael's machine in `journal-raw/`, which is not in git.

## Before the project

The idea was written down on 22 December 2026, in a note: someone uploads a piece of music, the page finds the tune, gives it a bass, and plays both on the 2600's two channels. "Two Channels" was dropped as a name because it was too close to Two Voices. Two Voices stays a curated series of sourced songs; other people's songs belong in a tool where they never leave the browser.

## 2026-12-22, session 1: MIDI and humming

### 1. The brief

Michael asked for the project to start: spec, AI statement and journal first, then the first step of the build order. He told the model to read Two Voices' song compiler and Cartwright's music code before writing any code.

### 2. What the reading decided

Two Voices' format has no way to write a bass line. It takes a chord root for each stretch and builds the bass itself. A page that played its own bass and then saved a song file would have played one thing and saved another. So the page makes a Two Voices song first, and both the sound and the file come from that.

The tuning search was ported to JavaScript now, because listening needs it at once. The rest of the compiler stays in Python for the cartridge step.

Cartwright's music code is under the GPL and this project is MIT, so nothing was copied from it. Two Voices already had the same facts about which notes exist.

### 3. Fixing notes came early

The idea note did not say which step the note fixing belonged to. The model put it in the first, since a hum with one wrong note is not much use without it. It is as small as the note asked: up, down, delete, undo.

### 4. What the checks caught

- Two tunings of one random song were exactly as good as each other, and JavaScript and Python picked different ones, because they round long sums differently. The page now adds up the way Python does.
- A string plucked twice on the same note came out as one note. A sudden rise in loudness now splits it.
- Ode to Joy was heard as starting half a bar late, because its last note falls in the middle of a bar.
- Long short bars, in 5/4 and 7/4, gave the bass a note too long for the cartridge.

### 5. The model's mistakes

- Its first comparison with the cartridge's recording failed, and the comparison was wrong, not the player. The cartridge fades notes on every fourth TV frame, whichever frame a note starts on.
- Its first microphone test passed when nothing had been heard. The page still showed the notes of the file before, and the test read those. The cause of the silence was Chrome's sound sandbox, which kept the pretend microphone from its file. The test now stands alone and has to hear the tune.

### 6. Going public

Michael set up the address and asked whether the project needed a landing page. The tool is the front page, so a visitor can press Play straight away. He said yes to publishing, and the repo and site went up the same day.

### 7. A last look after publishing

- A very quiet hum was missed altogether, because the page compared it with a fixed loudness. Quiet recordings are now turned up first.
- Pressing Record twice while the browser was asking for permission could leave a microphone on, and so could opening a file while recording. Both now switch it off, and a test checks it.
- An iPhone's silent switch mutes sound made by web pages. The page now says that it plays music, which should get round that. No program here can test it.

### 8. Flat or sharp?

Michael asked about the moments when a note falls between two the Atari can play. Should the visitor choose what happens: random, always flat, always sharp, or sharp when the tune rises and flat when it falls? And what other choices are being made for them?

The model measured the rules on the tunes of 73 Two Voices songs, in the key the page had picked. A cent is a hundredth of the step between two piano keys, and past 50 a note is nearer to the wrong key.

| Rule | Average error | Notes more than 50 cents out | Pitches heard more than one way |
| --- | --- | --- | --- |
| Nearest (what the page does) | 11 cents | 0.1% | 0 of 593 |
| Always flat | 38 | 39% | 0 |
| Always sharp | 47 | 47% | 0 |
| Random | 44 | 46% | 429 |
| Sharp when rising, flat when falling | 41 | 41% | 324 |

Always sharp came close when the key was searched again to suit it (13 cents against 10), because shifting the whole song down undoes most of the rule. Only about 7 notes in 100 are near toss-ups, and using the rising and falling rule for those alone changed almost nothing. So none of these became an option.

The key matters more. Averaged over the songs, the best key is 9 cents out, a middling one 16 and the worst 24.

**Agreed.** Michael said yes to two choices, with a matching setting for each in Two Voices' song format, and asked for the decisions to be written down:

- the key, with "Choose for me" as the default;
- a "Try the other one" button for a note that sounds sour.

**Left for later.** The model also listed these: counting long notes for more, choosing the chords or a simpler bass, choosing the tone, and what happens to notes too high or low for the console, which now move by an octave.

**Decided by the model while building it:**

- The button changes every note of the same pitch. The measurements showed that random and rising-or-falling rules make one pitch sound two ways, which comes across as a mistake.
- The search for a key ignores the button. Otherwise fixing one note could move the whole song.
- A choice made with the button rests if the tuning changes, because the two notes on offer are then different ones.
- The song file says "the one above" or "the one below", with `+` or `-`, and not "the other one". That means the same thing whatever the tuning.
- A chosen key fixes the semitone only. The search may still shift the song by up to half a semitone.

**Checks.** All ten Two Voices volumes compile to exactly the same files as before the change. A test cartridge with a fixed key and every fifth note marked was built from Originals and run through Two Voices' own cartridge test. It passed all 368 checks. The page test caught one slip: choosing another part of a MIDI file threw away the chosen key.

### 9. Recording

Michael liked how the speech in Film to Atari sounded, and asked for the same here: play the recording itself, not notes, as a second choice beside Atari notes. He set the order. First the page, with a few versions to compare by ear, since settings for speech may not suit singing or a band. Then, separately, a test of a recorded voice with the Atari playing the bass. A cartridge is for later, and is in the spec as a proposal.

**What was built.** Recording, in four versions: Speech, Singing, Band and Plain. Changing version while it plays carries on from the same moment. A recording with no clear tune used to get only an error; now it can still be played this way.

**What the numbers showed.**

- Film to Atari does its clean-up in ffmpeg. The page's own version of the steps, on the same 17 seconds of *Duck and Cover*, comes out within 2 dB at the eight pitches measured.
- Its rounding treats the chip's 16 volumes as evenly spaced. In 6502.ts's model of the chip they are not, which adds tones that were never in the recording. Singing, Band and Plain allow for it.
- In silence its rounding flickers between two levels, thousands of times a second. The page's own note finder heard that as a very high note. In the other three, silence is silent.
- Speech keeps Film to Atari's way of rounding, because that is the sound Michael liked.
- Atari notes gives exactly the same files as before, for the example, a MIDI file, a hum and part of a song.

**The model's mistake.** It first thought its Speech was much duller than Film to Atari's. It had read an 8-bit file as a 16-bit one.

**Not known yet.** Which version sounds best, and on what. That is for Michael's ears.

### 10. A review of the page

Michael asked for a review and suggestions, then asked for all of them to be done. The model had looked at the live page as a first-time visitor would.

- **Recording could not be heard.** It was greyed out until a visitor brought a recording. There are now two examples, and one press plays either: Ode to Joy in Atari notes, and the chorus of *Pole Ten* from Third Voice. The chorus is about a telegraph heard on a line that has been cut.
- **Play came after the whole picture** on a phone. It is now above it, on the first screen.
- **Greyed-out buttons.** The five for fixing notes appear when a note is chosen. The choice between Atari notes and Recording appears when there is one to make.
- **Cents.** The page now says "Nicely in tune", "A little out of tune" or "Clearly out of tune". The figures are under "The numbers". The lines between the three, at 12 and 22 cents on average, are the model's guess.
- **Help** is folded into five headings.
- **Shared links** have a picture, and the page links to Third Voice's songs.

## 2026-12-24: a song

*Hum It to Me*, playful electro-pop, is on the page, with a **Listen to the song** button near the top. Generative AI models wrote the words from this project's own documents and made the music and singing, and Michael picked it by ear from three takes. It belongs to [Third Voice](https://third-voice.retroverse.studio/). The page's rules now let it play a sound file from its own site. It still sends nothing anywhere.

## 2026-12-25: Talk and Sing, and a new look

Michael found the page a little plain. He asked for live recording of talking and singing as well as humming, with Recording recommended for those, and for *Hum It to Me* to be plainly an AI-generated song about this page.

- **Talk, Sing, Hum a tune, Open a file** replace one button that said "Record a hum". Talk and Sing play the voice itself, Hum plays notes. Until now a sung song came back as notes unless the visitor found the other choice.
- **A television** at the top plays whatever is open: blocks for notes, bars of 16 levels for a recording, and how loud the microphone is while it records.
- **The line under it** starts as a smooth wave and turns into steps.
- **Settings** such as speed and key are folded away.
- **The song** is named as AI-generated in the link at the top and in its own section, which also says that the page did not make it.
- **On a phone** the first screen now has the television, Talk and Sing. The Play button beside the notes is further down, so the television plays too.
- **Cartridges.** Michael asked where a cartridge of people's own songs belongs: here, in Two Voices, in Picture Cart or in Cartwright. The page now links to the two that make cartridges today. The proposal is in the spec, with one test of a hummed tune in Two Voices' builder. Nothing is decided.

**Decided the same day.** Michael chose Two Voices' Build your own for cartridges of people's own tunes. "Put it on a cartridge" now sends a tune there, one press for each. He also asked whether recordings in games, planned for Mawkin and Mind the Walls, were naive. They are not: the model had put it too broadly. A recording cannot play all the way through a game, but short ones can while the picture is still or dark, which is how Mawkin already works.
