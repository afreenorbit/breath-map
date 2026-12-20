// QA stills: bundle once, render the given frames of a composition, tile them into one contact sheet.
// node scripts/stills.mjs SentryCut 60,180,300 [out/qa/sentry]
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [id, list, dirArg] = process.argv.slice(2);
const frames = list.split(',').map(Number);
const dir = path.resolve(dirArg ?? `out/qa/${id}`);
fs.mkdirSync(dir, { recursive: true });
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts') });
const browserExecutable = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const composition = await selectComposition({ serveUrl, id, inputProps: { bgm: false }, browserExecutable });
const files = [];
for (const frame of frames) {
  const output = path.join(dir, `f${String(frame).padStart(5, '0')}.jpg`);
  await renderStill({ serveUrl, composition, frame, output, imageFormat: 'jpeg', jpegQuality: 85, inputProps: { bgm: false }, browserExecutable, chromiumOptions: { gl: 'angle' } });
  files.push(output);
  console.log('still', frame);
}
// contact sheet, 4 across, each 480x270, frame number burned in
const cols = 4;
const inputs = files.flatMap((f) => ['-i', f]);
const lab = files.map((f, i) => `[${i}:v]scale=480:270,drawtext=fontfile='C\\:/Windows/Fonts/arial.ttf':text='${frames[i]}':x=8:y=8:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6[v${i}]`).join(';');
const rows = Math.ceil(files.length / cols);
const layout = files.map((_, i) => `${(i % cols) * 480}_${Math.floor(i / cols) * 270}`).join('|');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', `${lab};${files.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${files.length}:layout=${layout}:fill=black[o]`, '-map', '[o]', '-frames:v', '1', path.join(dir, 'sheet.jpg')]);
console.log('sheet', path.join(dir, 'sheet.jpg'), `${cols}x${rows}`);
