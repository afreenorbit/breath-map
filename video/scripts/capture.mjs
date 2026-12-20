/**
 * Captures the real app for the video: 2x full-page screenshots, element boxes (layout.json)
 * and a recording of the live page with a video file as the webcam.
 *   node scripts/capture.mjs <reportId> <cam.mjpeg> <mic.wav>   (app running on :8787)
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(new URL('../../package.json', import.meta.url));
const { chromium } = require('playwright');
const BASE = 'http://localhost:8787';
const OUT = fileURLToPath(new URL('../public/shots/', import.meta.url));
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const [reportId, cam, mic] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });

const post = async (p) => (await fetch(BASE + p, { method: 'POST' })).json();
const ONLY_LIVE = process.env.ONLY_LIVE === '1';
const sample = ONLY_LIVE ? null : await post('/api/demo?coach=agent');
if (sample) console.log('sample', sample.id, sample.coach?.by, sample.coach?.run?.outcome, sample.coach?.marks?.length, 'marks');

const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const layout = {};

async function shot(name, hash, { w = 1920, h = 1080, scale = 2, full = true, wait = 1200 } = {}) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  await page.goto(`${BASE}/${hash}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(wait);
  // Freeze looping animations so the texture is stable.
  await page.addStyleTag({ content: '*{caret-color:transparent!important}' });
  const pageH = await page.evaluate(() => document.documentElement.scrollHeight);
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.card, .stats, .stat, .report-head, h1, h2, h3, .btn, nav, header')].map((el) => {
    const r = el.getBoundingClientRect();
    const label = (el.querySelector('h1,h2,h3')?.textContent || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    return { tag: el.tagName.toLowerCase(), cls: el.className?.toString?.() ?? '', label, x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) };
  }));
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: full });
  layout[name] = { pageH: full ? pageH : h, w, boxes };
  console.log('shot', name, pageH);
  await page.close();
}

if (!ONLY_LIVE) {
await shot('home', '#/');
await shot('setup', '#/setup');
await shot('report-real', `#/report/${reportId}`);
await shot('report-sample', `#/report/${sample.id}`);
await shot('agent', '#/agent');
await shot('how', '#/how');
await shot('practice', '#/practice');
await shot('progress', '#/progress');
await shot('drill', `#/drill/${sample.id}/1`);
await shot('privacy', '#/privacy');
await shot('report-phone', `#/report/${sample.id}`, { w: 390, h: 844, scale: 3, full: false });
writeFileSync(path.join(OUT, 'layout.json'), JSON.stringify({ sampleId: sample.id, ...layout }, null, 1));
}

// Live page recorded with the singer's video as the webcam (CDP screencast frames -> ffmpeg).
if (cam && mic) {
  const { execFileSync } = await import('node:child_process');
  const lb = await chromium.launch({ executablePath: CHROME, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${cam}`, `--use-file-for-fake-audio-capture=${mic}`] });
  const page = await lb.newPage({ viewport: { width: 1920, height: 1080 } });
  const frameDir = path.join(OUT, 'rec');
  mkdirSync(frameDir, { recursive: true });
  const s = await (await fetch(`${BASE}/api/sessions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'URSing: ACGN (live)', lyrics: '' }) })).json();
  await page.goto(`${BASE}/#/live/${s.id}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2500);
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    const file = path.join(frameDir, `f${String(frames.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ file, t: f.metadata.timestamp });
    await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1920, maxHeight: 1080 });
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /Start recording/ }).click();
  await page.waitForTimeout(26000);
  await page.getByRole('button', { name: /Stop/ }).click();
  await page.waitForURL(/#\/report\//, { timeout: 180000 });
  await page.waitForTimeout(3000);
  await cdp.send('Page.stopScreencast');
  // Concat list with real frame durations -> constant 30 fps mp4.
  const lines = [];
  for (let i = 0; i < frames.length; i++) {
    const d = i + 1 < frames.length ? frames[i + 1].t - frames[i].t : 0.1;
    lines.push(`file '${frames[i].file.replace(/\\/g, '/')}'`, `duration ${d.toFixed(4)}`);
  }
  writeFileSync(path.join(frameDir, 'list.txt'), lines.join('\n'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(frameDir, 'list.txt'), '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '18', path.join(OUT, 'live.mp4')]);
  console.log('live recorded', frames.length, 'frames, session', s.id, 'report', page.url());
  await lb.close();
}
await browser.close();
