// Chooses the bass: one root for each stretch of the tune, as Two Voices' song format wants.
// Notes are { at, len, midi } in sixteenths.
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];   // Krumhansl and Kessler's
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];    // key profiles (1982)

export function findKey(notes) {
  const have = new Array(12).fill(0); for (const n of notes) have[n.midi % 12] += n.len;
  const fit = (shape, root) => { const m = shape.reduce((a, b) => a + b) / 12, h = have.reduce((a, b) => a + b) / 12; let xy = 0, xx = 0, yy = 0; for (let i = 0; i < 12; i++) { const x = have[(i + root) % 12] - h, y = shape[i] - m; xy += x * y; xx += x * x; yy += y * y; } return xy / (Math.sqrt(xx * yy) || 1); };
  let best = null; for (let root = 0; root < 12; root++) for (const [minor, shape] of [[false, MAJOR], [true, MINOR]]) { const score = fit(shape, root); if (!best || score > best.score) best = { root, minor, score }; }
  return best;
}

const share = (n, a, b) => Math.max(0, Math.min(n.at + n.len, b) - Math.max(n.at, a));

// From a bass part: the note it leans on in each stretch, the first one counting double.
export function rootsFromBass(stretches, bass) {
  let last = null;
  const roots = stretches.map(({ from, to }) => {
    const have = new Array(12).fill(0);
    for (const n of bass) { const s = share(n, from, to); if (s) have[n.midi % 12] += s * (n.at <= from + 1 ? 2 : 1); }
    const most = Math.max(...have); if (most > 0) last = have.indexOf(most); return last;
  });
  const first = roots.find((r) => r !== null) ?? 0; return roots.map((r) => r ?? first);
}

// With no bass part: plain chords of the tune's key that suit its notes and follow one
// another the way they do in folk songs and hymns.
export function rootsFromTune(stretches, tune) {
  const key = findKey(tune), five = 7;
  const chords = key.minor
    ? [[0, 3, 7], [3, 7, 10], [5, 8, 0], [7, 11, 2], [8, 0, 3], [10, 2, 5]]
    : [[0, 4, 7], [2, 5, 9], [5, 9, 0], [7, 11, 2], [9, 0, 4]];
  const liking = key.minor ? [0.3, 0, 0.15, 0.25, 0.05, 0.05] : [0.3, -0.05, 0.2, 0.25, 0];
  const follow = (a, b, sameBar) => { if (a === b) return sameBar ? 0.55 : 0.1; const x = chords[a][0], y = chords[b][0]; return (x === five && y === 0 ? 0.3 : x === 5 && (y === five || y === 0) ? 0.2 : x === 2 && y === five ? 0.25 : x === 0 ? 0.1 : -0.1); };
  let cost = null; const back = [];
  stretches.forEach(({ from, to, bar }, i) => {
    const suits = chords.map((c, k) => { let s = 0, all = 0; for (const n of tune) { const w = share(n, from, to) * (n.at === from ? 1.6 : 1); if (w) { all += w; s += c.includes((n.midi - key.root + 120) % 12) ? w : -0.6 * w; } } return (all ? 1.4 * s / all : 0) + liking[k]; });
    if (i === 0) suits[0] += 0.3; if (i === stretches.length - 1) suits[0] += 1.2;
    if (!cost) { cost = suits; back.push(null); return; }
    const from2 = [], next = chords.map((_, k) => { let best = -Infinity; chords.forEach((__, j) => { const c = cost[j] + follow(j, k, stretches[i - 1].bar === bar); if (c > best) { best = c; from2[k] = j; } }); return best + suits[k]; });
    cost = next; back.push(from2);
  });
  let k = cost.indexOf(Math.max(...cost)); const out = []; for (let i = stretches.length - 1; i >= 0; i--) { out[i] = (chords[k][0] + key.root) % 12; if (i) k = back[i][k]; }
  return out;
}
