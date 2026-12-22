// A tune in sixteenths to a Two Voices song: bars, chords and tempo that Two Voices' compiler
// (two-voices/tools/songc.py) accepts. The song file and what the page plays both come from
// the song made here, so they cannot differ.
import { rootsFromBass, rootsFromTune } from './harmony.js';
import { reach } from './tuning.js';

export const TIMES = ['4/4', '3/4', '2/4', '6/8'];
export const MOST_NOTES = 255;
export const LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const LENGTHS = [[24, 'w.'], [16, 'w'], [12, 'h.'], [8, 'h'], [6, 'q.'], [4, 'q'], [3, 'e.'], [2, 'e'], [1, 's']];
const single = (u) => LENGTHS.some(([n]) => n === u);
export const noteName = (midi) => LETTERS[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);

export function bar(time) { const [num, den] = time.split('/').map(Number), beat = den === 8 ? 2 : 4; return { full: num * beat, beat }; }

// A MIDI file's time signature to one the song format takes. Bar lines are only a way of
// writing the tune down, so a long bar can become two or three short ones.
export function plainTime({ num, den }) {
  if (den === 8) return num % 6 === 0 ? '6/8' : num % 3 === 0 ? '3/8' : '4/4';
  if (den === 2 || den === 1) return num === 3 ? '3/4' : '4/4';
  return num % 4 === 0 ? '4/4' : num === 6 ? '3/4' : den === 4 && num >= 2 && num <= 7 ? `${num}/4` : '4/4';
}

// Snaps notes to a grid, keeps one at a time, and closes the tiny gaps between them.
export function snap(notes, grid) {
  const out = [];
  for (const n of [...notes].sort((a, b) => a.at - b.at)) {
    const at = Math.round(n.at / grid) * grid, m = { ...n, at, len: Math.max(grid, Math.round((n.at + n.len) / grid) * grid - at) }, last = out.at(-1);
    if (last && last.at === at) { if (n.len > last.was) out[out.length - 1] = { ...m, was: n.len }; continue; }   // a grace note
    out.push({ ...m, was: n.len });
  }
  out.forEach((n, i) => { const next = out[i + 1]; if (next) { const room = next.at - n.at; n.len = room - n.len <= Math.min(2, n.len) ? room : Math.min(n.len, room); } delete n.was; });
  return out;
}

export function bestGrid(notes) {
  const off = notes.map((n) => Math.abs(n.at / 2 - Math.round(n.at / 2))), taken = new Set(notes.map((n) => Math.round(n.at / 2)));
  return off.filter((x) => x > 0.26).length <= notes.length * 0.03 && taken.size >= notes.length * 0.97 ? 2 : 1;
}

