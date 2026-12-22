// Finds the notes in a recording of one voice, a whistle or one instrument.
export const RATE = 16000;
const HOP = 160, WINDOW = 512, LONGEST = 228;       // 10 ms steps; down to 70 Hz

// Any sample rate to another, 16 kHz unless asked, after a windowed-sinc low-pass filter.
export function resample(pcm, rate, to = RATE) {
  if (rate === to) return pcm;
  const step = rate / to, cut = Math.min(1, 1 / step) * 0.92, reach = Math.ceil(12 / cut), FINE = 256, out = new Float32Array(Math.floor(pcm.length / step));
  const half = Float32Array.from({ length: (reach + 1) * FINE + 1 }, (_, i) => { const x = i / FINE; return (x === 0 ? cut : Math.sin(Math.PI * cut * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos(Math.PI * x / (reach + 1))); });
  for (let i = 0; i < out.length; i++) {
    const at = i * step, to = Math.min(pcm.length - 1, Math.floor(at + reach)); let sum = 0;
    for (let j = Math.max(0, Math.ceil(at - reach)); j <= to; j++) sum += half[Math.round(Math.abs(j - at) * FINE)] * pcm[j];
    out[i] = sum;
  }
  return out;
}

// Turns a quiet recording up, by at most 300 times. Judged by its louder stretches, so one
// knock on the microphone does not count.
export function level(pcm) {
  const loud = []; for (let at = 0; at + HOP <= pcm.length; at += HOP) { let s = 0; for (let j = 0; j < HOP; j++) s += pcm[at + j] ** 2; loud.push(Math.sqrt(s / HOP)); }
  const usual = loud.sort((a, b) => a - b)[Math.floor(loud.length * 0.9)] || 0, gain = usual ? Math.min(300, 0.1 / usual) : 1;
  return gain > 1 ? pcm.map((x) => x * gain) : pcm;
}

// The pitch of each 10 ms step, by the YIN method (de Cheveigné and Kawahara, 2002):
// how far the sound must slide along itself before it matches. 0 where there is no clear pitch.
export async function trackPitch(pcm, tell = () => {}) {
  const steps = Math.max(0, Math.floor((pcm.length - WINDOW - LONGEST - 2) / HOP)), pitch = new Float32Array(steps), loud = new Float32Array(steps);
  const diff = new Float64Array(LONGEST + 2);
  for (let f = 0; f < steps; f++) {
    if (f % 250 === 249) { tell(f / steps); await new Promise((r) => setTimeout(r)); }
    const at = f * HOP; let power = 0;
    for (let j = 0; j < WINDOW; j++) power += pcm[at + j] ** 2;
    loud[f] = Math.sqrt(power / WINDOW); if (loud[f] < 0.0008) continue;
    let sum = 0, found = 0; diff[0] = 1;
    for (let lag = 1; lag <= LONGEST + 1; lag++) {
      let s = 0; for (let j = 0; j < WINDOW; j++) { const x = pcm[at + j] - pcm[at + j + lag]; s += x * x; }
      sum += s; diff[lag] = sum ? s * lag / sum : 1;
    }
    for (let lag = 4; lag <= LONGEST; lag++) if (diff[lag] < 0.15) { while (lag < LONGEST && diff[lag + 1] < diff[lag]) lag++; found = lag; break; }
    if (!found) { let best = 4; for (let lag = 5; lag <= LONGEST; lag++) if (diff[lag] < diff[best]) best = lag; if (diff[best] < 0.3) found = best; }
    if (!found) continue;
    const between = (lag) => { const a = diff[lag - 1], b = diff[lag], c = diff[lag + 1], k = a - 2 * b + c; return k > 0 ? lag + Math.max(-0.5, Math.min(0.5, (a - c) / (2 * k))) : lag; };
    let exact = between(found);
    // Short waves (whistling) are only a few samples long: measure across several of them
    for (let k = 2; k * exact < LONGEST - 1 && k <= 12; k++) { const near = Math.round(k * exact); let m = near; for (const q of [near - 1, near + 1]) if (diff[q] < diff[m]) m = q; if (diff[m] > 0.3) break; exact = between(m) / k; }
    pitch[f] = RATE / exact;
  }
  return { pitch, loud };
}

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

// Pitches to notes: [{ start, end, midi }] in seconds. The singer's own tuning is measured
// first, so someone singing a little flat all the way through still gets the right notes.
export function findNotes({ pitch, loud }) {
  const n = pitch.length, sec = HOP / RATE, sorted = [...loud].sort((a, b) => a - b), floor = Math.max(0.002, (sorted[Math.floor(n * 0.95)] || 0) * 0.08);
  const semis = Array.from(pitch, (hz, i) => (hz && loud[i] > floor ? 69 + 12 * Math.log2(hz / 440) : null));
  const voiced = semis.filter((s) => s !== null); if (voiced.length < 8) return [];
  let x = 0, y = 0; for (const s of voiced) { x += Math.cos(2 * Math.PI * s); y += Math.sin(2 * Math.PI * s); }
  const off = Math.atan2(y, x) / (2 * Math.PI);
  const low = Math.floor(Math.min(...voiced.map((s) => s - off))) - 1, high = Math.ceil(Math.max(...voiced.map((s) => s - off))) + 1, count = high - low + 2;
  // The steadiest path through the pitches: staying on a note is free and changing costs, so
  // vibrato and slides do not turn into runs of tiny notes. State 0 is silence.
  const CHANGE = 5, from = []; let cost = new Float64Array(count);
  for (let f = 0; f < n; f++) {
    let best = 0; for (let s = 1; s < count; s++) if (cost[s] < cost[best]) best = s;
    const next = new Float64Array(count), back = new Int16Array(count);
    for (let s = 0; s < count; s++) {
      const change = cost[best] + CHANGE, stay = cost[s] <= change;
      const miss = s === 0 ? (semis[f] === null ? 0 : 1.2) : semis[f] === null ? 0.7 : Math.min(2.5, 2 * Math.abs(semis[f] - off - (low + s - 1)));
      next[s] = (stay ? cost[s] : change) + miss; back[s] = stay ? s : best;
    }
    from.push(back); cost = next;
  }
  const path = new Int16Array(n); let s = cost.indexOf(Math.min(...cost)); for (let f = n - 1; f >= 0; f--) { path[f] = s; s = from[f][s]; }
  let notes = [];
  for (let f = 0; f < n;) { let e = f; while (e < n && path[e] === path[f]) e++; if (path[f]) notes.push({ a: f, b: e, midi: low + path[f] - 1 }); f = e; }
  // The same note sung twice ("da da") has a dip in loudness between
  const soft = loud.map((_, i) => { let t = 0, k = 0; for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 1); j++, k++) t += loud[j]; return t / k; });
  notes = notes.flatMap((m) => {
    const cuts = []; let start = m.a;
    for (let i = m.a + 7; i < m.b - 7; i++) {
      if (soft[i] > soft[i - 1] || soft[i] > soft[i + 1] || i - start < 7) continue;
      const before = Math.max(...soft.slice(Math.max(start, i - 20), i)), after = Math.max(...soft.slice(i + 1, Math.min(m.b, i + 20)));
      const struck = Math.max(...soft.slice(i + 1, i + 6)) > 1.8 * soft[i];                    // a string plucked again
      if (soft[i] < 0.5 * Math.min(before, after) || struck) { cuts.push(i); start = i; }
    }
    return [m.a, ...cuts].map((a, i) => ({ a, b: cuts[i] ?? m.b, midi: m.midi }));
  });
  // Scraps shorter than 70 ms are the slide into the next note, or a cough
  const out = [];
  for (const m of notes) {
    if (m.b - m.a < 7) { const last = out.at(-1); if (last && last.b === m.a) last.b = m.b; continue; }
    out.push({ ...m });
  }
  return out.map((m) => ({ start: m.a * sec, end: m.b * sec, midi: m.midi }));
}

