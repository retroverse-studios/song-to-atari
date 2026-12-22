// Plays a recording itself on the console, not notes: a level from 0 to 15 written to the
// volume every two TV lines, 131 a TV frame. Film to Atari does this for its films. Its
// clean-up for speech runs in ffmpeg; the steps here are this page's own version of it.
import { resample } from './hum.js';
import { FPS } from './play.js';
import { MIX } from './tia.js';

export const LEVEL_RATE = FPS * 131;               // about 7,850 a second

// bass: cut below this, in Hz. hiss: take steady noise down. lift: treble, in dB, above
// `from` Hz. press: how hard loud parts are held down, and how slowly they are let go, in
// seconds. top: the part of the sound that is not cut off at its peaks. squeeze: how far quiet
// moments are brought up. true: allow for the chip's uneven steps.
export const VERSIONS = {
  speech: { name: 'Speech', about: 'Film to Atari\'s settings. Little bass, a lot of treble, and quiet words brought up.', bass: 180, hiss: 12, lift: 7, from: 2200, press: 4, release: 0.08, squeeze: 0.45 },
  singing: { name: 'Singing', about: 'Keeps the body of a voice, and more of its loud and soft.', bass: 90, lift: 3, from: 2200, press: 2.5, release: 0.25, top: 0.998, squeeze: 0.3, true: true },
  band: { name: 'Band', about: 'Keeps the most bass. Loud parts are held down, so the rest can be heard.', bass: 55, lift: 4, from: 1800, press: 3, release: 0.4, top: 0.995, squeeze: 0.15, true: true },
  plain: { name: 'Plain', about: 'No clean-up at all, to compare with.', squeeze: 0, true: true },
};

// Two-pole filters, after Robert Bristow-Johnson's Audio EQ Cookbook
function filter(wave, rate, hz, lift) {
  const w = 2 * Math.PI * hz / rate, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2; let b, a;
  if (lift === undefined) { b = [(1 + c) / 2, -1 - c, (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]; }          // cut the bass
  else {                                                                                               // lift the treble
    const A = 10 ** (lift / 40), r = 2 * Math.sqrt(A) * al;
    b = [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r)]; a = [A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r];
  }
  const out = new Float32Array(wave.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < wave.length; i++) { const x = wave[i], y = (b[0] * x + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2) / a[0]; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y; }
  return out;
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let size = 2; size <= n; size *= 2) for (let k = 0; k < size / 2; k++) {
    const t = -2 * Math.PI * k / size, c = Math.cos(t), s = Math.sin(t);
    for (let i = k; i < n; i += size) { const j = i + size / 2, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; }
  }
}
// Noise that is there all the time (a fan, tape hiss) is what each pitch has left in its quietest
// moments. Pitches near that are turned down by up to `most` dB.
function quieten(wave, most) {
  const N = 256, HOP = 64, half = N / 2 + 1, floor = 10 ** (-most / 20), win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)), count = Math.ceil((wave.length + N) / HOP);
  if (count < 40) return wave;
  const loud = Array.from({ length: half }, () => new Float32Array(count)), out = new Float32Array(wave.length), gain = new Float32Array(half).fill(1);
  const look = (f) => { const re = new Float64Array(N), im = new Float64Array(N), at = f * HOP - N; for (let i = 0; i < N; i++) re[i] = (wave[at + i] || 0) * win[i]; fft(re, im); return { re, im, at }; };
  for (let f = 0; f < count; f++) { const { re, im } = look(f); for (let k = 0; k < half; k++) loud[k][f] = Math.hypot(re[k], im[k]); }
  const noise = loud.map((l) => 2 * [...l].filter((x) => x > 1e-7).sort((a, b) => a - b)[Math.floor(count * 0.1)] || 0);
  for (let f = 0; f < count; f++) {
    const { re, im, at } = look(f);
    for (let k = 0; k < half; k++) { const x = loud[k][f], want = Math.max(floor, x ? 1 - (noise[k] / x) ** 2 : floor); gain[k] += (want - gain[k]) * (want > gain[k] ? 0.8 : 0.3); re[k] *= gain[k]; im[k] *= gain[k]; if (k && k < N / 2) { re[N - k] *= gain[k]; im[N - k] *= gain[k]; } }
    for (let i = 0; i < N; i++) im[i] = -im[i]; fft(re, im);
    for (let i = 0; i < N; i++) if (at + i >= 0 && at + i < out.length) out[at + i] += re[i] / N * win[i] / 1.5;       // four windows overlap, and add up to 1.5
  }
  return out;
}

