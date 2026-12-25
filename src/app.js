// The page: a MIDI file, a recording or the microphone in; the Atari's version out.
import { findKey } from './core/harmony.js';
import { findBars, findBeat, findNotes, level, resample, trackPitch } from './core/hum.js';
import { pickParts, readMidi, topLine } from './core/midi.js';
import { FPS, SAMPLES, WAV_RATE, compile, registers, sound } from './core/play.js';
import { LETTERS, TIMES, bar, bestGrid, makeSong, melody, noteName, plainTime, snap, songFile } from './core/song.js';
import { KEYS, reach } from './core/tuning.js';
import { LEVEL_RATE, VERSIONS, levelSound, record as asRecording } from './core/recording.js';
import { wav } from './core/wav.js';

const $ = (id) => document.getElementById(id), LONGEST = 120;             // seconds of recording
// Two Voices' Build your own page. What follows the # in a link stays in the browser.
const BUILDER = location.hostname === 'localhost' ? 'http://localhost:8605/mix.html' : 'https://two-voices.retroverse.studio/mix.html';
const pause = () => new Promise((r) => setTimeout(r, 30));
let src, edits = new Map(), swaps = new Map(), history = [], made = null, chosen = null, pcm = null, audio = null, playing = null, recorder = null, busy = 0;
let mode = 'notes', version = 'singing', levels = new Map();             // 'notes', or 'recording': the sound itself, as levels

const say = (text, bad) => { $('msg').textContent = text; $('msg').classList.toggle('bad', !!bad); };
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

// ---- what came in -------------------------------------------------------------------
// src: { kind, name, title, bpm, time, first, tune, bass, parts?, recording? }. Notes are
// { id, at, len, midi } in sixteenths. Slow songs are written in notes twice as long, since
// the cartridge holds a note for at most 255 frames.
function open(next) {
  stop(); src = next; edits = new Map(); swaps = new Map(); $('key').value = ''; history = []; chosen = null; pcm = null;
  levels = new Map(); mode = src.tune === null ? 'recording' : 'notes'; if (src.sound) version = src.version ?? (src.tune ? 'singing' : 'speech'); if (src.prefer) mode = src.prefer;
  $('title').value = src.title; $('partbox').hidden = src.kind !== 'midi'; $('mine').hidden = !src.recording; $('mine').textContent = src.kind === 'sample' ? 'The original' : 'Your recording'; $('more').hidden = src.kind !== 'sample'; $('keep').hidden = !src.mic;
  if (src.kind === 'midi') {
    for (const [id, none] of [['tunepart', null], ['basspart', 'Worked out from the tune']]) {
      $(id).replaceChildren(...(none ? [new Option(none, -1)] : []), ...src.parts.map((p, i) => new Option(`${p.name || 'Part ' + (i + 1)} (${count(p.notes.length, 'note')})`, i)));
    }
    $('tunepart').value = src.pick.tune; $('basspart').value = src.pick.bass;
  }
  if (src.tune === null) made = null; else { usePart(); settings(); }
  show();
}
function usePart() {
  if (src.kind !== 'midi') return;
  const units = (n, id) => ({ id, at: n.start * 4 * src.twice, len: (n.end - n.start) * 4 * src.twice, midi: n.midi }), bass = +$('basspart').value;
  src.tune = topLine(src.parts[+$('tunepart').value].notes).map(units); src.bass = bass < 0 ? null : src.parts[bass].notes.map(units);
}
function settings() {
  const own = !TIMES.includes(src.time); $('time').replaceChildren(...TIMES.concat(own ? src.time : []).map((t) => new Option(t, t))); $('time').value = src.time;
  $('bpm').value = Math.round(src.bpm); $('grid').value = '0'; $('from').value = 1; $('bars').value = ''; pickups(src.first); redo();
}
// Where the first note falls in its bar, in half beats
function pickups(first) {
  const { full, beat } = bar($('time').value), at = (((src.tune[0].at - first) % full) + full) % full, half = beat / 2;
  $('pickup').replaceChildren(...Array.from({ length: full / half }, (_, i) => new Option(`Beat ${Math.floor(i / 2) + 1}${i % 2 ? ' and a half' : ''}`, i * half)));
  $('pickup').value = Math.floor(at / half) % (full / half) * half;
}
const firstLine = () => Math.round(src.tune[0].at - (src.tune[0].at % (bar($('time').value).beat / 2)) - +$('pickup').value);

