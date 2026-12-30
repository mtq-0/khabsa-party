// node scripts/shot.mjs <url> <out.png> [width] [height] [fullPage]
import { chromium } from '@playwright/test';
const [url, out, w = '1280', h = '800', full = '1'] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
p.on('pageerror', (e) => console.error('PAGEERROR', e.message));
p.on('console', (m) => m.type() === 'error' && console.error('CONSOLE', m.text()));
await p.goto(url, { waitUntil: 'networkidle' });
await p.waitForTimeout(600);
await p.screenshot({ path: out, fullPage: full === '1' });
await b.close();