// Moves the tune by octaves to where the console has notes to play it, and folds in any note
// that still falls outside (the console's tune range is about three octaves).
function fit(notes) {
  const LOW = 51, HIGH = 85, pitches = notes.map((n) => n.midi), low = Math.min(...pitches), high = Math.max(...pitches), sum = pitches.reduce((a, b) => a + b, 0) / pitches.length;
  let move = 0; if (low < LOW || high > HIGH) { let best = Infinity; for (let m = -96; m <= 96; m += 12) { const out = pitches.filter((p) => p + m < LOW || p + m > HIGH).length * 100 + Math.abs(sum + m - 69); if (out < best) { best = out; move = m; } } }
  return notes.map((n) => { let midi = n.midi + move; while (midi < LOW) midi += 12; while (midi > HIGH) midi -= 12; return { ...n, midi }; });
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/**
 * notes   the tune: [{ id, at, len, midi, lean }] in sixteenths, `at` counted from any bar line;
 *         lean: '+' or '-' for the console's note just above or below, not the nearest
 * bass    a bass part the same way, or null to work one out from the tune
 * time    '4/4' and so on; first: units from 0 to a bar line
 * bpm     quarter notes a minute; grid: 1 (sixteenths), 2 (eighths) or 0 to choose
 * transpose  the key, in semitones from the tune's own, or null to choose the best in tune
 * fromBar, bars   the piece of the tune to use, counting from the bar with its first note
 */
export function makeSong({ title = 'My Tune', source = '', notes, bass = null, time = '4/4', first = 0, bpm = 100, grid = 0, fromBar = 1, bars = 0, transpose = null }) {
  if (!notes.length) throw new Error('There are no notes in the tune.');
  const { full, beat } = bar(time), step = grid || bestGrid(notes); let line = snap(notes, step).map((n) => ({ ...n, at: n.at - first }));
  const barOf = (at) => Math.floor(at / full), zero = barOf(line[0].at), total = barOf(line.at(-1).at) - zero + 1;
  const begin = Math.min(Math.max(1, fromBar), total), wanted = bars > 0 ? bars : total;
  line = line.filter((n) => barOf(n.at) - zero + 1 >= begin && barOf(n.at) - zero + 1 < begin + wanted);
  if (!line.length) throw new Error('There are no notes in those bars.');
  let cut = false;
  if (line.length > MOST_NOTES) {             // stop at the end of a bar
    cut = true; const over = barOf(line[MOST_NOTES].at), kept = line.filter((n) => barOf(n.at) < over); line = kept.length ? kept : line.slice(0, MOST_NOTES);
  }
  const stop = (Math.min(barOf(line.at(-1).at), zero + begin + wanted - 2) + 1) * full; line = fit(line);

  // Speed: whole TV frames for every length, and at least four for every note
  const speed = (units) => { const s = 4 / gcd(units, 4), least = Math.ceil(16 / Math.min(...line.map((n, i) => (line[i + 1]?.at ?? n.at + 16) - n.at)) / s) * s; return Math.max(least, Math.min(Math.floor(60 / s) * s, Math.round(3595 / bpm / s) * s), s); };   // 60: a whole note must fit in 255 frames
  const written = (tempo) => {
    const longest = Math.floor(255 / (tempo / 4)), out = []; let now = line[0].at;
    const put = (midi, units, id, lean) => {        // splits at bar lines; a note may carry over one
      let left = units, tied = false;
      while (left > 0) {
        const b = barOf(now), room = (b + 1) * full - now; let use = Math.min(left, room);
        if (midi !== null && tied && !single(use)) { use = LENGTHS.find(([n]) => n < use)[0]; left = use; }   // the format carries over one plain length
        (out[b] ??= []).push({ midi, units: use, id, tied, lean }); now += use; left -= use; tied = midi !== null;
      }
    };
    line.forEach((n, i) => {
      if (n.at > now) put(null, n.at - now); const end = Math.min(n.at + n.len, line[i + 1]?.at ?? stop); put(n.midi, Math.min(end - n.at, longest), n.id, n.lean);
    });
    const list = Object.keys(out).map(Number).sort((a, b) => a - b), a = list[0], z = list.at(-1);
    return { a, bars: Array.from({ length: z - a + 1 }, (_, i) => out[a + i]) };
  };
  let tempo = speed(1), { a, bars: made } = written(tempo);

  // One root a bar, or two in a bar that divides in half
  const halves = full === 16 ? [8, 8] : time === '6/8' ? [6, 6] : [16, 12, 8, 6].includes(full) ? [full] : [Math.ceil(full / beat / 2) * beat, Math.floor(full / beat / 2) * beat];
  const stretches = [], start = line[0].at;
  made.forEach((b, i) => {
    const size = b.reduce((s, n) => s + n.units, 0), from = i === 0 ? start : (a + i) * full;
    if (size < full) { if (!i && size <= full / 2) return; const cut = size > 16 ? Math.floor(size / 2 / beat) * beat : 0; if (cut) stretches.push({ bar: i, from, to: from + cut }); stretches.push({ bar: i, from: from + cut, to: from + size }); return; }
    let at = from; for (const h of halves) { stretches.push({ bar: i, from: at, to: at + h }); at += h; }
  });
  if (!stretches.length) stretches.push({ bar: 0, from: start, to: start + made[0].reduce((s, n) => s + n.units, 0) });
  const low = bass?.map((n) => ({ ...n, at: n.at - first })) ?? [], used = low.some((n) => stretches.some((s) => n.at < s.to && n.at + n.len > s.from));
  const roots = used ? rootsFromBass(stretches, low) : rootsFromTune(stretches, line), chords = made.map(() => null);
  stretches.forEach((s, i) => { (chords[s.bar] ??= []).push({ pc: roots[i], units: s.to - s.from }); });
  const plain = [16, 12, 8, 6].includes(full);
  for (const c of chords) if (c && plain && c.length > 1 && c.every((x) => x.pc === c[0].pc)) c.splice(0, c.length, { pc: c[0].pc, units: c.reduce((s, x) => s + x.units, 0) });

  const song = { title, source, time, tempo, bars: made, chords, cut, total, fromBar: begin, start };
  // The coarsest steps the lengths allow give the closest speed
  const units = [...melody(song), ...bassLine(song)].reduce((g, [, u]) => gcd(g, u), 0), better = speed(units);
  if (better !== tempo && Math.max(...bassLine(song).map(([, u]) => u)) * better / 4 <= 255) { const again = written(better); if (JSON.stringify(again.bars) === JSON.stringify(made)) song.tempo = better; }
  song.transpose = transpose === null ? null : reach(melody(song), transpose);
  if (transpose !== null && song.transpose === null) throw new Error('This tune covers too wide a range for that key. Choose another.');
  return song;
}

// The tune as [pitch, sixteenths, id], ties joined, as songc.py's parse_melody has it.
export function melody(song) {
  const out = []; for (const b of song.bars) for (const n of b) { if (n.tied) out.at(-1)[1] += n.units; else out.push([n.midi, n.units, n.id, n.lean]); } return out;
}

// The bass as [pitch, sixteenths]: a port of songc.py's parse_chords and place_bass.
export function bassLine(song) {
  const { full, beat } = bar(song.time), out = [];
  song.chords.forEach((segs, i) => {
    const length = song.bars[i].reduce((s, n) => s + n.units, 0); if (!segs) { out.push([null, length]); return; }
    for (const { pc, units } of segs) {
      const root = 41 + ((pc - 41) % 12 + 12) % 12, fifth = root + 7 <= 55 ? root + 7 : root - 5;
      if (segs.length === 1 && i !== song.chords.length - 1 && length === full) { const one = { 16: 8, 12: beat === 4 ? 8 : 6, 8: 4, 6: 4 }[full]; out.push([root, one], [fifth, length - one]); } else out.push([root, units]);
    }
  });
  return out;
}

const lengthName = (units) => { const parts = []; for (const [n, t] of LENGTHS) while (units >= n) { parts.push(t); units -= n; } return parts.join('~'); };

// The letters Two Voices can draw, and how wide each is, for the title on the menu.
const WIDTH = { M: 5, W: 5, N: 4, I: 1, "'": 1, ',': 1, '.': 1, '!': 1, 1: 2, ' ': 1 };
export function titleLines(title) {
  const clean = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[’`]/g, "'").replace(/&/g, ' AND ').replace(/[^A-Z0-9',.!? -]/g, ' ').trim();
  const wide = (t) => [...t].reduce((s, c) => s + (WIDTH[c] ?? 3), 0) + t.length - 1, lines = [];
  for (let word of clean.split(/\s+/).filter(Boolean)) {
    while (wide(word) > 48) word = word.slice(0, -1);
    if (lines.length && wide(lines.at(-1) + ' ' + word) <= 48) lines[lines.length - 1] += ' ' + word; else if (lines.length < 3) lines.push(word); else break;
  }
  return lines.length ? lines : ['MY TUNE'];
}

const plainText = (t) => t.replace(/#/g, ' ').replace(/\s+/g, ' ').trim();
export function songFile(song) {
  const rows = (cells) => { const out = []; for (let i = 0; i < cells.length; i += 4) out.push('  ' + cells.slice(i, i + 4).join(' | ') + (i + 4 < cells.length ? ' |' : '')); return out; };
  const { beat } = bar(song.time);
  const notes = song.bars.map((b) => b.map((n) => (n.tied ? '~' : n.midi === null ? 'R' : noteName(n.midi)) + lengthName(n.units) + (n.tied ? '' : n.lean ?? '')).join(' '));
  // A length in beats. The last chord of a short bar may not be whole beats: it takes what is left
  const chords = song.chords.map((c) => (c ? c.map(({ pc, units }) => LETTERS[pc] + (c.length > 1 && units % beat === 0 ? ':' + units / beat : '')).join(' ') : '-'));
  return ['# A Two Voices song file, made with Song to Atari.', '# The format is described in two-voices/SPECIFICATION.md, section 5.', '',
    'volume: MY SONGS', '', `song: ${plainText(song.title) || 'My Tune'}`, `title: ${titleLines(song.title).join(' / ')}`, `source: ${plainText(song.source) || 'Made with Song to Atari'}`,
    `time: ${song.time}`, `tempo: ${song.tempo}`, ...(song.transpose === null ? [] : [`transpose: ${song.transpose > 0 ? '+' : ''}${song.transpose}`]), 'melody:', ...rows(notes), 'chords:', ...rows(chords), 'words: none', 'end', ''].join('\n');
}