async function openFile(file) {
  const turn = ++busy; stop(); recorder?.stop();
  try {
    const bytes = new Uint8Array(await file.arrayBuffer()), name = file.name.replace(/\.[^.]+$/, '');
    if (/\.(midi?|kar|rmi)$/i.test(file.name) || String.fromCharCode(...bytes.subarray(0, 4)) === 'MThd') {
      const m = readMidi(bytes), twice = m.bpm < 60 ? 2 : 1;
      open({ kind: 'midi', name: file.name, title: tidy(name), parts: m.parts, pick: pickParts(m.parts), bpm: m.bpm * twice, time: plainTime(m.time), first: 0, twice });
      say(`${file.name}: ${count(m.parts.length, 'part')}.${m.parts.length > 1 ? ' If this is the wrong tune, choose another part.' : ''}`);
    } else await openSound(bytes.buffer, file.name, tidy(name), turn);
  } catch (e) { if (turn === busy) say(e.message, true); }
}
const tidy = (t) => t.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'My Tune';

// how: 'talk', 'sing' or 'hum' from the microphone. The first two are played as recorded.
async function openSound(buffer, name, title, turn, how) {
  const voice = how === 'talk' || how === 'sing', doing = voice ? 'Getting your voice ready…' : 'Listening for the notes…', more = { mic: !!how, ...(voice ? { prefer: 'recording', version: how === 'talk' ? 'speech' : 'singing' } : {}) };
  say(doing); await pause();
  let sound; try { sound = await context().decodeAudioData(buffer); } catch { throw new Error(`This browser could not read ${name}. Try a MIDI, WAV, MP3 or M4A file.`); }
  const size = Math.min(sound.length, LONGEST * sound.sampleRate), mono = new Float32Array(size);
  for (let c = 0; c < sound.numberOfChannels; c++) { const d = sound.getChannelData(c); for (let i = 0; i < size; i++) mono[i] += d[i] / sound.numberOfChannels; }
  const found = findNotes(await trackPitch(level(resample(mono, sound.sampleRate)), (done) => { if (turn === busy) say(`${doing} ${Math.round(done * 100)}%`); }));
  if (turn !== busy) return;                                             // something else was opened meanwhile
  if (found.length < 3) {
    if (!mono.some((x) => Math.abs(x) > 0.0005)) throw new Error('That is silent. Check the microphone, and try again.');
    open({ kind: 'sound', name, title, tune: null, recording: sound, sound: mono, ...more });
    if (voice) { say('This is your voice, as the Atari plays it. Press Play.'); return; }
    say('No clear tune in that, so there are no Atari notes. This is the recording itself. For notes, try again closer to the microphone, singing "da da da" with a small gap between notes.'); return;
  }
  const beat = findBeat(found), twice = beat.bpm < 60 ? 2 : 1, tune = beat.notes.map((n, id) => ({ id, at: n.at * twice, len: n.len * twice, midi: n.midi })), bars = findBars(tune);
  open({ kind: 'sound', name, title, tune, bass: null, bpm: beat.bpm * twice, time: bars.time, first: bars.first, recording: sound, sound: mono, ...more });
  if (voice) { say('This is your voice, as the Atari plays it. Press Play. For a tune and a bass instead, choose Atari notes.'); return; }
  say(`Found ${count(found.length, 'note')}.${sound.duration > LONGEST ? ' Only the first two minutes were used.' : ''} Play it, and fix any that are wrong.`);
}

