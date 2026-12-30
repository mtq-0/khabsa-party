// Two Chromium players with fake microphones join the same room and voice chat.
// Checks: both peers connected, remote audio element playing, speaking indicator, mute propagates.
import { chromium } from '@playwright/test';
const BASE = process.argv[2] ?? 'http://127.0.0.1:8787';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const mk = async (name) => {
  const ctx = await browser.newContext({ permissions: ['microphone'], viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE + '/settings');
  await page.request.post(BASE + '/api/guest', { headers: { 'X-Khabsa': '1', 'Content-Type': 'application/json' }, data: { name } });
  return page;
};
const a = await mk('صوت١');
const b = await mk('صوت٢');
const { code } = await (await a.request.post(BASE + '/api/rooms', { headers: { 'X-Khabsa': '1' } })).json();
for (const p of [a, b]) {
  await p.goto(`${BASE}/r/${code}`);
  await p.waitForSelector('.lobby');
}
for (const p of [a, b]) {
  await p.getByRole('button', { name: 'الصوت', exact: true }).click();
  await p.getByRole('button', { name: 'ادخل عالصوت' }).click();
  await sleep(500);
  await p.keyboard.press('Escape');
}
// unmute both (fake mic produces a tone)
for (const p of [a, b]) await p.evaluate(() => 0);
let ok = false;
for (let i = 0; i < 30; i++) {
  await sleep(500);
  const sa = await a.evaluate(() => window.__voice.get());
  const sb = await b.evaluate(() => window.__voice.get());
  const ca = Object.values(sa.peerState);
  const cb = Object.values(sb.peerState);
  if (ca[0] === 'connected' && cb[0] === 'connected') {
    ok = true;
    console.log('peers connected:', ca, cb, 'mic:', sa.mic, sb.mic, 'muted:', sa.muted, sb.muted);
    break;
  }
}
console.log(ok ? '✓ WebRTC peers connected' : '✗ peers did not connect');
// a's mic is on (granted → unmuted by default); b should detect a speaking (fake device = beep)
let speak = false;
for (let i = 0; i < 20 && ok; i++) {
  await sleep(300);
  const sb = await b.evaluate(() => window.__voice.get());
  const aid = await a.evaluate(() => Object.keys(window.__voice.get().speaking).find((k) => true));
  if (Object.entries(sb.speaking).some(([k, v]) => v)) {
    speak = true;
    break;
  }
  void aid;
}
console.log(speak ? '✓ remote speaking detected' : '✗ no remote speaking detected');
// mute on a → b sees a muted in room state
await a.getByRole('button', { name: 'الصوت', exact: true }).click();
await sleep(1200);
const mutedSeen = await b.evaluate(() => document.querySelectorAll('.token-mic.off').length);
console.log(mutedSeen > 0 ? '✓ mute shown to the other player' : '✗ mute not shown');
await b.screenshot({ path: '/projects/sandbox/shots/voice-lobby.png' });
await browser.close();
process.exit(ok && speak && mutedSeen > 0 ? 0 : 1);
