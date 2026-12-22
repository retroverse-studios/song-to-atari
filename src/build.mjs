// Builds site/index.html: the whole tool in one page. Run `make`.
import { build } from 'esbuild';
import fs from 'node:fs';

const r = await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'iife', write: false });
const app = r.outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const page = fs.readFileSync('page/page.html', 'utf8').replace('/*NOTICES*/', () => fs.readFileSync('THIRD-PARTY.txt', 'utf8').trim()).replace('/*CLIP*/', () => fs.readFileSync('page/pole-ten.mp3', 'base64')).replace('/*APP*/', () => app);
fs.writeFileSync('site/index.html', page);
console.log('Made site/index.html,', Math.round(page.length / 1024), 'KB');