// ---- the microphone -----------------------------------------------------------------
const MICS = { talk: ['Talk', 'Recording. Say something, then press Stop.'], sing: ['Sing', 'Recording. Sing, then press Stop.'], hum: ['Hum a tune', 'Recording. Hum, whistle or sing one tune, then press Stop.'] };
async function record(how) {
  if (recorder) { recorder.stop(); return; }
  stop(); const turn = ++busy, card = $(how), label = card.querySelector('b'); let mic; session('auto');
  // The clean-up that suits phone calls cuts holes in a hum, so ask for none
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch { if (turn === busy) say('The page was not allowed to use a microphone, or there is none.', true); return; }
  if (turn !== busy) { mic.getTracks().forEach((t) => t.stop()); return; }  // pressed twice, or a file was opened meanwhile
  const parts = [], began = Date.now(), r = recorder = new MediaRecorder(mic); r.ondataavailable = (e) => parts.push(e.data);
  const quiet = watchMic(mic), others = Object.keys(MICS).filter((id) => id !== how).map($);
  const clock = setInterval(() => { const s = Math.floor((Date.now() - began) / 1000); label.textContent = `Stop (${s}s)`; if (s >= LONGEST) r.stop(); }, 250);
  r.onstop = async () => {
    clearInterval(clock); quiet(); recorder = null; mic.getTracks().forEach((t) => t.stop()); label.textContent = MICS[how][0]; card.classList.remove('on'); for (const o of others) o.disabled = false; $('play').disabled = $('tv').disabled = false; if (turn !== busy) return;
    try { await openSound(await new Blob(parts, { type: r.mimeType }).arrayBuffer(), 'your recording', how === 'hum' ? 'My Tune' : 'My Voice', turn, how); if (turn === busy) $('msg').scrollIntoView({ block: 'nearest' }); } catch (e) { if (turn === busy) say(e.message, true); }
  };
  r.start(); label.textContent = 'Stop (0s)'; card.classList.add('on'); for (const o of others) o.disabled = true; $('play').disabled = $('tv').disabled = true; say(MICS[how][1]);
}
// The television shows how loud the microphone is, so it is plain that it hears you
function watchMic(mic) {
  const c = context(), from = c.createMediaStreamSource(mic), ear = c.createAnalyser(), wave = new Float32Array(ear.fftSize = 1024), bars = Array(BARS).fill(0); from.connect(ear);
  const step = setInterval(() => { ear.getFloatTimeDomainData(wave); let top = 0; for (const x of wave) top = Math.max(top, Math.abs(x)); bars.shift(); bars.push(Math.min(16, Math.round(Math.sqrt(top) * 18))); rainbow(bars); }, 60);
  $('tv').classList.add('playing'); return () => { clearInterval(step); from.disconnect(); $('tv').classList.remove('playing'); tv(0); };
}

