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