// Holds down what is louder than -24 dB by `ratio`, within 5 thousandths of a second
function press(wave, rate, ratio, release) {
  const up = Math.exp(-1 / (0.005 * rate)), down = Math.exp(-1 / (release * rate)), at = 10 ** (-24 / 20), out = new Float32Array(wave.length); let env = 0;
  for (let i = 0; i < wave.length; i++) { const x = Math.abs(wave[i]); env = x + (env - x) * (x > env ? up : down); out[i] = wave[i] * (env > at ? (env / at) ** (1 / ratio - 1) : 1); }
  return out;
}

const share = (list, part) => { const s = Float32Array.from(list).sort(); return s[Math.floor((s.length - 1) * part)] || 0; };
// To a known loudness first, so the steps after it treat a quiet microphone like a loud file
function even(wave) {
  const blocks = []; for (let i = 0; i < wave.length; i += 400) { let s = 0, n = 0; for (; n < 400 && i + n < wave.length; n++) s += wave[i + n] ** 2; blocks.push(Math.sqrt(s / n)); }
  const usual = share(blocks, 0.9), gain = usual > 1e-6 ? 0.125 / usual : 0; return wave.map((x) => x * gain);
}
// One knock on the microphone must not make everything else quiet
function clip(wave, part = 0.9995) { const top = share(wave.map(Math.abs), part) * 1.05; return top ? wave.map((x) => Math.max(-top, Math.min(top, x))) : wave; }

// Turns sound into what the console can play. From Film to Atari's src/sound.js: with no
// options it gives the same levels. `true` is this page's addition: the chip's 16 steps are
// not even, the louder ones being closer together, so it picks the level that comes out
// nearest. It also rests on level 6, the middle of what comes out, so silence is silent.
export function toLevels(wave, { squeeze = 0.45, true: real = false } = {}) {
  let loud = 0; const near = new Float32Array(wave.length), fall = Math.exp(-1 / 1200);
  for (let i = 0; i < wave.length; i++) { loud = Math.max(Math.abs(wave[i]), loud * fall); near[i] = loud; }
  const peak = near.reduce((a, b) => Math.max(a, b), 0) || 1, out = new Uint8Array(wave.length); let owed = 0;
  for (let i = 0; i < wave.length; i++) {
    const level = near[i] / peak, v = level > 0.01 ? (wave[i] / peak) * level ** -squeeze : 0;
    // What rounding got wrong is taken off the next sample, which turns the error into a faint hiss
    if (real) {
      const want = MIX[6] * (1 + v) - owed * 0.6; let got = 0; while (got < 15 && MIX[got + 1] - want < want - MIX[got]) got++;
      owed = v ? Math.max(-0.05, Math.min(0.05, MIX[got] - want)) : 0; out[i] = got;
    } else {
      const want = 7.5 + v * 7.5 - owed * 0.6, got = Math.max(0, Math.min(15, Math.round(want)));
      owed = Math.max(-1, Math.min(1, got - want)); out[i] = got;
    }
  }
  return out;
}

export function record(pcm, rate, version) {
  const v = VERSIONS[version]; let wave = even(resample(pcm, rate, LEVEL_RATE));
  if (v.bass) wave = filter(wave, LEVEL_RATE, v.bass);
  if (v.hiss) wave = quieten(wave, v.hiss);
  if (v.lift) wave = filter(wave, LEVEL_RATE, v.from, v.lift);
  if (v.press) wave = press(wave, LEVEL_RATE, v.press, v.release);
  return toLevels(clip(wave, v.top), v);
}

// Levels to sound, through the chip's own mixing curve, at WAV_RATE: each level lasts two lines
export function levelSound(levels) {
  const out = new Float32Array(levels.length * 4); let y = 0, was = MIX[levels[0] ?? 0];
  for (let i = 0; i < out.length; i++) { const x = MIX[levels[i >> 2]]; y = 0.999 * (y + x - was); was = x; out[i] = y * 0.9; }
  return out;
}
