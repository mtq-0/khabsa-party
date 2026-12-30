// Renders the brand mark / OG image from the art lab into public/.
import { chromium } from '@playwright/test';
const base = process.argv[2] ?? 'http://localhost:5174';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 512, height: 512 } });
await p.goto(`${base}/lab.html?v=icon`, { waitUntil: 'networkidle' });
for (const s of [512, 192]) {
  await p.setViewportSize({ width: 512, height: 512 });
  const buf = await p.locator('svg').first().screenshot({ omitBackground: true });
  const q = await b.newPage({ viewport: { width: s, height: s } });
  await q.setContent(`<img src="data:image/png;base64,${buf.toString('base64')}" style="width:${s}px;height:${s}px;display:block">`);
  await q.screenshot({ path: `public/icon-${s}.png`, omitBackground: true });
  await q.close();
}
const svg = await p.locator('svg').first().evaluate((e) => e.outerHTML);
const fs = await import('node:fs');
fs.writeFileSync('public/favicon.svg', svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"').replace(/ width="512" height="512"/, ''));
await p.setViewportSize({ width: 1200, height: 630 });
await p.goto(`${base}/lab.html?v=og`, { waitUntil: 'networkidle' });
await p.waitForTimeout(500);
await p.screenshot({ path: 'public/og.png' });
await b.close();
