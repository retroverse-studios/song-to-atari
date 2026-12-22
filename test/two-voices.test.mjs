// Checks the song against Two Voices itself: its compiler, and a recording of its cartridge.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { promisify } from 'node:util';
import { SAMPLES, compile, registers, sound } from '../src/core/play.js';
import { bassLine, makeSong, melody, songFile } from '../src/core/song.js';
import { KEYS, events, reach, tune } from '../src/core/tuning.js';
import { AMAZING, ODE } from './voices.mjs';

const TWO = process.env.TWO_VOICES || '../two-voices', there = fs.existsSync(TWO + '/tools/songc.py') ? {} : { skip: 'needs ../two-voices' };
const run = async (what, files) => JSON.parse((await promisify(execFile)('python3', ['tools/songc_check.py', what, ...files], { env: { ...process.env, TWO_VOICES: TWO }, maxBuffer: 1e8 })).stdout);
const ask = async (what, files) => {          // shared out over a few processes, answers in order
  const size = Math.ceil(files.length / 6), groups = []; for (let k = 0; k < files.length; k += size) groups.push(files.slice(k, k + size));
  return (await Promise.all(groups.map((g) => run(what, g)))).flat();
};
const units = (list, from = 0) => { let at = from; const out = []; for (const [midi, b] of list) { if (midi !== null) out.push({ id: out.length, at, len: b * 4, midi }); at += b * 4; } return out; };
const plain = (list) => list.map((e) => [e.frames, e.tone && [e.tone.c, e.tone.f]]);
const same = (ours, theirs, name) => { ours.lines.forEach((l, i) => assert.deepEqual(plain(l), theirs.events[i], `${name}, channel ${i}`)); };

describe('beside Two Voices', { concurrency: true }, () => {
test("the tuning search gives every song in Two Voices the notes songc.py gives it", there, async () => {
  const files = fs.readdirSync(TWO + '/songs').filter((f) => /^[a-z].*\.txt$/.test(f)).map((f) => `${TWO}/songs/${f}`); let n = 0;
  for (const s of await ask('parse', files)) { const fit = tune(s.mel.map(([m, u], i) => [m, u, i, s.leans[i]]), s.bass, s.transpose); assert.deepEqual([fit.key, fit.octave, fit.shift], [s.key, s.octave, s.shift], s.title); same({ lines: [events(fit.melody, s.tempo), events(fit.bass, s.tempo)] }, s, s.title); n++; }
  assert.ok(n > 40, `${n} songs`); console.log(n, 'songs compared');
});

let r = 5; const dice = (n) => { r = (r * 16807) % 2147483647; return r % n; };
function wild(time) {            // any rhythm at all, over bar lines, with rests, in any octave
  let at = dice(16); const notes = [], top = 30 + dice(50);
  for (let i = 0, n = 5 + dice(70); i < n; i++) { const len = 1 + dice(i % 9 === 0 ? 40 : 8); notes.push({ id: i, at, len, midi: top + dice(20) + (dice(20) === 0 ? 24 : 0) }); at += len + (dice(5) === 0 ? dice(40) : 0); }
  return { title: 'Wild #' + i++, source: 'a test # with a sharp', notes, time, first: dice(16), bpm: 60 + dice(140), bass: dice(2) ? notes.map((n) => ({ ...n, midi: n.midi % 12 + 36 })) : null };
}
let i = 1;
test('song files compile in Two Voices, and play the same notes there as here', there, async () => {
  fs.mkdirSync('build/songs', { recursive: true });
  let keyed = 0; const songs = [{ title: 'Ode to Joy', notes: units(ODE) }, { title: 'Amazing Grace', notes: units(AMAZING), time: '3/4', first: 4, bpm: 84 }, ...['4/4', '3/4', '2/4', '6/8', '3/8', '5/4', '7/4'].flatMap((t) => Array.from({ length: 40 }, () => wild(t)))].map((s, k) => {
    if (k % 3 === 0) s.notes = s.notes.map((n) => ({ ...n, lean: [undefined, '+', '-'][dice(3)] }));             // the other note, here and there
    const plain = makeSong(s), key = KEYS[dice(12)]; if (k % 2 || reach(melody(plain), key) === null) return compile(plain); keyed++; return compile(makeSong({ ...s, transpose: key }));
  });
  assert.ok(keyed > 60, `${keyed} songs in a chosen key`);
  const files = songs.map((c, k) => { const f = `build/songs/${k}.txt`; fs.writeFileSync(f, songFile(c.song)); return f; });
  const theirs = await ask('compile', files); assert.equal(theirs.length, songs.length);
  songs.forEach((c, k) => { assert.deepEqual(melody(c.song).map(([m, u]) => [m, u]), theirs[k].mel, files[k]); assert.deepEqual(bassLine(c.song), theirs[k].bass, files[k]); same(c, theirs[k], files[k]); });
});

test('the loudness of every frame matches a recording of the Christmas cartridge', { skip: fs.existsSync(TWO + '/build/christmas/audio/01-jingle-bells.wav') ? there.skip : 'needs a built ../two-voices' }, async () => {
  const s = (await ask('parse', [TWO + '/songs/christmas.txt']))[0], fit = tune(s.mel, s.bass), lines = [events(fit.melody, s.tempo), events(fit.bass, s.tempo)], frames = lines[0].reduce((a, e) => a + e.frames, 0);
  const file = fs.readFileSync(TWO + '/build/christmas/audio/01-jingle-bells.wav'), pcm = new Int16Array(file.buffer.slice(file.byteOffset + 44, file.byteOffset + 44 + (frames + 16) * SAMPLES * 2));
  const swing = Array.from({ length: frames }, (_, f) => { let a = Infinity, b = -Infinity; for (let k = f * SAMPLES; k < (f + 1) * SAMPLES; k++) { a = Math.min(a, pcm[k]); b = Math.max(b, pcm[k]); } return (b - a) / 32767 / 0.9 * 30; });
  let best = { right: 0 };           // the recording starts a few frames early, on an unknown phase of the fade
  for (let phase = 0; phase < 4; phase++) { const regs = registers({ lines, frames }, phase); for (let lag = 0; lag < 8; lag++) { let right = 0, n = 0; for (let f = 1; f + lag < frames; f++) { const v = regs[f * 6 + 2] + regs[f * 6 + 5]; n++; if (Math.abs(v - swing[f + lag]) < 1.6) right++; } if (right / n > best.right) best = { right: right / n, phase, lag }; } }
  console.log('frames at the same loudness:', best); assert.ok(best.right > 0.88);
});
});
