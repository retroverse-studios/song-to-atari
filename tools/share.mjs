// site/share.png, the picture that goes with a shared link: the page's own heading and notes.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chrome } from './chrome.mjs';

const c = await chrome(pathToFileURL(path.resolve('site/index.html')).href, { width: 1200, height: 630 });
try {
  await c.js(`document.head.append(Object.assign(document.createElement('style'), { textContent: '.tool,.hero p:not(.lede){display:none!important}.lede{font-size:34px!important}h1{font-size:104px!important}.top{height:630px;display:flex;flex-direction:column;justify-content:space-between}#arrow{display:none}::-webkit-scrollbar{display:none}' }))`);
  await c.wait(300); await c.shot('site/share.png'); console.log('Made site/share.png');
} finally { await c.close(); }
