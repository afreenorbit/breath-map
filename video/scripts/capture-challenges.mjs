/**
 * Real footage for the Sentry and Presage cuts (npm run dev in the repo):
 *   node scripts/capture-challenges.mjs live|game|agent|shots
 * live  -> public/rec/live.mp4   the live page with the live coach card, a URSing clip as the webcam and mic
 * game  -> public/rec/game.mp4   "Low and slow" with the same clip as the webcam
 * agent -> public/rec/agent.mp4  the coach agent running on a saved take (SESSION=<id>), then its run page
 * shots -> public/shots/*.png    2x stills of the pages the cuts show
 * Clip: URSing dataset (Zenodo 10.5281/zenodo.6404999, CC BY 4.0), made with ffmpeg into capture/acgn.{mjpeg,wav}.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const require = createRequire(new URL('../../package.json', import.meta.url));
const { chromium } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:5173'; // the Vite dev server (8787 serves the last build in dist/)
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const HERE = fileURLToPath(new URL('..', import.meta.url));
const REC = path.join(HERE, 'public/rec');
const SHOTS = path.join(HERE, 'public/shots');
const CAM = path.join(HERE, 'capture/acgn.mjpeg');
const MIC = path.join(HERE, 'capture/acgn.wav');
mkdirSync(REC, { recursive: true });

async function record(name, go) {
  const b = await chromium.launch({
    executablePath: CHROME,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${CAM}`, `--use-file-for-fake-audio-capture=${MIC}`, '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const dir = path.join(REC, `${name}-frames`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const frames = [];
  let cdp;
  const startRec = async () => {
    cdp = await page.context().newCDPSession(page);
    cdp.on('Page.screencastFrame', async (f) => {
      const file = path.join(dir, `f${String(frames.length).padStart(5, '0')}.jpg`);
      writeFileSync(file, Buffer.from(f.data, 'base64'));
      frames.push({ file, t: f.metadata.timestamp });
      await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080 });
  };
  const marks = await go(page, startRec);
  await cdp.send('Page.stopScreencast');
  const lines = [];
  for (let i = 0; i < frames.length; i++) {
    const d = i + 1 < frames.length ? frames[i + 1].t - frames[i].t : 0.1;
    lines.push(`file '${frames[i].file.replace(/\\/g, '/')}'`, `duration ${d.toFixed(4)}`);
  }
  writeFileSync(path.join(dir, 'list.txt'), lines.join('\n'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '16', path.join(REC, `${name}.mp4`)]);
  const t0 = frames[0]?.t ?? 0;
  writeFileSync(path.join(REC, `${name}.json`), JSON.stringify({ frames: frames.length, marks: Object.fromEntries(Object.entries(marks ?? {}).map(([k, v]) => [k, +(v - t0).toFixed(3)])) }, null, 1));
  console.log(name, frames.length, 'frames', marks);
  await b.close();
}

const now = () => Date.now() / 1000;
const mode = process.argv[2];

if (mode === 'live') {
  await record('live', async (page, startRec) => {
    const s = await (await fetch(`${BASE}/api/sessions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'URSing: ACGN (live coach)', lyrics: '' }) })).json();
    await page.goto(`${BASE}/#/live/${s.id}`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(2500);
    await startRec();
    await page.waitForTimeout(1200);
    const m = { start: now() };
    await page.getByRole('button', { name: /Start recording/ }).click();
    await page.waitForTimeout(36000);
    m.stop = now();
    await page.getByRole('button', { name: /Stop/ }).click();
    await page.waitForURL(/#\/report\//, { timeout: 240000 });
    m.report = now();
    await page.waitForTimeout(3500);
    console.log('session', s.id, page.url());
    return m;
  });
} else if (mode === 'game') {
  await record('game', async (page, startRec) => {
    await page.goto(`${BASE}/#/practice/camera`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    await page.locator('.check input[type=checkbox]').check();
    await startRec();
    await page.waitForTimeout(800);
    const m = { start: now() };
    await page.getByRole('button', { name: /Start the game/ }).click();
    await page.waitForTimeout(42000);
    m.stop = now();
    await page.getByRole('button', { name: /^Stop$/ }).click();
    await page.waitForTimeout(2500);
    return m;
  });
} else if (mode === 'agent') {
  // SESSION=<id of a saved take without a coach report>: the coach agent runs on it, then its own run page.
  await record('agent', async (page, startRec) => {
    await page.goto(`${BASE}/#/report/${process.env.SESSION}`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    await startRec();
    await page.waitForTimeout(800);
    const m = { start: now() };
    await page.getByRole('button', { name: /Analyse it now/ }).click();
    await page.getByRole('button', { name: /Print lyric sheet/ }).waitFor({ timeout: 90000 });
    m.report = now();
    await page.waitForTimeout(1500);
    const glide = (to, sec) => page.evaluate(([y, d]) => new Promise((done) => {
      const y0 = scrollY, t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / (d * 1000)); scrollTo(0, y0 + (y - y0) * (k * k * (3 - 2 * k))); if (k < 1) requestAnimationFrame(step); else done(); };
      requestAnimationFrame(step);
    }), [to, sec]);
    await glide(900, 2.5);
    await page.waitForTimeout(1500);
    m.marks = now();
    await page.goto(`${BASE}/#/agent`);
    await page.locator('.tool-steps').waitFor();
    m.runs = now();
    await page.waitForTimeout(1200);
    await glide(700, 2);
    await page.waitForTimeout(3000);
    m.end = now();
    return m;
  });
} else if (mode === 'shots') {
  const b = await chromium.launch({ executablePath: CHROME });
  const shot = async (name, hash, { w = 1920, h = 1080, full = true } = {}) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await p.goto(`${BASE}/${hash}`);
    console.log("url", p.url());
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: full });
    console.log('shot', name);
    await p.close();
  };
  for (const [n, h] of process.argv.slice(3).map((x) => x.split('='))) await shot(n, h);
  await b.close();
}
