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
// SHOOT_CLICK clicks a button by its text, SHOOT_FILL types into the first text box (e.g. a search).
if (process.env.SHOOT_CLICK) { await page.getByRole('tab', { name: new RegExp(process.env.SHOOT_CLICK) }).first().click(); await page.waitForTimeout(800); }
if (process.env.SHOOT_FILL) { await page.getByRole('textbox').first().fill(process.env.SHOOT_FILL); await page.waitForTimeout(900); }
await page.screenshot({ path: out, fullPage: process.env.SHOOT_FULL !== '0' });
await browser.close();
console.log('saved', out);
