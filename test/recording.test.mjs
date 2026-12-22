// The recording itself, played as levels.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { findNotes, level, resample, trackPitch } from '../src/core/hum.js';
import { SAMPLES, WAV_RATE } from '../src/core/play.js';
import { LEVEL_RATE, VERSIONS, levelSound, record, toLevels } from '../src/core/recording.js';
import { MIX } from '../src/core/tia.js';
import { ODE, RATE, sing, timed } from './voices.mjs';

const tone = (hz, secs, loud = 0.3) => Float32Array.from({ length: RATE * secs }, (_, i) => loud * Math.sin(2 * Math.PI * hz * i / RATE));
const power = (list, hz, rate) => { let a = 0, b = 0; list.forEach((x, i) => { a += x * Math.cos(2 * Math.PI * hz * i / rate); b += x * Math.sin(2 * Math.PI * hz * i / rate); }); return Math.hypot(a, b) / list.length; };
const FILM = '../film-to-atari/src/sound.js', names = Object.keys(VERSIONS);

test('Speech rounds to the same levels as Film to Atari', { skip: fs.existsSync(FILM) ? false : 'needs ../film-to-atari' }, async () => {
  const film = await import('../' + FILM); let s = 3; const noise = () => (s = s * 16807 % 2147483647) / 1073741823.5 - 1;
  for (const loud of [1, 0.02]) { const w = Float32Array.from({ length: 30000 }, (_, i) => loud * (Math.sin(i / 7) * Math.sin(i / 4000) + 0.1 * noise())); assert.deepEqual(toLevels(w), film.toLevels(w)); }
});
test('131 levels a TV frame, each lasting two lines, all from 0 to 15', () => {
  assert.equal(SAMPLES, 131 * 4); assert.ok(Math.abs(WAV_RATE / 4 - LEVEL_RATE) < 1, `${LEVEL_RATE}`);
  for (const v of names) { const l = record(tone(300, 2), RATE, v); assert.ok(Math.abs(l.length - 2 * LEVEL_RATE) < 2); assert.ok(l.every((x) => x >= 0 && x <= 15)); const out = levelSound(l); assert.equal(out.length, l.length * 4); assert.ok(out.every((x) => Math.abs(x) < 1)); }
});
test('a tone comes out at its own pitch, above the hiss, however quiet it was', () => {
  for (const v of names) for (const loud of [0.5, 0.002]) { const out = levelSound(record(tone(440, 1, loud), RATE, v)); assert.ok(power(out, 440, WAV_RATE) > 10 * power(out, 1000, WAV_RATE), `${v} at ${loud}`); }
});
test('what the console cannot play does not come back as a wrong note', () => { const out = levelSound(record(tone(5000, 1).map((x, i) => x + 0.3 * Math.sin(2 * Math.PI * 440 * i / RATE)), RATE, 'plain')); assert.ok(power(out, 440, WAV_RATE) > 30 * power(out, LEVEL_RATE - 5000, WAV_RATE)); });
test('the versions for music allow for the uneven steps, and silence is silent', () => {
  assert.ok(Math.abs(MIX[6] - MIX[15] / 2) < 1e-6, 'level 6 is the middle of what comes out');
  const wave = Float32Array.from({ length: 8000 }, (_, i) => Math.sin(2 * Math.PI * i / 40)), second = (o) => power(levelSound(toLevels(wave, { squeeze: 0, ...o })), LEVEL_RATE / 20, LEVEL_RATE * 4);
  assert.ok(second({ true: true }) < second({}) / 4, 'far less of a tone an octave up that was never sung');
  for (const v of names.filter((x) => VERSIONS[x].true)) { const l = record(Float32Array.from([...tone(300, 0.5), ...new Float32Array(RATE)]), RATE, v); assert.ok(l.slice(-3000).every((x) => x === 6), v); assert.ok(record(new Float32Array(RATE), RATE, v).every((x) => x === 6)); }
});
test('a hum keeps its tune', async () => {
  const want = ODE.slice(0, 15).map(([m]) => m), hum = sing(timed(ODE.slice(0, 15)));
  for (const v of ['singing', 'band', 'plain']) assert.deepEqual(findNotes(await trackPitch(level(resample(levelSound(record(hum, RATE, v)), WAV_RATE)))).map((n) => n.midi), want, v);
});
test('Speech takes steady noise down and leaves the voice, and one knock changes little', () => {
  let s = 9; const noise = () => (s = s * 16807 % 2147483647) / 1073741823.5 - 1, voice = Float32Array.from({ length: RATE * 3 }, (_, i) => ((i / RATE) % 1 < 0.6 ? 0.3 * Math.sin(2 * Math.PI * 500 * i / RATE) : 0) + 0.02 * noise());
  const loudness = (l, from, to) => { const p = l.slice(from * LEVEL_RATE, to * LEVEL_RATE); return Math.sqrt(p.reduce((a, x) => a + (x - 7.5) ** 2, 0) / p.length); }, l = record(voice, RATE, 'speech');
  assert.ok(loudness(l, 1.1, 1.5) > 2 * loudness(l, 1.75, 1.95), 'the gaps are much quieter');
  const knock = voice.slice(); knock[RATE] = 1; knock[RATE + 1] = -1; assert.ok(loudness(record(knock, RATE, 'singing'), 1.1, 1.5) > 0.8 * loudness(record(voice, RATE, 'singing'), 1.1, 1.5));
});
