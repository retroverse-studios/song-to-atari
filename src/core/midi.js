// Reads a standard MIDI file into parts. Times come out in quarter notes, so the file's own
// bars and beats survive. Percussion (channel 10) is left out: it has no pitch.
export function readMidi(bytes) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o) => String.fromCharCode(...bytes.subarray(o, o + 4));
  let o = 0;
  if (bytes.length >= 20 && tag(0) === 'RIFF' && tag(8) === 'RMID') o = 20;         // a MIDI file in a RIFF wrapper
  if (bytes.length < o + 14 || tag(o) !== 'MThd') throw new Error('This is not a MIDI file.');
  const division = d.getUint16(o + 12);
  // Files timed in film frames have no beats: treat them as 120 beats a minute
  const ppq = division & 0x8000 ? (256 - (division >> 8)) * (division & 255) / 2 : division;
  if (!ppq) throw new Error('This MIDI file has no timing in it.');
  o += 8 + d.getUint32(o + 4);
  const parts = new Map(), tempos = [], times = []; let end = 0, title = '';
  for (let track = 0; o + 8 <= bytes.length; track++) {
    const size = d.getUint32(o + 4), stop = Math.min(bytes.length, o + 8 + size), isTrack = tag(o) === 'MTrk';
    let p = o + 8, now = 0, status = 0, name = ''; o = stop;
    if (!isTrack) { track--; continue; }
    const mine = new Map(), open = new Map(), program = new Array(16).fill(0);
    const count = () => { let v = 0, b; do { b = bytes[p++]; v = v * 128 + (b & 127); } while (b & 128 && p < stop); return v; };
    const close = (key) => { const list = open.get(key); if (list?.length) { const n = list.shift(); n.end = now / ppq; } };
    while (p < stop) {
      now += count(); if (p >= stop) break;
      if (bytes[p] & 128) status = bytes[p++];
      if (status === 0xff) {
        const type = bytes[p++], n = count(), at = p; p += n;
        if (type === 3) { name = new TextDecoder('latin1').decode(bytes.subarray(at, Math.min(p, stop))).replace(/[^\x20-\xff]/g, '').trim(); if (track === 0) title = name; }
        else if (type === 0x51 && n >= 3) tempos.push({ at: now / ppq, bpm: 6e7 / ((bytes[at] << 16 | bytes[at + 1] << 8 | bytes[at + 2]) || 500000) });
        else if (type === 0x58 && n >= 2) times.push({ at: now / ppq, num: bytes[at], den: 2 ** bytes[at + 1] });
        else if (type === 0x2f) break;
        status = 0; continue;
      }
      if (status === 0xf0 || status === 0xf7) { p += count(); status = 0; continue; }
      if (status < 0x80) throw new Error('This MIDI file is damaged.');
      const kind = status >> 4, channel = status & 15, a = bytes[p++], b = kind === 12 || kind === 13 ? 0 : bytes[p++];
      if (kind === 12) program[channel] = a;
      if (channel === 9 || (kind !== 8 && kind !== 9)) continue;
      const key = channel * 128 + a;
      if (kind === 9 && b) {
        if (!mine.has(channel)) mine.set(channel, { channel, program: program[channel], notes: [] });
        const n = { start: now / ppq, end: null, midi: a, vel: b }; mine.get(channel).notes.push(n);
        if (!open.has(key)) open.set(key, []); open.get(key).push(n);
      } else close(key);
    }
    end = Math.max(end, now / ppq);
    for (const [channel, part] of mine) {
      for (const n of part.notes) if (n.end === null) n.end = now / ppq;
      part.notes = part.notes.filter((n) => n.end > n.start);
      if (part.notes.length) parts.set(track * 16 + channel, { ...part, name });
    }
  }
  const list = [...parts.values()];
  if (!list.length) throw new Error('This MIDI file has no notes in it, apart from any drums.');
  const longest = (events, blank, same) => {          // the setting in force for the most beats
    const seen = []; let last = { at: 0, ...blank };
    for (const e of [...events].sort((x, y) => x.at - y.at).concat({ at: end })) {
      const old = seen.find((s) => same(s, last)); if (old) old.beats += e.at - last.at; else seen.push({ ...last, beats: e.at - last.at }); last = e;
    }
    return seen.reduce((x, y) => (y.beats > x.beats ? y : x));
  };
  const time = longest(times, { num: 4, den: 4 }, (x, y) => x.num === y.num && x.den === y.den);
  return { title, parts: list, bpm: longest(tempos, { bpm: 120 }, (x, y) => Math.abs(x.bpm - y.bpm) < 0.01).bpm, time: { num: time.num, den: time.den } };
}

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

// The top line of a part: where notes sound together, the highest. A note that starts well
// under one still sounding, or far below the part's usual height, is accompaniment.
export function topLine(notes) {
  const sorted = [...notes].sort((a, b) => a.start - b.start || b.midi - a.midi), out = [];
  for (const n of sorted) {
    const last = out.at(-1);
    if (last && n.start - last.start < 0.06) continue;                        // the same chord, a lower note
    if (last && last.end - n.start > 0.06 && n.midi < last.midi) continue;    // under a held note
    if (last && last.end > n.start) out[out.length - 1] = { ...last, end: n.start };
    out.push({ ...n });
  }
  const heights = out.map((n) => n.midi).sort((a, b) => a - b), usual = heights[heights.length >> 1];
  const chords = sorted.length > out.length * 1.15;
  return chords ? out.filter((n) => n.midi > usual - 13) : out;
}

// Guesses which part is the tune and which the bass. The visitor can choose others.
export function pickParts(parts) {
  const beats = (p) => p.notes.reduce((s, n) => s + n.end - n.start, 0);
  const most = Math.max(...parts.map(beats)), low = parts.map((p) => mean(p.notes.map((n) => n.midi)));
  const tune = parts.map((p, i) => {
    let s = 0; const line = topLine(p.notes);
    if (/melod|vocal|lead|voice|sing|tune|solo/i.test(p.name)) s += 4;
    if (/bass|drum|pad|string|chord|rhythm|accomp|harmon/i.test(p.name)) s -= 3;
    if (p.program >= 32 && p.program < 40) s -= 4;
    s += 2 * line.length / p.notes.length;                                    // one note at a time
    s += 2 * Math.min(1, beats(p) / most);
    s += low[i] < 52 ? -3 : low[i] > 90 ? -1 : (low[i] - 52) / 20;
    s += Math.min(1, new Set(p.notes.map((n) => n.midi)).size / 6);
    if (line.length < 8) s -= 2;
    return s;
  });
  const best = tune.indexOf(Math.max(...tune));
  const bass = parts.map((p, i) => {
    if (i === best) return -99;
    let s = (60 - low[i]) / 6; if (/bass/i.test(p.name)) s += 4; if (p.program >= 32 && p.program < 40) s += 4;
    return s + Math.min(1, beats(p) / most);
  });
  const deep = bass.indexOf(Math.max(...bass));
  return { tune: best, bass: bass[deep] > 1 ? deep : -1 };
}
