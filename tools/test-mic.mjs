// Records in the finished page, in Chrome with no window, with a hum played into its microphone.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wav } from '../src/core/wav.js';
import { ODE, RATE, sing, timed } from '../test/voices.mjs';
import { chrome } from './chrome.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hum-')), mic = path.join(dir, 'hum.wav');   // Chrome wants a path with no spaces
fs.writeFileSync(mic, wav(sing(timed(ODE.slice(0, 9))), RATE));
const c = await chrome(pathToFileURL(path.resolve('site/index.html')).href, { mic }), text = (id) => c.js(`document.getElementById('${id}').textContent`);
try {
  await c.js("document.getElementById('record').click()"); assert.ok(await c.until('document.getElementById("record").textContent.startsWith("Stop")', 5000), 'recording starts');
  await c.wait(7500); await c.js("document.getElementById('record').click()");
  assert.ok(await c.until('/^Found|^No clear/.test(document.getElementById("msg").textContent)', 20000)); console.log('Through the microphone:', await text('msg'));
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G'], heard = await c.js(`[...document.querySelectorAll('.note')].map(e=>e.getAttribute('aria-label').split(',')[0]).join()`), want = ODE.slice(1, 9).map(([m]) => names[m - 60] + 4).join();
  assert.match(await text('msg'), /^Found/); assert.ok(heard.includes(want), heard); assert.deepEqual(c.errors, []);
  console.log('The microphone passes.');
} finally { await c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
