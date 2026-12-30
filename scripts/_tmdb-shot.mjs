import { chromium } from '@playwright/test';
import WebSocket from 'ws';
const BASE = 'http://127.0.0.1:8787';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
page.on('dialog', (d) => d.accept());
await page.goto(BASE + '/settings');
await page.request.post(BASE + '/api/guest', { headers: { 'X-Khabsa': '1', 'Content-Type': 'application/json' }, data: { name: 'مضيف' } });
const { code } = await (await page.request.post(BASE + '/api/rooms', { headers: { 'X-Khabsa': '1' } })).json();
await page.goto(`${BASE}/r/${code}`);
await page.waitForSelector('.lobby');
const ws = [];
for (const n of ['لينا', 'زيد', 'ريم']) {
  const r = await fetch(`${BASE}/api/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Khabsa': '1' }, body: JSON.stringify({ name: n }) });
  const s = new WebSocket(`${BASE.replace('http', 'ws')}/ws/${code}`, { headers: { Cookie: r.headers.get('set-cookie').split(';')[0], Origin: BASE } });
  await new Promise((res) => s.on('open', res));
  ws.push(s);
}
const host = new WebSocket(`${BASE.replace('http', 'ws')}/ws/${code}`, { headers: { Cookie: (await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join('; '), Origin: BASE } });
await new Promise((res) => host.on('open', res));
let n = 0;
const act = (a, p) => host.send(JSON.stringify({ t: 'act', id: `h${++n}`, a, p }));
for (const [game, settings, shot] of [['outsider-picture', { category: 'cartoons', rounds: 1 }, 'pic'], ['outsider', { category: 'movies', rounds: 1 }, 'word']]) {
  act('set-game', { game });
  act('settings', { game, settings });
  await sleep(300);
  act('start');
  await sleep(7000);
  await page.locator('.secret-card').first().click();
  await sleep(1500);
  await page.screenshot({ path: `/projects/sandbox/shots/tmdb-${shot}.png` });
  act('to-lobby');
  await sleep(800);
}
await b.close();
process.exit(0);
