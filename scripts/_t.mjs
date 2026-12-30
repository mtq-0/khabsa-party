import { chromium } from '@playwright/test';
import WebSocket from 'ws';
const BASE = 'http://127.0.0.1:8787';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const guest = async (name) => {
  const r = await fetch(`${BASE}/api/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Khabsa': '1' }, body: JSON.stringify({ name }) });
  return r.headers.get('set-cookie').split(';')[0];
};
const hostCookie = await guest('المضيف');
const { code } = await (await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { Cookie: hostCookie, 'X-Khabsa': '1' } })).json();
const open = (cookie) => new Promise((res) => { const s = new WebSocket(`${BASE.replace('http', 'ws')}/ws/${code}`, { headers: { Cookie: cookie, Origin: BASE } }); s.on('open', () => res(s)); });
const host = await open(hostCookie);
for (const n of ['لينا', 'زيد']) await open(await guest(n));
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
await page.goto(BASE + '/settings');
await page.request.post(BASE + '/api/guest', { headers: { 'X-Khabsa': '1', 'Content-Type': 'application/json' }, data: { name: 'أنا' } });
await page.goto(`${BASE}/r/${code}`);
await page.waitForSelector('.lobby');
let n = 0;
const act = (a, p) => host.send(JSON.stringify({ t: 'act', id: `h${++n}`, a, p }));
for (const [game, settings, shot] of [['outsider-picture', { category: 'cartoons', rounds: 2 }, 'pic'], ['outsider', { category: 'movies', rounds: 3 }, 'word']]) {
  act('set-game', { game });
  act('settings', { game, settings });
  await sleep(300);
  act('start');
  await sleep(6500);
  await page.locator('.secret-card').first().click({ timeout: 8000 });
  await sleep(2000);
  await page.screenshot({ path: `/projects/sandbox/shots/tmdb-${shot}.png` });
  act('to-lobby');
  await sleep(800);
}
await b.close();
process.exit(0);
