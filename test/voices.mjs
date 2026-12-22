// Made-up singers and MIDI files for the tests.
export const RATE = 44100;

// Notes [{ start, end, midi }] in seconds, as a voice, a whistle or a plucked string.
export function sing(notes, { kind = 'voice', flat = 0, vibrato = 0.25, breath = 0.004, seed = 1 } = {}) {
  let r = seed; const noise = () => { r = (r * 16807) % 2147483647; return r / 1073741823.5 - 1; };
  const out = new Float32Array(Math.ceil((notes.at(-1).end + 0.4) * RATE)); let phase = 0, before = null;
  for (const n of notes) {
    const a = Math.floor(n.start * RATE), b = Math.floor(n.end * RATE), slide = before && n.start - before.end < 0.05 ? before.midi : n.midi - (kind === 'voice' ? 1 : 0);
    for (let i = a; i < b; i++) {
      const t = (i - a) / RATE, left = (b - i) / RATE; let midi = n.midi - flat;
      if (kind !== 'string') { midi += (slide - n.midi) * Math.exp(-t / 0.018); midi += vibrato * Math.min(1, t / 0.3) * Math.sin(2 * Math.PI * 5.5 * t); }
      const hz = 440 * 2 ** ((midi - 69) / 12); phase += 2 * Math.PI * hz / RATE;
      const shape = kind === 'string' ? Math.exp(-t * 3) * Math.min(1, t / 0.004) * Math.min(1, left / 0.01) : Math.min(1, t / 0.04) * Math.min(1, left / 0.05);
      // a voice has strong overtones, often louder than the note itself; a whistle has almost none
      const x = kind === 'whistle' ? Math.sin(phase) + 0.03 * Math.sin(2 * phase) : kind === 'string' ? Math.sin(phase) + 0.6 * Math.sin(2 * phase) + 0.4 * Math.sin(3 * phase) + 0.2 * Math.sin(4 * phase) : 0.6 * Math.sin(phase) + Math.sin(2 * phase) + 0.5 * Math.sin(3 * phase) + 0.3 * Math.sin(5 * phase);
      out[i] += 0.2 * shape * x;
    }
    before = n;
  }
  for (let i = 0; i < out.length; i++) out[i] += breath * noise(); return out;
}

// [[midi, beats], ...] to seconds. drift: how much the singer speeds up by the end.
export function timed(tune, { bpm = 100, gap = 0.08, drift = 0, loose = 0, seed = 7 } = {}) {
  let r = seed; const wobble = () => { r = (r * 16807) % 2147483647; return (r / 1073741823.5 - 1) * loose; };
  const all = tune.reduce((s, [, b]) => s + b, 0); let t = 0.3, beats = 0; const out = [];
  for (const [midi, b] of tune) { const size = b * 60 / (bpm * (1 + drift * beats / all)); if (midi !== null) out.push({ start: t + wobble(), end: t + size - gap, midi, beats: b, at: beats }); t += size; beats += b; }
  return out;
}

export const ODE = [[64, 1], [64, 1], [65, 1], [67, 1], [67, 1], [65, 1], [64, 1], [62, 1], [60, 1], [60, 1], [62, 1], [64, 1], [64, 1.5], [62, 0.5], [62, 2], [64, 1], [64, 1], [65, 1], [67, 1], [67, 1], [65, 1], [64, 1], [62, 1], [60, 1], [60, 1], [62, 1], [64, 1], [62, 1.5], [60, 0.5], [60, 2]];
export const AMAZING = [[55, 1], [60, 2], [64, 0.5], [60, 0.5], [64, 2], [62, 1], [60, 2], [57, 1], [55, 2], [55, 1], [60, 2], [64, 0.5], [60, 0.5], [64, 2], [62, 1], [67, 5]];

export function midiFile({ tracks, bpm = 120, time = [4, 2], ppq = 480, running = false }) {
  const count = (v) => { const b = [v & 127]; while ((v >>= 7)) b.unshift(v & 127 | 128); return b; }, word = (n) => [n >> 24 & 255, n >> 16 & 255, n >> 8 & 255, n & 255], text = (s) => [...s].map((c) => c.charCodeAt(0));
  const chunk = (events) => { let last = 0, status = -1; const body = []; for (const [at, ...e] of events.sort((a, b) => a[0] - b[0])) { body.push(...count(at - last)); last = at; if (running && e[0] === status) body.push(...e.slice(1)); else body.push(...e); status = e[0] < 0xf0 ? e[0] : -1; } body.push(0, 0xff, 0x2f, 0); return [...text('MTrk'), ...word(body.length), ...body]; };
  const us = Math.round(6e7 / bpm), out = [chunk([[0, 0xff, 0x51, 3, us >> 16, us >> 8 & 255, us & 255], [0, 0xff, 0x58, 4, time[0], time[1], 24, 8]])];
  for (const { name = '', channel = 0, program = 0, notes } of tracks) {
    const e = [[0, 0xff, 3, name.length, ...text(name)], [0, 0xc0 | channel, program]];
    for (const [midi, at, len] of notes) { e.push([Math.round((at + len) * ppq), 0x90 | channel, midi, 0]); } for (const [midi, at] of notes) e.push([Math.round(at * ppq), 0x90 | channel, midi, 90]);
    out.push(chunk(e));
  }
  return new Uint8Array([...text('MThd'), ...word(6), 0, 1, out.length >> 8, out.length & 255, ppq >> 8, ppq & 255, ...out.flat()]);
}
export const placed = (tune, from = 0, step = 0) => { let at = from; const out = []; for (const [m, b] of tune) { if (m !== null) out.push([m + step, at, b * 0.9]); at += b; } return out; };
