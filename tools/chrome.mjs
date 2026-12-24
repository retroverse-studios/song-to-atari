// Drives a Chrome of its own, with no window and an empty profile, for trying the page out.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
// mic: a WAV to play into the microphone. Chrome's sound sandbox would stop it reading the file.
export async function chrome(url, { width = 1280, height = 1000, mobile = false, mic } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'song-to-atari-')), saved = path.join(home, 'saved'); fs.mkdirSync(saved);
  // The pipe is never used. Chrome quits when its other end goes, so it cannot outlive this script, whether that finishes, fails or is killed.
  const child = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--remote-debugging-pipe', '--user-data-dir=' + home, '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-default-apps', '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...(mic ? ['--disable-features=AudioServiceOutOfProcess,AudioServiceSandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + path.resolve(mic)] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const drop = () => { child.kill('SIGKILL'); try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* the system clears its temporary folder */ } }; process.once('exit', drop); child.stdio[3].on('error', () => {});
  let port; for (let i = 0; i < 100 && !port; i++) { await new Promise((r) => setTimeout(r, 100)); try { port = fs.readFileSync(path.join(home, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} }
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map(), asked = [], errors = []; let n = 0; await new Promise((r) => { ws.onopen = r; });
  const send = (method, params = {}) => new Promise((yes, no) => { waiting.set(++n, [yes, no]); ws.send(JSON.stringify({ id: n, method, params })); });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const [yes, no] = waiting.get(m.id); waiting.delete(m.id); m.error ? no(new Error(m.error.message)) : yes(m.result); }
    else if (m.method === 'Network.requestWillBeSent') asked.push(m.params.request.url);
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
  };
  for (const d of ['Network', 'Runtime', 'Page', 'DOM', 'Log']) await send(d + '.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: saved });
  await send('Page.navigate', { url }); 
  const c = {
    ws, asked, errors, saved, send, wait: (ms) => new Promise((r) => setTimeout(r, ms)),
    async js(expression) { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; },
    async until(test, ms = 180000) { const end = Date.now() + ms; while (Date.now() < end) { if (await c.js(test).catch(() => false)) return true; await c.wait(150); } return false; },
    async choose(file) { const { root } = await send('DOM.getDocument'), { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#input' }); await send('DOM.setFileInputFiles', { files: [path.resolve(file)], nodeId }); },
    async shot(to, all) { const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!all, ...(all ? { clip: { x: 0, y: 0, width, height: await c.js('document.documentElement.scrollHeight'), scale: 1 } } : {}) }); fs.writeFileSync(to, Buffer.from(r.data, 'base64')); },
    async key(key, code, vk, ms = 100) { const o = { key, code, windowsVirtualKeyCode: vk }; await send('Input.dispatchKeyEvent', { type: 'keyDown', ...o }); await c.wait(ms); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...o }); },
    async close() { process.off('exit', drop); ws.close(); const gone = new Promise((r) => child.on('exit', r)); child.kill(); await gone; fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); },
  };
  await c.until('document.readyState==="complete"'); return c;
}
