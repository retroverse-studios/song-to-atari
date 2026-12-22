// Finding the beat and the bars in a recording.
import assert from 'node:assert/strict';
import test from 'node:test';
import { findBars, findBeat, findNotes, resample, trackPitch } from '../src/core/hum.js';
import { AMAZING, ODE, RATE, sing, timed } from './voices.mjs';

const hear = async (pcm, rate = RATE) => findNotes(await trackPitch(resample(pcm, rate)));
const intervals = (l) => l.map((n) => n.midi - l[0].midi);
async function check(tune, singer, timing) {
  const want = timed(tune, timing), got = await hear(sing(want, singer));
  assert.deepEqual(intervals(got), intervals(want), 'the notes');
  const beat = findBeat(got), size = 16 / 4;
  assert.deepEqual(beat.notes.map((n) => n.at - beat.notes[0].at), want.map((n) => (n.at - want[0].at) * size), 'the rhythm');
  assert.ok(Math.abs(beat.bpm / (timing?.bpm ?? 100) - 1) < 0.12, `the speed, ${beat.bpm}`); return beat;
}
test('a singer who speeds up and is loose with time', () => check(ODE, {}, { bpm: 92, drift: 0.08, loose: 0.025 }));
test('slow and quick singers', async () => { await check(ODE, {}, { bpm: 76 }); await check(ODE, {}, { bpm: 132 }); });
test('a waltz with a pickup', async () => { const b = await check(AMAZING, {}, { bpm: 90 }), m = findBars(b.notes); assert.equal(m.time, '3/4'); assert.equal((b.notes[1].at - m.first) % 12, 0); });
test('four beats to a bar', async () => { const b = await check(ODE, {}), m = findBars(b.notes); assert.equal(m.time, '4/4'); assert.equal((b.notes[0].at - m.first) % 16, 0); });
