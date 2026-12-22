// Plays a song as the Two Voices cartridge does, and turns it into sound.
import { bassLine, melody } from './song.js';
import { MIX, Channel } from './tia.js';
import { events, tune } from './tuning.js';

export const FPS = 3579545 / 228 / 262, SAMPLES = 524, WAV_RATE = 31400;   // two samples a line, 262 lines
const START = [12, 11], FLOOR = [7, 8], TAIL = 45;                         // from two-voices/src/logic.asm

export function compile(song) {
  const fit = tune(melody(song), bassLine(song), song.transpose), lines = [events(fit.melody, song.tempo), events(fit.bass, song.tempo)];
  return { song, fit, lines, frames: lines[0].reduce((s, e) => s + e.frames, 0) };
}

// The six sound registers for every frame, by the cartridge's rules: a note starts loud, loses
// one step of volume every four frames down to a floor, and is silent for its last two frames.
// phase: the cartridge fades on every fourth TV frame, whichever of the four a note starts on.
export function registers({ lines, frames }, phase = 0) {
  const regs = new Uint8Array((frames + TAIL) * 6);
  lines.forEach((list, ch) => {
    let f = 0, c = 0, p = 0;
    for (const { frames: size, tone } of list) {
      let volume = tone ? START[ch] : 0; if (tone) { c = tone.c; p = tone.f; }
      for (let left = size; left > 0; left--, f++) {
        if (left < size && f % 4 === phase && volume > FLOOR[ch]) volume--;
        const r = f * 6 + ch * 3; regs[r] = c; regs[r + 1] = p; regs[r + 2] = left > 2 ? volume : 0;
      }
    }
    for (; f < frames + TAIL; f++) { regs[f * 6 + ch * 3] = c; regs[f * 6 + ch * 3 + 1] = p; }
  });
  return regs;
}

export function sound(regs) {
  const frames = regs.length / 6, out = new Float32Array(frames * SAMPLES), a = new Channel(), b = new Channel(); let w = 0, y = 0, was = 0;
  for (let f = 0; f < frames; f++) {
    [a.audc, a.audf, a.audv, b.audc, b.audf, b.audv] = regs.subarray(f * 6, f * 6 + 6);
    for (let s = 0; s < SAMPLES; s++) { a.phase0(); b.phase0(); const x = MIX[a.phase1() + b.phase1()]; y = 0.999 * (y + x - was); was = x; out[w++] = y * 0.9; }
  }
  return out;
}