// ---- the song -----------------------------------------------------------------------
const edited = () => src.tune.filter((n) => !edits.get(n.id)?.gone).map((n) => ({ ...n, midi: n.midi + (edits.get(n.id)?.move ?? 0) }));
// swaps: for a pitch, "the other one" of the two Atari notes either side of it, and the tuning
// it was chosen in. In any other tuning those two notes are different ones, so it rests.
let resting = 0;
function build() {
  const make = (map) => compile(makeSong({ title: $('title').value, source: src.kind === 'example' ? 'Beethoven, Ninth Symphony, 1824. Public domain' : `Made with Song to Atari from ${src.name}`, notes: edited().map((n) => ({ ...n, lean: map.get(n.midi)?.lean })), bass: src.bass, time: $('time').value, first: firstLine(), bpm: +$('bpm').value, grid: +$('grid').value, fromBar: Math.round(+$('from').value) || 1, bars: Math.round(+$('bars').value) || 0, transpose: $('key').value === '' ? null : +$('key').value }));
  const all = make(swaps), used = new Map([...swaps].filter(([, s]) => s.key === all.fit.key && s.shift === all.fit.shift)); resting = swaps.size - used.size;
  return resting ? make(used) : all;
}
function keys() {
  const { root, minor } = findKey(edited()), name = (k) => `${LETTERS[(root + k + 24) % 12]} ${minor ? 'minor' : 'major'}`, now = $('key').value, line = melody(made.song);
  const from = (k) => (k === 0 ? 'as it came' : `${Math.abs(k)} ${k > 0 ? 'higher' : 'lower'}`);
  $('key').replaceChildren(new Option(`Choose for me${now === '' ? ` (${name(made.fit.key)})` : ''}`, ''), ...KEYS.map((k) => { const o = new Option(`${name(k)}, ${from(k)}`, k); o.disabled = reach(line, k) === null; return o; })); $('key').value = now;
}
function redo() {
  if (mode === 'recording') return;                                      // Atari notes are made again on the way back
  pcm = null; stop();
  try {
    if (!edited().length) throw new Error('Every note is deleted. Press Undo.');
    made = build();
    keys(); if ($('msg').classList.contains('bad')) say('');
  } catch (e) { made = null; say(e.message, true); }
  draw();
}
const COLOURS = ['#ff8f7a', '#ffa95e', '#f5c542', '#d3d94a', '#9fdc5c', '#6adf8a', '#5cdcc0', '#62cdf2', '#8bb4ff', '#b3a0ff', '#dc93f5', '#ff8cc6'];
let layout = null;
function draw() {
  const roll = $('roll'), focus = document.activeElement?.dataset?.id; roll.replaceChildren(); $('play').disabled = $('wav').disabled = $('file').disabled = $('cart').disabled = $('tv').disabled = !made; fix(); if (!made) { tv(0); $('about').textContent = $('cents').textContent = ''; $('bpmout').textContent = ''; return; }
  const { song, fit } = made, X = 9, low = [], from = song.start, bits = [];
  const add = (cls, at, len, top, tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.style.left = 12 + at * X + 'px'; e.style.width = len * X - 2 + 'px'; if (top !== null) e.style.top = top + 'px'; bits.push(e); return e; };
  const heights = melody(song).filter((n) => n[0] !== null).map((n) => n[0]), high = Math.max(...heights) + 1, floor = Math.min(...heights) - 1, H = Math.max(9, Math.min(16, 190 / (high - floor + 1))), y = (m) => 26 + (high - m) * H, basement = y(floor) + H + 14;
  let at = 0;
  song.bars.forEach((b, i) => {
    const size = b.reduce((s, n) => s + n.units, 0), line = add('bar', at, size, 0); line.textContent = i + song.fromBar; at += size;
  });
  const total = at; at = 0;
  for (const { tone, units, id, err, lean, other } of fit.melody) {
    if (tone) {
      const midi = melodyPitch(id), e = add('note', at, units, y(midi), 'button'), sour = Math.abs(err) > 35; e.type = 'button'; e.dataset.id = id; e.style.height = H + 'px'; e.style.background = COLOURS[midi % 12]; e.classList.toggle('sour', sour);
      e.tabIndex = -1; e.setAttribute('aria-pressed', id === chosen); e.setAttribute('aria-label', `${noteName(midi)}, bar ${barAt(at)}${sour ? ', out of tune on the Atari' : ''}`); low.push({ id, at, units, e, tone, err, midi, other, swapped: swaps.get(midi)?.lean === lean && Math.abs(other?.err ?? Infinity) < Math.abs(err) });
    }
    at += units;
  }
  at = 0; const lows = []; const deep = fit.bass.filter((n) => n.tone).map((n) => n.tone.cents), least = Math.min(...deep), range = Math.max(1, Math.max(...deep) - least);
  for (const { tone, units } of fit.bass) { const y = tone && 1 - (tone.cents - least) / range; if (tone) { add('bass', at, units, basement + 26 * y); lows.push({ at, units, y }); } at += units; }
  for (const n of ghosts(from, total)) { const e = add('note gone', n.at, n.len, y(Math.max(floor, Math.min(high, melodyPitch(n.id)))), 'button'); e.type = 'button'; e.dataset.id = n.id; e.style.height = H + 'px'; e.tabIndex = -1; e.setAttribute('aria-pressed', n.id === chosen); e.setAttribute('aria-label', 'Deleted note'); low.push({ id: n.id, at: n.at, units: n.len, e, gone: true, midi: melodyPitch(n.id) }); }
  const head = document.createElement('div'); head.id = 'head'; head.hidden = true; roll.append(...bits, head); roll.style.height = basement + 26 + 12 + 14 + 'px'; $('inner').style.width = roll.style.width = total * X + 24 + 'px';
  low.sort((a, b) => a.at - b.at); layout = { X, notes: low, total, bass: lows }; (low.find((n) => n.id === chosen) ?? low[0]).e.tabIndex = 0;
  if (focus !== undefined) low.find((n) => String(n.id) === focus)?.e.focus({ preventScroll: true });
  tv(0); $('bpmout').textContent = `${Math.round(FPS * 60 / song.tempo)} beats a minute`;
  const secs = Math.round(made.frames / FPS);
  $('about').textContent = `${count(heights.length, 'note')}, ${count(song.bars.length, 'bar')}, ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}. ${tuned(fit, low.filter((n) => Math.abs(n.err) > 35).length)}` + (song.cut ? ` It stops at bar ${song.fromBar + song.bars.length - 1} of ${song.total}, because a song can have 255 notes. To use another part of it, change the first bar.` : '') + (resting ? ' The tuning has changed, so any other notes you had chosen are back to the nearest.' : '');
  $('cents').textContent = `On average the tune is ${Math.round(fit.average)} cents out, and the worst note ${Math.round(fit.worst)}. From one piano key to the next is 100 cents.`;
  fix();
}
const tuned = ({ average }, sour) => (average <= 12 ? 'Nicely in tune.' : average <= 22 ? 'A little out of tune.' : 'Clearly out of tune.') + (sour ? ` ${count(sour, 'striped note')} ${sour === 1 ? 'is' : 'are'} far out.` : '');
// The song may have moved the tune by octaves; show the pitch as the visitor knows it
const melodyPitch = (id) => src.tune.find((n) => n.id === id).midi + (edits.get(id)?.move ?? 0);
const barAt = (at) => { let i = 0; for (const b of made.song.bars) { const s = b.reduce((x, n) => x + n.units, 0); if (at < s) break; at -= s; i++; } return made.song.fromBar + i; };
function ghosts(from, total) {
  const gone = src.tune.filter((n) => edits.get(n.id)?.gone); if (!gone.length) return [];
  const step = +$('grid').value || bestGrid(edited()), first = firstLine();
  return gone.map((n) => ({ ...snap([n], step)[0] })).map((n) => ({ ...n, at: n.at - first - from })).filter((n) => n.at >= 0 && n.at < total);
}

