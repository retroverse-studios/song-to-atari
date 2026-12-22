// Making the song and its sound.
import assert from 'node:assert/strict';
import test from 'node:test';
import { findKey } from '../src/core/harmony.js';
import { compile, sound } from '../src/core/play.js';
import { makeSong, melody, plainTime, songFile, titleLines } from '../src/core/song.js';
import { ODE } from './voices.mjs';

const units = (list, from = 0) => { let at = from; const out = []; for (const [midi, b] of list) { if (midi !== null) out.push({ id: out.length, at, len: b * 4, midi }); at += b * 4; } return out; };

test('each kind of tone sounds at the pitch the tuning search counts on', () => {
  for (const [c, divide] of [[4, 2], [12, 6], [6, 31]]) for (const f of [3, 14, 31]) {
    const regs = new Uint8Array(60 * 6); for (let k = 0; k < 60; k++) regs.set([c, f, 12], k * 6);
    const pcm = sound(regs), period = divide * (f + 1); let miss = 0; for (let k = 9000; k < 29000; k++) miss = Math.max(miss, Math.abs(pcm[k] - pcm[k + period]));
    assert.ok(miss < 0.01, `tone ${c}, pitch ${f}`); let half = 0; for (let k = 9000; k < 29000; k++) half = Math.max(half, Math.abs(pcm[k] - pcm[k + (period >> 1)])); assert.ok(half > 0.1);
  }
});

test('the bass follows a bass part, and suits a tune without one', () => {
  const ode = makeSong({ notes: units(ODE) }); assert.equal(findKey(units(ODE)).root, 0);
  assert.equal(ode.chords.at(-1).at(-1).pc, 0); assert.equal(ode.chords[0][0].pc, 0); assert.ok(ode.chords.some((c) => c.some((x) => x.pc === 7)));
  const given = makeSong({ notes: units(ODE), bass: [{ at: 0, len: 16, midi: 36 }, { at: 16, len: 8, midi: 41 }, { at: 24, len: 8, midi: 43 }, { at: 32, len: 96, midi: 45 }] });
  assert.deepEqual(given.chords.map((c) => c.map((x) => x.pc)), [[0], [5, 7], [9], [9], [9], [9], [9], [9]]);
});
test('a piece of the tune, and the limit of 255 notes', () => {
  const long = Array.from({ length: 400 }, (_, id) => ({ id, at: id * 4, len: 4, midi: 60 + id % 5 })), s = makeSong({ notes: long });
  assert.ok(s.cut); assert.equal(melody(s).length, 252); assert.equal(s.total, 100);
  const some = makeSong({ notes: long, fromBar: 3, bars: 2 }); assert.deepEqual(melody(some).map((n) => n[2]), [8, 9, 10, 11, 12, 13, 14, 15]); assert.equal(some.cut, false);
});
test('speed is as asked, as near as whole frames allow', () => { for (const bpm of [60, 80, 100, 120, 160]) { const got = 3595 / makeSong({ notes: units(ODE), bpm }).tempo; assert.ok(Math.abs(got / bpm - 1) < 0.05, `${bpm} gives ${got}`); } });
test('time signatures and titles', () => {
  assert.deepEqual([[2, 2], [12, 8], [9, 8], [3, 4], [5, 4], [6, 4], [4, 16]].map(([num, den]) => plainTime({ num, den })), ['4/4', '6/8', '3/8', '3/4', '5/4', '3/4', '4/4']);
  assert.deepEqual(titleLines('Für Élise: a_tune (v2)'), ['FUR ELISE A', 'TUNE V2']); assert.deepEqual(titleLines('***'), ['MY TUNE']);
});
test('a chosen key is kept, and moves as little as the range allows', () => {
  const song = (transpose) => makeSong({ notes: units(ODE), transpose }), free = compile(song(null)).fit;
  for (const k of [0, 1, 6, -5]) { const { song: s, fit } = compile(song(k)); assert.equal(s.transpose, k); assert.equal(fit.key, k); assert.ok(fit.cost >= free.cost); assert.match(songFile(s), new RegExp(`^transpose: ${k > 0 ? '\\+' : ''}${k}$`, 'm')); }
  assert.doesNotMatch(songFile(song(null)), /transpose/);
  assert.equal(makeSong({ notes: units(ODE.map(([m, b]) => [m + 17, b])), transpose: 6 }).transpose, -6, 'too high six up, so six down');
  assert.throws(() => makeSong({ notes: units([[51, 1], [85, 1]]), transpose: 6 }), /too wide a range/);
});
test('the other note is on the other side, and nothing else changes', () => {
  const near = compile(makeSong({ notes: units(ODE) })).fit, first = near.melody[0], { lean } = first.other;
  const notes = units(ODE).map((n) => (n.midi === 64 ? { ...n, lean } : n)), c = compile(makeSong({ notes })), { fit } = c;
  assert.deepEqual([fit.key, fit.shift, fit.octave], [near.key, near.shift, near.octave]); assert.ok(first.err * first.other.err < 0, 'one flat, one sharp');
  fit.melody.forEach((n, i) => { const was = near.melody[i]; if (ODE[i][0] === 64) { assert.equal(n.tone, was.other.tone); assert.equal(n.other.tone, was.tone); } else assert.equal(n.tone, was.tone); });
  assert.ok(fit.average > near.average); assert.equal(songFile(c.song).match(/E4[qh.]+[+-]/g).length, ODE.filter(([m]) => m === 64).length);
});
