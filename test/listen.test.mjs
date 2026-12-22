// Finding the notes: in recordings and in MIDI files.
import assert from 'node:assert/strict';
import test from 'node:test';
import { findBeat, findNotes, level, resample, trackPitch } from '../src/core/hum.js';
import { pickParts, readMidi, topLine } from '../src/core/midi.js';
import { ODE, RATE, midiFile, placed, sing, timed } from './voices.mjs';

const hear = async (pcm, rate = RATE) => findNotes(await trackPitch(level(resample(pcm, rate))));
const intervals = (l) => l.map((n) => n.midi - l[0].midi);
async function check(tune, singer, timing) {
  const want = timed(tune, timing), got = await hear(sing(want, singer));
  assert.deepEqual(intervals(got), intervals(want), 'the notes');
  const beat = findBeat(got), size = 16 / 4;
  assert.deepEqual(beat.notes.map((n) => n.at - beat.notes[0].at), want.map((n) => (n.at - want[0].at) * size), 'the rhythm');
  assert.ok(Math.abs(beat.bpm / (timing?.bpm ?? 100) - 1) < 0.12, `the speed, ${beat.bpm}`); return beat;
}
test('a hummed tune, with repeated notes, slides and vibrato', () => check(ODE, {}));
test('a low voice', () => check(ODE.map(([m, b]) => [m - 19, b]), {}));
test('a voice a third of a semitone flat', () => check(ODE, { flat: 0.34 }));
test('a hum too quiet to see on a meter, with a knock on the microphone', async () => {
  const want = timed(ODE); for (const gain of [0.01, 0.002]) { const pcm = sing(want).map((x) => x * gain); pcm.fill(0.5, 2000, 2200); assert.deepEqual(intervals(await hear(pcm)), intervals(want)); }
});
test('a whistle', () => check(ODE.map(([m, b]) => [m + 27, b]), { kind: 'whistle', vibrato: 0.15 }));
test('a plucked string', () => check(ODE, { kind: 'string' }, { gap: 0.01 }));
test('silence and noise have no notes', async () => {
  assert.deepEqual(await hear(new Float32Array(RATE)), []);
  assert.deepEqual(await hear(Float32Array.from({ length: RATE * 2 }, () => Math.random() * 0.4 - 0.2)), []);
});
test('pitches from 75 to 3000 Hz are within 12 cents', async () => {
  for (const hz of [75, 110, 220, 440, 880, 1760, 2500, 3000]) { const { pitch } = await trackPitch(resample(Float32Array.from({ length: RATE / 2 }, (_, i) => 0.3 * Math.sin(2 * Math.PI * hz * i / RATE)), RATE)); const c = 1200 * Math.log2(pitch[20] / hz); assert.ok(Math.abs(c) < 12, `${hz} Hz is ${c.toFixed(1)} cents off`); }
});

const band = (more) => midiFile({ bpm: 96, tracks: [
  { name: 'Piano', channel: 2, notes: [[60, 0, 4], [64, 0, 4], [67, 0, 4], [59, 4, 4], [62, 4, 4], [67, 4, 4]] },
  { name: 'Fingered', channel: 1, program: 33, notes: [[36, 0, 2], [43, 2, 2], [43, 4, 4]] },
  { name: 'Vocal', channel: 0, program: 73, notes: placed(ODE, 0, 12) }, { name: 'Kit', channel: 9, notes: [[36, 0, 1], [38, 1, 1]] }], ...more });
test('a MIDI file: parts, speed, and which is the tune and the bass', () => {
  for (const running of [false, true]) {
    const m = readMidi(band({ running })), pick = pickParts(m.parts);
    assert.equal(m.parts.length, 3); assert.equal(Math.round(m.bpm), 96); assert.deepEqual(m.time, { num: 4, den: 4 });
    assert.equal(m.parts[pick.tune].name, 'Vocal'); assert.equal(m.parts[pick.bass].name, 'Fingered');
    assert.deepEqual(m.parts[pick.tune].notes.map((n) => n.midi), ODE.map(([p]) => p + 12));
  }
});
test('the top line of a piano part leaves out the left hand', () => {
  const m = readMidi(midiFile({ tracks: [{ notes: [...placed(ODE, 0, 12), ...Array.from({ length: 16 }, (_, i) => [48 + (i % 3) * 4, i * 2 + 0.5, 1]), ...Array.from({ length: 16 }, (_, i) => [43, i * 2, 2])] }] }));
  assert.deepEqual(topLine(m.parts[0].notes).map((n) => n.midi), ODE.map(([p]) => p + 12));
});
test('files that are not MIDI, are cut short, or have only drums get a message', () => {
  assert.throws(() => readMidi(new TextEncoder().encode('hello there, this is not music')), /not a MIDI/);
  assert.throws(() => readMidi(midiFile({ tracks: [{ channel: 9, notes: [[36, 0, 1]] }] })), /no notes/);
  const whole = band(); for (let n = 14; n < whole.length; n += 7) { try { readMidi(whole.slice(0, n)); } catch (e) { assert.match(e.message, /MIDI/); } }
});