// ---- the television at the top ------------------------------------------------------
// t: seconds into the sound. Notes slide past as blocks; a recording is bars of its 16 levels.
const BARS = 32, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pen = $('screen').getContext('2d'), wipe = () => { pen.fillStyle = '#0b0614'; pen.fillRect(0, 0, 160, 120); };
function rainbow(bars) { wipe(); bars.forEach((n, x) => { for (let y = 0; y < n; y++) { pen.fillStyle = COLOURS[y % 12]; pen.fillRect(x * 5, 114 - y * 7, 4, 6); } }); }
function tv(t) {
  if (recorder) return;
  if (mode === 'recording' && src?.sound) {
    const all = recorded(), step = LEVEL_RATE / 25, from = Math.max(0, Math.floor(t * 25) - 8);
    rainbow(Array.from({ length: BARS }, (_, i) => { let low = 15, high = 0; for (let k = Math.floor((from + i) * step), end = Math.min(all.length, k + step); k < end; k++) { if (all[k] < low) low = all[k]; if (all[k] > high) high = all[k]; } return Math.max(0, high - low) + 1; }));
    if (t) { pen.fillStyle = '#fff'; pen.fillRect((Math.floor(t * 25) - from) * 5, 4, 2, 116); } return;
  }
  wipe(); if (!made || !layout) return;
  const at = t * FPS / made.song.tempo * 4, from = Math.max(0, at - 16), X = 2.5, tune = layout.notes.filter((n) => !n.gone), top = Math.max(...tune.map((n) => n.midi)), size = Math.min(8, 72 / (top - Math.min(...tune.map((n) => n.midi)) + 1)), put = (n, y, h) => pen.fillRect(Math.round((n.at - from) * X), Math.round(y), Math.round(n.units * X) - 1, h);
  for (const n of tune) { pen.fillStyle = t && at >= n.at && at < n.at + n.units ? '#fff' : COLOURS[n.midi % 12]; put(n, 12 + (top - n.midi) * size, Math.max(4, size - 1)); }
  pen.fillStyle = '#9484ab'; for (const n of layout.bass) put(n, 96 + n.y * 12, 6);
  if (t) { pen.fillStyle = '#fff'; pen.fillRect(Math.round((at - from) * X), 4, 1, 112); }
}