// Seconds to sixteenths. A singer has no metronome, so the beat may drift: first find the
// speed that best explains the gaps between notes, then follow it from note to note.
export function findBeat(notes) {
  if (notes.length < 2) return { bpm: 100, notes: notes.map((n) => ({ ...n, at: 0, len: 8 })) };
  let best = null;
  for (let beat = 0.32; beat < 1.15; beat *= 1.012) {
    let s = 0, all = 0;
    for (let i = 0; i < notes.length; i++) for (let j = i + 1; j < notes.length; j++) {
      const gap = notes[j].start - notes[i].start; if (gap > 4) break;
      const turn = 2 * Math.PI * gap / beat; s += 0.5 * Math.cos(turn) + Math.cos(2 * turn) + 0.35 * Math.cos(4 * turn); all++;
    }
    const score = (all ? s / all : 0) - 0.35 * Math.log2(beat / 0.58) ** 2;
    if (!best || score > best.score) best = { score, beat };
  }
  const LEVELS = 17, unit = (d) => best.beat / 4 * (1 + (d - 8) * 0.015), landing = [0, 0.9, 0.25, 0.9];
  let row = []; const rows = [];
  for (let d = 0; d < LEVELS; d++) for (let p = 0; p < 4; p++) row.push({ cost: 0.05 * Math.abs(d - 8) + landing[p], u: 0, back: -1 });
  rows.push(row);
  for (let i = 1; i < notes.length; i++) {
    const gap = notes[i].start - notes[i - 1].start, next = Array.from({ length: LEVELS * 4 }, () => ({ cost: Infinity, u: 0, back: -1 }));
    for (let d = 0; d < LEVELS; d++) {
      const real = gap / unit(d);
      for (let u = Math.max(1, Math.floor(real) - 1); u <= Math.ceil(real) + 1; u++) {
        const miss = ((real - u) / (0.4 + 0.05 * u)) ** 2;
        for (let was = Math.max(0, d - 2); was <= Math.min(LEVELS - 1, d + 2); was++) for (let p = 0; p < 4; p++) {
          const q = (p + u) % 4, c = row[was * 4 + p].cost + miss + 0.15 * Math.abs(d - was) + landing[q], cell = next[d * 4 + q];
          if (c < cell.cost) { cell.cost = c; cell.u = u; cell.back = was * 4 + p; }
        }
      }
    }
    rows.push(next); row = next;
  }
  let at = row.reduce((b, c, i) => (c.cost < row[b].cost ? i : b), 0); const units = [], sizes = [];
  for (let i = rows.length - 1; i >= 0; i--) { units[i] = rows[i][at].u; sizes[i] = unit(at >> 2); if (i) at = rows[i][at].back; }
  let now = at % 4; const out = notes.map((n, i) => { now += units[i]; return { ...n, at: now, len: Math.max(1, Math.round((n.end - n.start) / sizes[i])) }; });
  return { bpm: 60 / (4 * median(sizes)), notes: out };
}

// Guesses three or four beats to a bar, and where the first bar line falls, from where the
// long notes are. Returns the time and the units before the first bar line at or after 0.
export function findBars(notes) {
  const all = notes.reduce((s, n) => s + n.len, 0) || 1; let best = null;
  for (const [time, full] of [['4/4', 16], ['3/4', 12]]) for (let first = 0; first < full; first += 4) {
    let s = 0; for (const n of notes) { const p = (n.at - first + full * 99) % full; if (p === 0) s += n.len; else if (p === 8 && full === 16) s += n.len * 0.4; }
    const end = ((notes.at(-1)?.at ?? 0) - first + full * 99) % full, score = s / all * (full === 16 ? 3 : 2.55) + (end === 0 ? 0.25 : end === 8 && full === 16 ? 0.2 : 0) + (first === 0 ? 0.12 : 0);
    if (!best || score > best.score + 1e-9) best = { score, time, first };
  }
  return best;
}
