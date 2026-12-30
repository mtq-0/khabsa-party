// Visual tour: a real browser (host) + socket bots; screenshots of menus and every game's phases.
// usage: node scripts/tour.mjs [baseUrl] [outDir] [width] [height] [games...]
import { chromium } from '@playwright/test';
import WebSocket from 'ws';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] ?? 'http://127.0.0.1:8787';
const OUT = process.argv[3] ?? '/projects/sandbox/shots/tour';
const W = Number(process.argv[4] ?? 390);
const H = Number(process.argv[5] ?? 844);
const ONLY = process.argv.slice(6);
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

async function bot(name, code) {
  const r = await fetch(`${BASE}/api/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Khabsa': '1' }, body: JSON.stringify({ name }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/ws/${code}`, { headers: { Cookie: cookie, Origin: BASE } });
  const b = { ws, state: null, n: 0 };
  ws.on('message', (d) => {
    const m = JSON.parse(String(d));
    if (m.t === 'state') b.state = m.room;
  });
  await new Promise((res) => ws.on('open', res));
  b.act = (a, p, k) => ws.send(JSON.stringify({ t: 'act', id: `${name}${++b.n}`, a, p, k }));
  return b;
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: 'ar', hasTouch: W < 700 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && !m.text().includes('favicon') && errors.push(`console: ${m.text()}`));
page.on('dialog', (d) => d.accept());
let shot = 0;
const snap = async (name) => {
  await sleep(450);
  await page.screenshot({ path: `${OUT}/${String(++shot).padStart(3, '0')}-${name}.png`, fullPage: false });
};

await page.goto(BASE);
await sleep(1200);
await snap('intro');
await page.mouse.click(W / 2, H / 2);
await sleep(600);
await snap('home-guest');
await page.getByRole('button', { name: 'يلا نلعب!' }).click({ force: true });
await sleep(400);
await snap('onboard-sheet');
await page.getByLabel('اسمك').first().fill('مضيف');
await page.getByRole('button', { name: 'يلا!' }).click();
await sleep(800);
await snap('play-sheet');
await page.getByRole('button', { name: 'غرفة جديدة' }).click();
await page.waitForURL(/\/r\//);
const code = page.url().split('/r/')[1];
await sleep(1000);
await snap('lobby-alone');
const bots = [];
for (const n of ['لينا', 'أبو سمير', 'ريم', 'زيد']) bots.push(await bot(n, code));
await sleep(800);
for (const b of bots.slice(0, 2)) b.act('ready', { on: true });
await sleep(600);
await snap('lobby-full');

const games = ONLY.length ? ONLY : ['outsider', 'odd-question', 'outsider-picture', 'outsider-draw', 'most-likely', 'taboo', 'speed-quiz', 'draw-guess', 'innocent-suspect', 'believe-lie', 'cursed-word', 'drawing-chaos', 'secret-mission', 'court', 'auction', 'same-brain', 'make-laugh', 'five-seconds', 'my-people', 'eyewitness'];
const botMoves = (g, me) => {
  const others = g.players.filter((p) => p !== me);
  const t = { target: others[0] };
  return [['seen'], ['ready'], ['vote', t], ['answer', { text: 'برتقال' }], ['answer', { choice: 1 }], ['lie', { text: 'كاسة شاي ' + me.slice(0, 3) }], ['caption', { text: 'لما الأم تشوفك ' + me.slice(0, 2) }], ['text', { text: 'جمل بيسبح' }], ['clue', { text: 'سخن' }], ['bid', { amount: (g.high?.amount ?? 0) + 50 }], ['judge', { ok: true }], ['claim']];
};
for (const gid of games) {
  // host picks the game through the UI
  await page.locator('.lobby-cover').click();
  await sleep(500);
  if (gid === games[0]) await snap('game-picker');
  const { GAMES } = await import('../src/shared/games.ts');
  await page.locator('.sheet .game-card', { hasText: GAMES[gid].name }).first().click();
  await sleep(500);
  if (gid === games[0]) {
    await page.getByRole('button', { name: 'الإعدادات' }).click();
    await sleep(400);
    await snap('settings-sheet');
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: /يلا نبلّش|بدنا/ }).click();
  await sleep(1200);
  await snap(`${gid}-countdown`);
  await sleep(3200);
  await snap(`${gid}-intro`);
  await sleep(2400);
  for (let i = 0; i < 4; i++) {
    // bots act so the screens show real content
    for (const b of bots) {
      const g = b.state?.game;
      if (!g) continue;
      for (const [a, p] of botMoves(g, b.state.me)) b.act(`g:${a}`, p, g.key);
    }
    await sleep(700);
    const card = page.locator('.secret-card:not(.open)').first();
    if (await card.count()) await card.click().catch(() => {});
    await snap(`${gid}-p${i + 1}`);
    const skip = page.getByRole('button', { name: 'تخطّى (المضيف)' });
    if (await skip.count()) await skip.click().catch(() => {});
    else {
      const next = page.locator('.g-screen .btn.tomato').last();
      if (await next.count()) await next.click().catch(() => {});
    }
    await sleep(600);
  }
  // finish quickly
  for (let i = 0; i < 60; i++) {
    const st = bots[0].state;
    if (st?.stage === 'results') break;
    const skip = page.getByRole('button', { name: 'تخطّى (المضيف)' });
    if (await skip.count()) await skip.click({ timeout: 1000 }).catch(() => {});
    for (const b of bots) {
      const g = b.state?.game;
      if (g) for (const [a, p] of botMoves(g, b.state.me)) b.act(`g:${a}`, p, g.key);
    }
    await sleep(350);
  }
  await sleep(1200);
  await snap(`${gid}-results`);
  await page.getByRole('button', { name: 'لعبة ثانية' }).click().catch(() => {});
  await sleep(800);
}
// menus
for (const [path, name] of [['/games', 'games'], ['/games/court', 'game-rules'], ['/studio', 'studio'], ['/profile', 'profile'], ['/friends', 'friends'], ['/leaderboard', 'leaderboard'], ['/settings', 'settings'], ['/', 'home-user']]) {
  await page.goto(BASE + path);
  await sleep(900);
  await snap(name);
}
console.log('shots:', shot, 'errors:', errors.length);
for (const e of [...new Set(errors)].slice(0, 15)) console.log(' ', e);
for (const b of bots) b.ws.close();
await browser.close();