// ---- fixing notes ------------------------------------------------------------------
const off = (err) => (Math.abs(err) < 5 ? 'in tune' : `${Math.abs(err) < 20 ? 'a touch' : Math.abs(err) <= 35 ? 'a little' : 'very'} ${err > 0 ? 'sharp' : 'flat'} (${Math.round(Math.abs(err))} cents)`);
function fix() {
  const n = layout?.notes.find((x) => x.id === chosen), on = !!made && !!n; for (const id of ['up', 'down', 'delete']) $(id).disabled = !on; $('other').disabled = !on || !n.other; $('other').textContent = on && n.swapped ? 'Back to the nearest' : 'Try the other one'; $('undo').disabled = !history.length; $('delete').textContent = on && n.gone ? 'Put it back' : 'Delete';
  if (on && n.gone) $('up').disabled = $('down').disabled = true;
  $('fixing').hidden = mode === 'recording' || !(on || history.length);
  $('which').textContent = !on ? 'Choose a note to fix it.' : n.gone ? 'This note is deleted.' : `${noteName(n.midi)} in bar ${barAt(n.at)}. ${Math.abs(n.err) < 5 ? 'In tune.' : `The Atari plays it ${off(n.err)}.`}${n.other ? ` The other one is ${off(n.other.err)}.` : ''}`;
}
function choose(id, hear = true) {
  chosen = id; for (const n of layout.notes) { n.e.setAttribute('aria-pressed', n.id === id); n.e.tabIndex = n.id === id ? 0 : -1; if (n.id === id) { if (document.activeElement !== n.e) n.e.focus({ preventScroll: true }); n.e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (hear && n.tone && !playing?.button) blip(n.tone); } }
  fix();
}
function change(what) { history.push(JSON.stringify([[...edits], [...swaps]])); what(); redo(); if (made && layout.notes.some((x) => x.id === chosen)) choose(chosen); }
const edit = (what) => change(() => { const e = { move: 0, gone: false, ...edits.get(chosen) }; what(e); edits.set(chosen, e); });
// Every note of the same pitch changes together: one note heard two ways sounds like a mistake
function swap() {
  const n = layout.notes.find((x) => x.id === chosen), { key, shift } = made.fit;
  change(() => { if (n.swapped) swaps.delete(n.midi); else swaps.set(n.midi, { lean: n.other.lean, key, shift }); });
  const same = layout.notes.filter((x) => !x.gone && x.midi === n.midi).length; say(`${same === 1 ? `The one ${noteName(n.midi)} in the tune now uses` : `All ${same} ${noteName(n.midi)} notes now use`} ${n.swapped ? 'the nearest note' : 'the other note'}.`);
}
const nudge = (by) => edit((e) => { e.move += by; }), remove = () => edit((e) => { e.gone = !e.gone; });

