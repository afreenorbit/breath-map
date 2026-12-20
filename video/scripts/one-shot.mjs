// node scripts/one-shot.mjs <name> <hash>  -> public/shots/<name>.png (2x, full page) + layout boxes into layout.json
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(new URL('../../package.json', import.meta.url));
const { chromium } = require('playwright');
const [name, hash] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
await p.goto('http://localhost:8787/#/' + hash.replace(/^#?\/?/, ''));
await p.evaluate(() => document.fonts.ready);
await p.waitForTimeout(1500);
const pageH = await p.evaluate(() => document.documentElement.scrollHeight);
const boxes = await p.evaluate(() => [...document.querySelectorAll('.card, .stats, .stat, h1, h2, h3, .btn')].map((el) => { const r = el.getBoundingClientRect(); return { tag: el.tagName.toLowerCase(), cls: String(el.className), label: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50), x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; }));
await p.screenshot({ path: new URL(`../public/shots/${name}.png`, import.meta.url).pathname.slice(1), fullPage: true });
const f = new URL('../public/shots/layout.json', import.meta.url);
const L = JSON.parse(readFileSync(f, 'utf8')); L[name] = { pageH, w: 1920, boxes }; writeFileSync(f, JSON.stringify(L, null, 1));
console.log(name, pageH, boxes.filter((x) => /stat|card|h[123]/.test(x.cls + x.tag)).map((x) => `${x.tag}.${x.cls.slice(0, 12)} ${x.x},${x.y} ${x.w}x${x.h} ${x.label.slice(0, 30)}`).join('\n'));
await b.close();
