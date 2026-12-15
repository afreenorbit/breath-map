/**
 * Screenshots of the Coach training work, with the app running (npm start):
 *   node scripts/adaption/shoot.mjs <name> [hash] [baseUrl]   (CHROME_PATH picks a Chromium if Playwright's own is missing)
 * Saves docs/screenshots/<name>.png of the page at #/training (or the hash given), full page.
 */
import { fileURLToPath } from 'node:url';
const mod = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const { chromium } = mod.default ?? mod;
const [name = 'coach-training', hash = '#/training', base = 'http://localhost:8787'] = process.argv.slice(2);
const out = fileURLToPath(new URL(`../../docs/screenshots/${name}.png`, import.meta.url));
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(`${base}/${hash}`);
await page.waitForTimeout(1200);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log('saved', out);