// ---- sound -------------------------------------------------------------------------
// An iPhone's silent switch mutes a page's sound unless the page says that it plays music
const session = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch {} };
const context = () => { audio ??= new AudioContext(); if (audio.state === 'suspended') audio.resume().catch(() => {}); return audio; };
function start(data, rate, button, move, from = 0) {
  stop(); session('playback'); const c = context(); let buffer = data; if (data instanceof Float32Array) { buffer = c.createBuffer(1, data.length, rate); buffer.copyToChannel(data, 0); }
  const node = c.createBufferSource(); node.buffer = buffer; node.connect(c.destination); node.start(0, from); const me = playing = { node, button, label: button?.textContent, from: c.currentTime + (c.outputLatency || 0) - from };
  if (button) button.textContent = 'Stop'; if (button === $('play')) { $('tv').classList.add('playing'); $('tv').setAttribute('aria-label', 'Stop'); } node.onended = () => { if (playing === me) stop(); };
  if (move) { const step = () => { if (playing !== me) return; move(Math.max(0, c.currentTime - me.from)); requestAnimationFrame(step); }; step(); }
}
function stop() { if (!playing) return; const p = playing; playing = null; try { p.node.stop(); } catch {} if (p.button) p.button.textContent = p.label; if ($('head')) $('head').hidden = true; $('wavehead').hidden = true; layout?.notes.forEach((n) => n.e.classList.remove('now')); if (p.button === $('play')) { $('tv').classList.remove('playing'); $('tv').setAttribute('aria-label', 'Play'); tv(0); } }
const recorded = () => { if (!levels.has(version)) levels.set(version, asRecording(src.sound, src.recording.sampleRate, version)); return levels.get(version); };
const samples = () => (mode === 'recording' ? levelSound(recorded()) : pcm ??= sound(registers(made)));
function blip(tone) { const regs = new Uint8Array(24 * 6); for (let f = 0; f < 20; f++) regs.set([tone.c, tone.f, Math.max(7, 12 - (f >> 2))], f * 6); start(sound(regs), WAV_RATE, null); }
function play() {
  if (playing?.button === $('play')) { stop(); return; }
  if (mode === 'recording') { playRecording(); return; }
  const box = $('scroll'), still = calm();
  start(samples(), WAV_RATE, $('play'), (t) => {
    const at = t * FPS / made.song.tempo * 4, x = 12 + at * layout.X; $('head').hidden = at > layout.total; $('head').style.left = x + 'px';
    if (!still) tv(t);
    for (const n of layout.notes) n.e.classList.toggle('now', !n.gone && at >= n.at && at < n.at + n.units);
    if (at <= layout.total && (x < box.scrollLeft || x > box.scrollLeft + box.clientWidth * (still ? 0.95 : 0.6))) box.scrollLeft = still ? x - 20 : x - box.clientWidth * 0.6;
  });
}
// ---- the recording itself -----------------------------------------------------------
function playRecording(from = 0) {
  const all = samples(), long = all.length / WAV_RATE;
  start(all, WAV_RATE, $('play'), (t) => { $('wavehead').hidden = false; $('wavehead').style.left = `${Math.min(100, t / long * 100)}%`; if (!calm()) tv(t); }, from);
}
function show() {
  const rec = mode === 'recording', none = !src.sound;
  for (const e of document.querySelectorAll('.notes')) e.hidden = rec; for (const e of document.querySelectorAll('.rec')) e.hidden = !rec;
  $('partbox').hidden = rec || src.kind !== 'midi';
  $('ways').hidden = src.tune === null || none; $('fixing').hidden ||= rec;
  $('asnotes').checked = !rec; $('asrecording').checked = rec; $('asnotes').disabled = src.tune === null; $('asrecording').disabled = none;
  $('why').textContent = src.kind === 'midi' ? 'A MIDI file is a list of notes with no sound in it, so there is no recording to play.' : src.tune === null && src.kind !== 'sample' ? 'There are no Atari notes, because the page heard no clear tune.' : '';
  if (!rec) return;
  for (const r of document.querySelectorAll('[name=version]')) r.checked = r.value === version;
  $('play').disabled = $('tv').disabled = $('wav').disabled = false; wave(); tv(0);
  const all = recorded(), secs = Math.round(all.length / LEVEL_RATE);
  $('about').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}. ${VERSIONS[version].about}`;
  $('cents').textContent = `${all.length.toLocaleString('en')} levels from 0 to 15, about 7,850 a second.`;
}
function wave() {                                                          // the levels, lowest to highest in each column
  const c = $('wave'), all = recorded(), W = c.width = Math.max(300, Math.round(c.clientWidth * devicePixelRatio)), H = c.height = Math.round(150 * devicePixelRatio), g = c.getContext('2d'), row = H / 16; g.fillStyle = '#62cdf2';
  for (let x = 0; x < W; x++) { const a = Math.floor(x * all.length / W), b = Math.max(a + 1, Math.floor((x + 1) * all.length / W)); let low = 15, high = 0; for (let i = a; i < b; i++) { if (all[i] < low) low = all[i]; if (all[i] > high) high = all[i]; } g.fillRect(x, H - (high + 1) * row, 1, (high - low + 1) * row); }
}
function setMode(to) { stop(); mode = to; if (to === 'notes') redo(); show(); }
// Changing version while it plays carries on from the same moment, so they can be compared
function setVersion(to) {
  const on = playing?.button === $('play'); version = to; show(); if (!on) return;
  samples(); playRecording(Math.max(0, Math.min(audio.currentTime - playing.from, recorded().length / LEVEL_RATE - 0.05)));
}
$('versions').append(...Object.entries(VERSIONS).map(([id, v]) => { const l = document.createElement('label'), r = document.createElement('input'), s = document.createElement('span'); r.type = 'radio'; r.name = 'version'; r.value = id; r.onchange = () => setVersion(id); s.textContent = v.name; l.append(r, s); return l; }));
$('asnotes').onchange = () => setMode('notes'); $('asrecording').onchange = () => setMode('recording'); addEventListener('resize', () => { if (mode === 'recording') wave(); });

function save(data, type, end) { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([data], { type })); a.href = url; a.download = ($('title').value.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'my tune').toLowerCase().replace(/\s+/g, '-') + end; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000); say(`Saved ${a.download}.`); }

// ---- the example, and the controls -------------------------------------------------
function example() {
  const E = 64, F = 65, G = 67, D = 62, C = 60, A = [[E, 4], [E, 4], [F, 4], [G, 4], [G, 4], [F, 4], [E, 4], [D, 4], [C, 4], [C, 4], [D, 4], [E, 4]], low = 55;
  const all = [...A, [E, 6], [D, 2], [D, 8], ...A, [D, 6], [C, 2], [C, 8], [D, 4], [D, 4], [E, 4], [C, 4], [D, 4], [E, 2], [F, 2], [E, 4], [C, 4], [D, 4], [E, 2], [F, 2], [E, 4], [D, 4], [C, 4], [D, 4], [low, 8], ...A, [D, 6], [C, 2], [C, 8]];
  let at = 0; return { kind: 'example', name: 'Ode to Joy', title: 'Ode to Joy', bpm: 120, time: '4/4', first: 0, bass: null, tune: all.map(([midi, len], id) => { const n = { id, at, len, midi }; at += len; return n; }) };
}
// A chorus from Third Voice, kept inside the page. It is a whole band, so there are no notes to find.
let sample = null;
async function poleTen() {
  stop(); const turn = ++busy; recorder?.stop(); const c = context();
  sample ??= await c.decodeAudioData(Uint8Array.from(atob($('clip').textContent), (x) => x.charCodeAt(0)).buffer); if (turn !== busy) return;
  open({ kind: 'sample', name: 'Pole Ten', title: 'Pole Ten', tune: null, recording: sample, sound: sample.getChannelData(0), version: 'band' }); say('This is Pole Ten, a recording of a whole band.'); play();
}
$('ode').onclick = () => { busy++; recorder?.stop(); open(example()); say('This is Ode to Joy, in Atari notes.'); play(); };
$('poleten').onclick = () => poleTen().catch(() => say('This browser could not play the example.', true));
$('input').addEventListener('change', (e) => { if (e.target.files[0]) openFile(e.target.files[0]); e.target.value = ''; });
for (const t of ['dragenter', 'dragover']) addEventListener(t, (e) => { e.preventDefault(); $('drop').classList.add('over'); });
for (const t of ['dragleave', 'drop']) addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || !e.relatedTarget) $('drop').classList.remove('over'); });
addEventListener('drop', (e) => { if (e.dataTransfer?.files[0]) openFile(e.dataTransfer.files[0]); });
for (const id of Object.keys(MICS)) $(id).onclick = () => record(id); $('play').onclick = $('tv').onclick = play; $('cart').onclick = () => window.open(`${BUILDER}#${new URLSearchParams({ add: songFile(made.song) })}`, '_blank', 'noopener'); $('keep').onclick = () => save(wav(src.sound, src.recording.sampleRate), 'audio/wav', '-recorded.wav'); $('mine').onclick = () => (playing?.button === $('mine') ? stop() : start(src.recording, 0, $('mine')));
$('wav').onclick = () => save(wav(samples(), WAV_RATE), 'audio/wav', mode === 'recording' ? `-atari-${version}.wav` : '-atari.wav'); $('file').onclick = () => save(songFile(made.song), 'text/plain', '.txt');
$('up').onclick = () => nudge(1); $('down').onclick = () => nudge(-1); $('delete').onclick = remove; $('undo').onclick = () => { [edits, swaps] = JSON.parse(history.pop()).map((l) => new Map(l)); redo(); }; $('other').onclick = swap;
$('tunepart').onchange = () => { usePart(); edits = new Map(); swaps = new Map(); history = []; chosen = null; $('from').value = 1; $('bars').value = ''; pickups(src.first); redo(); }; $('basspart').onchange = () => { usePart(); redo(); };
$('time').onchange = () => { pickups(src.first); redo(); }; for (const id of ['key', 'pickup', 'grid', 'from', 'bars', 'title']) $(id).onchange = redo; $('bpm').oninput = redo;
$('roll').addEventListener('click', (e) => { const id = e.target.dataset?.id; if (id !== undefined) choose(+id); });
$('roll').addEventListener('keydown', (e) => {
  const i = layout.notes.findIndex((n) => n.id === chosen), go = { ArrowRight: 1, ArrowLeft: -1 }[e.key], n = layout.notes[i];
  if (go) { const next = layout.notes[i < 0 ? 0 : Math.max(0, Math.min(layout.notes.length - 1, i + go))]; choose(next.id); }
  else if (n && !n.gone && e.key === 'ArrowUp') nudge(1); else if (n && !n.gone && e.key === 'ArrowDown') nudge(-1); else if (n && (e.key === 'Delete' || e.key === 'Backspace')) remove(); else return;
  e.preventDefault();
});
if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) for (const id of Object.keys(MICS)) $(id).hidden = true;
open(example());
