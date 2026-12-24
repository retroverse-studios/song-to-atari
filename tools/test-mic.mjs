// Records in the finished page, in Chrome with no window, with a hum played into its microphone.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wav } from '../src/core/wav.js';
import { ODE, RATE, midiFile, placed, sing, timed } from '../test/voices.mjs';
import { chrome } from './chrome.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hum-')), mic = path.join(dir, 'hum.wav');   // Chrome wants a path with no spaces
fs.writeFileSync(mic, wav(sing(timed(ODE.slice(0, 9))), RATE));
const c = await chrome(pathToFileURL(path.resolve('site/index.html')).href, { mic }), text = (id) => c.js(`document.getElementById('${id}').textContent`);
try {
  await c.js("document.getElementById('hum').click()"); assert.ok(await c.until('document.querySelector("#hum b").textContent.startsWith("Stop")', 5000), 'recording starts');
  await c.wait(7500); await c.js("document.getElementById('hum').click()");
  assert.ok(await c.until('/^Found|^No clear/.test(document.getElementById("msg").textContent)', 20000)); console.log('Through the microphone:', await text('msg'));
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G'], heard = await c.js(`[...document.querySelectorAll('.note')].map(e=>e.getAttribute('aria-label').split(',')[0]).join()`), want = ODE.slice(1, 9).map(([m]) => names[m - 60] + 4).join();
  assert.match(await text('msg'), /^Found/); assert.ok(heard.includes(want), heard); assert.deepEqual(c.errors, []);
  // No microphone may be left on: after two quick presses, or after opening a file while recording
  await c.js("window.mics=[];const ask=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async(o)=>{const m=await ask(o);mics.push(m);return m};document.getElementById('hum').click();document.getElementById('hum').click()");
  const live = 'mics.filter(m=>m.getTracks().some(t=>t.readyState==="live")).length', button = 'document.querySelector("#hum b").textContent';
  assert.ok(await c.until(`mics.length===2&&${live}===1&&${button}.startsWith("Stop")`, 5000), 'two presses leave one microphone on');
  const file = path.join(dir, 'ode.mid'); fs.writeFileSync(file, midiFile({ tracks: [{ notes: placed(ODE) }] })); await c.choose(file);
  assert.ok(await c.until(`${live}===0&&${button}==="Hum a tune"&&document.getElementById("msg").textContent.startsWith("ode.mid")`, 5000), 'opening a file ends the recording');
  await c.wait(500); assert.match(await text('msg'), /^ode\.mid/); assert.equal(await c.js('document.getElementById("keep").hidden'), true);
  // Talk and Sing play the recording itself, and the voice can be saved as it was recorded
  for (const [id, version] of [['talk', 'speech'], ['sing', 'singing']]) {
    const label = `document.querySelector('#${id} b').textContent`, was = await c.js(label), lit = () => c.js('(()=>{const d=document.getElementById("screen").getContext("2d").getImageData(0,0,160,100).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]>200)n++;return n})()');
    await c.js(`document.getElementById('${id}').click()`); assert.ok(await c.until(`${label}.startsWith('Stop')`, 5000), id); assert.ok(await c.js('document.getElementById("hum").disabled&&document.getElementById("play").disabled'), 'nothing else can be pressed'); await c.wait(3000); assert.ok(await lit() > 50, 'the television shows the microphone'); if (id === 'sing') await c.shot('build/singing.png');
    await c.js(`document.getElementById('${id}').click()`); assert.ok(await c.until('document.getElementById("msg").textContent.startsWith("This is your voice")', 20000), await text('msg')); assert.equal(await c.js(label), was);
    assert.equal(await c.js('document.getElementById("asrecording").checked&&document.querySelector("[name=version]:checked").value'), version); assert.equal(await c.js(live), 0); assert.equal(await c.js('document.getElementById("play").disabled||document.getElementById("hum").disabled'), false);
  }
  await c.js('document.getElementById("keep").click()'); const kept = path.join(c.saved, 'my-voice-recorded.wav'); for (let i = 0; i < 80 && !fs.existsSync(kept); i++) await c.wait(100); await c.wait(150); assert.ok(fs.statSync(kept).size > 200000, 'the voice is saved');
  await c.js('document.getElementById("asnotes").click()'); assert.ok(await c.js('document.querySelectorAll(".note").length > 3'), 'and it can still be Atari notes'); assert.deepEqual(c.errors, []);
  console.log('The microphone passes.');
} finally { await c.close(); fs.rmSync(dir, { recursive: true, force: true }); }
