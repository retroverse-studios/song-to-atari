// Opens the finished page in Chrome with no window: a MIDI file, a recording, fixing notes,
// playing, and saving. tools/test-mic.mjs tries the microphone.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wav } from '../src/core/wav.js';
import { ODE, RATE, midiFile, placed, sing, timed } from '../test/voices.mjs';
import { chrome } from './chrome.mjs';

fs.mkdirSync('build', { recursive: true });
fs.writeFileSync('build/band.mid', midiFile({ bpm: 96, tracks: [{ name: 'Fingered', channel: 1, program: 33, notes: [[36, 0, 4], [43, 4, 4], [36, 8, 4], [43, 12, 4]] }, { name: 'Vocal', notes: placed(ODE, 0, 12) }] }));
fs.writeFileSync('build/my_hum.wav', wav(sing(timed(ODE.slice(0, 15))), RATE)); fs.writeFileSync('build/not-music.mp3', 'hello');
let seed = 5; const hush = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1; fs.writeFileSync('build/talk.wav', wav(Float32Array.from({ length: RATE * 2 }, () => 0.2 * hush()), RATE)); fs.writeFileSync('build/silent.wav', wav(new Float32Array(RATE), RATE));
const c = await chrome(pathToFileURL(path.resolve('site/index.html')).href);
const text = (id) => c.js(`document.getElementById('${id}').textContent`), click = (id) => c.js(`document.getElementById('${id}').click()`), notes = () => c.js(`[...document.querySelectorAll('.note:not(.gone)')].map(e=>e.getAttribute('aria-label').split(',')[0])`);
const set = (id, v) => c.js(`(()=>{const e=document.getElementById('${id}');e.value='${v}';for(const t of ['input','change'])e.dispatchEvent(new Event(t,{bubbles:true}))})()`);
const arrives = async (f) => { const p = path.join(c.saved, f); for (let i = 0; i < 80 && !fs.existsSync(p); i++) await c.wait(100); await c.wait(150); assert.ok(fs.existsSync(p), f + ' is saved'); return p; };
const letters = (l) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][l % 12] + (Math.floor(l / 12) - 1);
try {
  assert.equal((await notes()).length, 62, 'the example is there'); await c.shot('build/page.png', true);
  await click('tv'); assert.equal(await text('play'), 'Stop', 'the television plays it'); await click('tv'); assert.equal(await text('play'), 'Play'); await click('play'); assert.equal(await text('play'), 'Stop'); assert.ok(await c.until('document.querySelector(".now")', 4000), 'the notes light up as they play'); await click('play'); assert.equal(await text('play'), 'Play');

  // one press on an example opens it and plays it
  const seen = (id) => c.js(`document.getElementById('${id}').getClientRects().length > 0`);
  for (const id of ['ways', 'fixing', 'more']) assert.equal(await seen(id), false, `${id} waits until it is needed`); assert.match(await text('about'), /^62 notes, 16 bars, 0:3\d\. Nicely in tune\.$/); assert.match(await text('cents'), /\d+ cents out/);
  await click('poleten'); assert.ok(await c.until('document.getElementById("play").textContent==="Stop"&&parseFloat(document.getElementById("wavehead").style.left)>1', 5000), 'Pole Ten plays'); assert.equal(await c.js('document.querySelector("[name=version]:checked").value'), 'band'); assert.ok(await seen('more')); assert.equal(await seen('ways'), false); assert.equal(await seen('which'), false); assert.equal(await text('mine'), 'The original'); assert.match(await text('about'), /^0:2\d\. /); await c.shot('build/pole-ten.png');
  await click('ode'); assert.equal(await text('play'), 'Stop', 'Ode to Joy plays'); assert.ok(await c.until('document.querySelector(".now")', 4000)); assert.equal((await notes()).length, 62); assert.equal(await seen('more'), false); await click('play');

  await c.choose('build/band.mid'); assert.ok(await c.until('document.getElementById("msg").textContent.startsWith("band.mid: 2 parts")', 5000), 'the MIDI file opens');
  assert.deepEqual(await notes(), ODE.map(([m]) => letters(m + 12))); assert.equal(await c.js('document.getElementById("basspart").selectedOptions[0].textContent'), 'Fingered (4 notes)'); assert.match(await text('bpmout'), /^9[4-8] /);
  // the other note, for every note of the pitch, and the key
  const which = () => text('which'), about = async () => await text('about') + await text('cents'), before = await about(); assert.equal(await c.js('document.getElementById("other").disabled'), true); await c.js('document.querySelector(".note").click()'); assert.ok(await seen('fixing'), 'choosing a note brings the buttons');
  const [, one, two] = (await which()).match(/^E5 in bar 1\. (?:The Atari plays it (.+?)|In tune)\. The other one is (.+?)\.$/); await click('other'); assert.equal(await text('other'), 'Back to the nearest'); assert.equal(await text('msg'), 'All 9 E5 notes now use the other note.');
  assert.ok((await which()).includes(`The Atari plays it ${two}.`), one); assert.notEqual(await about(), before); await c.shot('build/other.png');
  const auto = await c.js('document.getElementById("key").selectedOptions[0].textContent'); assert.match(auto, /^Choose for me \([A-G]#? major\)$/);
  await set('key', 0); assert.equal(await c.js('document.getElementById("key").selectedOptions[0].textContent'), 'C major, as it came'); assert.match(await about(), /back to the nearest/); assert.equal(await text('other'), 'Try the other one');
  await set('key', ''); assert.equal(await text('other'), 'Back to the nearest', 'the choice comes back with its tuning'); await click('undo'); assert.equal(await about(), before, 'undone');
  // fixing a note, with the buttons and the keys
  await c.js('document.querySelector(".note").click()'); await click('up'); assert.equal((await notes())[0], 'F5');
  await c.key('ArrowDown', 'ArrowDown', 40); await c.key('ArrowDown', 'ArrowDown', 40); assert.equal((await notes())[0], 'D#5', 'the arrow keys move the note');
  await c.key('ArrowRight', 'ArrowRight', 39); await c.key('Delete', 'Delete', 46); assert.equal((await notes()).length, 29); await c.shot('build/fixing.png');
  await click('delete'); assert.equal((await notes()).length, 30, 'put back'); for (let i = 0; i < 5; i++) await click('undo'); assert.equal((await notes())[0], 'E5', 'undone'); assert.ok(await c.js('document.getElementById("undo").disabled'));
  for (const [id, v] of [['bpm', 150], ['time', '3/4'], ['pickup', 8], ['bars', 4], ['from', 2], ['grid', 1], ['key', 2], ['basspart', -1]]) { await set(id, v); assert.equal(await c.js('document.getElementById("msg").classList.contains("bad")'), false, id); assert.ok((await notes()).length > 5, id); }
  await set('tunepart', 0); assert.equal((await notes())[0], 'C2'); await set('tunepart', 1);
  await set('title', 'My Song'); await c.js('window.open=(u)=>{window.went=u}'); await click('cart'); const went = new URL(await c.js('window.went'));
  const song = await click('file').then(() => arrives('my-song.txt'));
  assert.equal(went.pathname, '/mix.html'); assert.equal(new URLSearchParams(went.hash.slice(1)).get('add'), fs.readFileSync(song, 'utf8'), 'the same song goes to the cartridge page');
  if (fs.existsSync('../two-voices/tools/songc.py')) { const [s] = JSON.parse(execFileSync('python3', ['tools/songc_check.py', 'compile', song])); assert.equal(s.title, 'My Song'); assert.equal(s.key, 2, 'the key is in the file'); } else console.log('skipped: the song file in songc.py (needs ../two-voices)');
  await click('wav'); const sound = fs.readFileSync(await arrives('my-song-atari.wav')); assert.equal(sound.toString('latin1', 0, 4), 'RIFF'); assert.ok(sound.length > 200000);

  const heard = ODE.slice(0, 15).map(([m]) => letters(m));
  await c.choose('build/my_hum.wav'); assert.ok(await c.until('document.getElementById("msg").textContent.startsWith("Found 15 notes")', 20000), 'a recording opens'); assert.deepEqual(await notes(), heard); assert.equal(await c.js('document.getElementById("title").value'), 'my hum');
  await click('mine'); assert.equal(await text('mine'), 'Stop'); await click('mine');
  // the recording itself, and its versions
  const shown = (id) => c.js(`document.getElementById('${id}').offsetParent !== null`), chosen = () => c.js('document.querySelector("[name=version]:checked").value');
  assert.equal(await c.js('document.getElementById("asnotes").checked'), true, 'Atari notes to begin with'); const saved = async (f) => { await click('wav'); return fs.readFileSync(await arrives(f)); }, plain = await saved('my-hum-atari.wav');
  assert.ok(await seen('ways'), 'a hum can be played either way'); await click('asrecording'); assert.equal(await chosen(), 'singing'); for (const id of ['scroll', 'file', 'key', 'up']) assert.equal(await shown(id), false, id); assert.ok(await shown('wave')); await c.shot('build/recording.png', true);
  const files = {}; for (const v of ['speech', 'singing', 'band', 'plain']) { await c.js(`document.querySelector('[value=${v}]').click()`); files[v] = await saved(`my-hum-atari-${v}.wav`); assert.ok(files[v].length > 400000, v); }
  assert.equal(new Set(Object.values(files).map((f) => f.toString('latin1'))).size, 4, 'four different versions');
  await click('play'); await c.wait(1200); const at = () => c.js('parseFloat(document.getElementById("wavehead").style.left)'), was = await at(); assert.ok(was > 2, `${was}`);
  await c.js("document.querySelector('[value=band]').click()"); await c.wait(150); assert.equal(await text('play'), 'Stop', 'still playing'); assert.ok(await at() >= was, 'carries on from the same moment'); await click('play');
  await set('title', 'My Hum'); await click('asnotes'); assert.deepEqual(await notes(), heard); assert.ok(await shown('scroll')); assert.ok(plain.equals(await saved('my-hum-atari.wav')), 'Atari notes sound the same afterwards');
  await c.choose('build/talk.wav'); assert.ok(await c.until('document.getElementById("msg").textContent.startsWith("No clear tune")', 20000), 'with no tune in it, the recording still plays'); assert.ok(await c.js('document.getElementById("asrecording").checked && document.getElementById("asnotes").disabled && !document.getElementById("play").disabled')); assert.equal(await chosen(), 'speech'); await set('title', 'Talk'); await saved('talk-atari-speech.wav');
  await c.choose('build/silent.wav'); assert.ok(await c.until('document.getElementById("msg").textContent.startsWith("That is silent")', 20000), 'silence gets a message');
  await c.choose('build/band.mid'); assert.ok(await c.until('document.getElementById("msg").textContent.startsWith("band.mid")', 5000)); assert.ok(await c.js('document.getElementById("asrecording").disabled && document.getElementById("asnotes").checked')); assert.match(await text('why'), /MIDI file is a list of notes/); assert.ok(await shown('scroll'));
  await c.choose('build/my_hum.wav'); await c.until('document.getElementById("msg").textContent.startsWith("Found 15 notes")', 20000);
  await c.choose('build/not-music.mp3'); assert.ok(await c.until('document.getElementById("msg").textContent.includes("could not read")', 5000), 'a file that is not music gets a message');
  assert.deepEqual(c.asked.filter((u) => /^(https?|wss?):/.test(u)), [], 'nothing is asked of the network'); assert.deepEqual(c.errors, [], 'no errors');
  assert.ok(await c.js('fetch("https://example.com/").then(()=>false,()=>true)'), 'the page may not send anything');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 800, deviceScaleFactor: 1, mobile: true }); await c.wait(300); await c.shot('build/phone.png', true); for (const id of ['tv', 'talk', 'sing']) assert.ok(await c.js(`document.getElementById('${id}').getBoundingClientRect().bottom + scrollY <= 800`), `${id} is on the first screen of a phone`); assert.ok(await c.js('document.documentElement.scrollWidth <= 375'), 'fits a phone'); await click('asrecording'); await c.wait(200); await c.shot('build/phone-recording.png', true); assert.ok(await c.js('document.documentElement.scrollWidth <= 375'), 'Recording fits a phone');
  console.log('The page passes.');
} finally { await c.close(); }
