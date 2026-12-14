/**
 * Takes the README screenshots of every page. The sample song is coached by the real Groq agent
 * when GROQ_API_KEY is set on the server (otherwise by the rule coach).
 *   npm run build && npm start        (in one terminal)
 *   npx playwright install chromium   (once)
 *   node scripts/screenshots.mjs [baseUrl]
 * Set PLAYWRIGHT_MODULE to a path if playwright isn't installed in this project.
 * FAKE_VIDEO (an .mjpeg or .y4m file) and FAKE_AUDIO (a .wav) replace the browser's test camera and mic for the
 * live take, e.g. a URSing singer; LIVE_TITLE names it and LIVE_SECONDS sets how long to sing (default 3.5).
 * The report the live take produces is then saved as live-report.png.
 * Set REPORT_ID to a saved session (e.g. from ursing:check --save-session) to show its report instead of the sample.
 */
const mod = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const { chromium } = mod.default ?? mod;
const base = process.argv[2] ?? 'http://localhost:8787';
// fileURLToPath, not .pathname, so Windows gets C:\... rather than /C:/...
const { fileURLToPath } = await import('node:url');
const out = fileURLToPath(new URL('../docs/screenshots/', import.meta.url));

const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
  ...(process.env.FAKE_VIDEO ? [`--use-file-for-fake-video-capture=${process.env.FAKE_VIDEO}`] : []),
  ...(process.env.FAKE_AUDIO ? [`--use-file-for-fake-audio-capture=${process.env.FAKE_AUDIO}`] : [])] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('page error:', e.message));
page.on('console', (m) => m.type() === 'error' && console.error('console:', m.text()));

const reportId = process.env.REPORT_ID;
const demo = reportId ? undefined : await (await fetch(`${base}/api/demo?coach=agent`, { method: 'POST' })).json();
if (demo) console.log('sample coached by', demo.coach?.by, demo.coach?.run?.outcome ?? '');
const reportHash = `#/report/${reportId ?? demo.id}`;
const lyrics = demo?.lyrics ?? 'Amazing grace, how sweet the sound\nThat saved a wretch like me\nI once was lost, but now am found\nWas blind, but now I see';
const shots = [
  ['home', '#/', true],
  ['how-it-works', '#/how', true],
  ['impact', '#/impact', true],
  ['sing-setup', '#/setup', false],
  ['report', reportHash, true],
  ['breath-trainer', '#/practice', false],
  ['progress', '#/progress', false],
  ['sessions', '#/sessions', false],
  ['privacy', '#/privacy', false],
  ['agent-runs', '#/agent', true],
];
for (const [name, hash, full] of shots) {
  await page.goto(`${base}/${hash}`);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}${name}.png`, fullPage: full });
  console.log('saved', name);
}
// Live page with the browser's fake camera (or FAKE_VIDEO).
const liveFile = Boolean(process.env.FAKE_VIDEO);
const liveMs = Number(process.env.LIVE_SECONDS ?? 3.5) * 1000;
const liveBody = liveFile ? { title: process.env.LIVE_TITLE ?? 'Live take', lyrics: '' } : { title: 'Amazing Grace', lyrics };
const s = await (await fetch(`${base}/api/sessions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(liveBody) })).json();
await page.goto(`${base}/#/live/${s.id}`);
await page.waitForTimeout(500);
await page.getByRole('button', { name: /Start recording/ }).click();
await page.waitForTimeout(liveMs);
await page.screenshot({ path: `${out}live.png` });
console.log('saved live');
await page.getByRole('button', { name: /Stop/ }).click();
if (liveFile) {
  // The take is analysed (and coached) before the app opens its report.
  await page.waitForURL(/#\/report\//, { timeout: 180_000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}live-report.png`, fullPage: true });
  console.log('saved live-report');
} else await page.waitForTimeout(3000);
// Phone size report.
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${base}/${reportHash}`);
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}report-mobile.png`, fullPage: false });
console.log('saved report-mobile');
await browser.close();
