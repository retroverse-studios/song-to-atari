// Fits a tune and its bass to the notes the console can play. A port of the tuning search in
// two-voices/tools/songc.py (tone_list, nearest, optimise, to_events), which make test runs
// side by side with this. The search tries every key, a small shift of the whole song and the
// bass's octave, and keeps the version that sounds most in tune.
const CLOCK = 3579545 / 114, DIVIDE = { 4: 2, 12: 6, 6: 31, 1: 15 };
const LEAD = [4, 12], BASS = [6, 12], LEAD_HZ = [150, 1200], BASS_HZ = [50, 270];

const tones = (modes) => modes.flatMap((c) => Array.from({ length: 32 }, (_, f) => ({ cents: 1200 * Math.log2(CLOCK / (DIVIDE[c] * (f + 1))), c, f }))).sort((a, b) => a.cents - b.cents || a.c - b.c || a.f - b.f);
const lead = tones(LEAD), deep = tones(BASS);
export const KEYS = [0, 1, 2, 3, 4, 5, 6, -5, -4, -3, -2, -1];     // a key, as semitones from the one the tune came in
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12), cents = (midi) => 1200 * Math.log2(hz(midi));

const place = (list, want) => { let lo = 0, hi = list.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].cents < want) lo = mid + 1; else hi = mid; } return lo; };
function nearest(list, want) {
  const lo = place(list, want);
  let best = null; for (const j of [lo - 1, lo]) if (list[j]) { const err = list[j].cents - want; if (!best || Math.abs(err) < Math.abs(best.err)) best = { err, tone: list[j] }; }
  return best;
}

// The console's notes just below ('-') and just above ('+') a pitch. The nearest is one of
// them; a mark on a note asks for the one on that side instead.
function choose(list, want, mark) {
  const near = nearest(list, want), lo = place(list, want), sides = [['-', list[lo - 1]], ['+', list[lo]]].filter(([, tone]) => tone).map(([lean, tone]) => ({ lean, tone, err: tone.cents - want }));
  const got = sides.find((s) => s.lean === mark) ?? sides.find((s) => s.tone === near.tone);
  return { ...got, other: sides.find((s) => s !== got) ?? null };
}

const inside = (list, move, [a, b]) => list.every((p) => hz(p + move) >= a && hz(p + move) <= b);
// How far to move a tune to put it in a key: by as little as the console's range allows. null if it cannot
export function reach(melody, key) {
  const list = melody.map(([p]) => p).filter((p) => p !== null);
  return [key, key - 12, key + 12].filter((k) => Math.abs(k) <= 12).sort((a, b) => Math.abs(a) - Math.abs(b)).find((k) => inside(list, k, LEAD_HZ)) ?? null;
}

// transpose fixes the key; null searches for the best. The search takes no notice of marks,
// so choosing the other note for one pitch never changes the rest of the song.
export function tune(melody, bass, transpose = null) {
  const pitches = (seq) => seq.map(([p]) => p).filter((p) => p !== null), high = pitches(melody), low = pitches(bass);
  // Sums with the rounding error carried along, as Python's sum() does, so that two tunings
  // which are exactly as good as each other are settled the same way here as there
  const off = (list, set, move, shift) => {
    const known = new Map(); let sum = 0, lost = 0, most = 0;
    for (const p of list) { let e = known.get(p); if (e === undefined) known.set(p, e = Math.abs(nearest(set, cents(p + move) + shift).err)); const t = sum + e; lost += Math.abs(sum) >= Math.abs(e) ? sum - t + e : e - t + sum; sum = t; most = Math.max(most, e); }
    return [list.length ? (sum + lost) / list.length : 0, most];
  };
  let best = null;
  for (const key of transpose === null ? Array.from({ length: 25 }, (_, i) => i - 12) : [transpose]) {
    if (!inside(high, key, LEAD_HZ)) continue;
    for (const octave of [-12, 0, 12]) {
      if (!inside(low, key + octave, BASS_HZ)) continue;
      for (let shift = -50; shift <= 50; shift += 2) {
        const [am, mm] = off(high, lead, key, shift), [ab, mb] = off(low, deep, key + octave, shift);
        const cost = 2 * am + ab + 0.6 * mm + 0.2 * mb + 10 * Math.max(0, mm - 50);
        if (!best || cost < best.cost) best = { cost, key, octave, shift, average: am, worst: mm, bassAverage: ab, bassWorst: mb };
      }
    }
  }
  if (!best) throw new Error('This tune covers too wide a range for the console.');
  const give = (seq, set, move) => seq.map(([p, units, id, mark]) => (p === null ? { tone: null, units } : { units, id, ...choose(set, cents(p + move) + best.shift, mark) }));
  const line = give(melody, lead, best.key);
  if (melody.some((n) => n[3])) { const errs = line.filter((n) => n.tone).map((n) => Math.abs(n.err)); best.average = errs.reduce((a, b) => a + b, 0) / errs.length; best.worst = Math.max(...errs); }
  return { ...best, melody: line, bass: give(bass, deep, best.key + best.octave) };
}

// Sixteenths to TV frames: [{ frames, tone }]. Rests next to each other join, and a rest
// longer than 255 frames splits, since the cartridge stores a length in one byte.
export function events(seq, tempo) {
  const joined = [], out = [];
  for (const { tone, units } of seq) { const frames = units * tempo / 4; if (!Number.isInteger(frames)) throw new Error('The speed does not give whole frames.'); if (tone === null && joined.at(-1)?.tone === null) joined.at(-1).frames += frames; else joined.push({ frames, tone }); }
  for (let { frames, tone } of joined) { while (frames > 255) { if (tone) throw new Error('A note is too long.'); out.push({ frames: 255, tone: null }); frames -= 255; } out.push({ frames, tone }); }
  return out;
}
