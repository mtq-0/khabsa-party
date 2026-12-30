// Performance measurement: cold load of the home screen on a throttled "mid/low-end phone"
// (CPU 4x slowdown, 1.6 Mbps / 150 ms RTT) and frame rate of the animated home + drawing canvas.
import { chromium } from '@playwright/test';
const BASE = process.argv[2] ?? 'http://127.0.0.1:8787';
const b = await chromium.launch();
async function run(label, cpu, net) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (net) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  let bytes = 0;
  p.on('response', async (r) => {
    const l = Number(r.headers()['content-length'] ?? 0);
    bytes += l;
  });
  await p.addInitScript(() => sessionStorage.setItem('khabsa:intro', '1'));
  const t0 = Date.now();
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForSelector('.play-btn');
  const ready = Date.now() - t0;
  const m = await p.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
    const res = performance.getEntriesByType('resource');
    const js = res.filter((r) => r.name.endsWith('.js')).reduce((t, r) => t + r.transferSize, 0);
    const css = res.filter((r) => r.name.endsWith('.css')).reduce((t, r) => t + r.transferSize, 0);
    const font = res.filter((r) => r.name.includes('woff2')).reduce((t, r) => t + r.transferSize, 0);
    return { fcp: Math.round(fcp), dcl: Math.round(nav.domContentLoadedEventEnd), js, css, font, mem: performance.memory?.usedJSHeapSize ?? 0 };
  });
  const fps = await p.evaluate(() => new Promise((res) => {
    let n = 0;
    const t0 = performance.now();
    const f = () => (++n, performance.now() - t0 < 3000 ? requestAnimationFrame(f) : res(Math.round((n * 1000) / (performance.now() - t0))));
    requestAnimationFrame(f);
  }));
  console.log(`${label}: home interactive ${ready} ms, FCP ${m.fcp} ms, DCL ${m.dcl} ms, transferred JS ${(m.js / 1024).toFixed(0)} KB, CSS ${(m.css / 1024).toFixed(0)} KB, fonts ${(m.font / 1024).toFixed(0)} KB, JS heap ${(m.mem / 1048576).toFixed(1)} MB, idle home animation ${fps} fps`);
  await ctx.close();
}
await run('desktop (no throttling)', 1, false);
await run('low-end phone (CPU x4, 1.6 Mbps, 150 ms)', 4, true);
// drawing canvas frame rate while drawing
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
await p.setContent(`<canvas id=c width=780 height=585 style="width:390px"></canvas>`);
const r = await p.evaluate(async () => {
  const c = document.getElementById('c').getContext('2d');
  const pts = [];
  let n = 0;
  const t0 = performance.now();
  await new Promise((res) => {
    const f = () => {
      n++;
      pts.push(Math.random() * 780, Math.random() * 585);
      c.clearRect(0, 0, 780, 585);
      c.beginPath();
      c.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.stroke();
      performance.now() - t0 < 3000 ? requestAnimationFrame(f) : res();
    };
    requestAnimationFrame(f);
  });
  return { fps: Math.round((n * 1000) / (performance.now() - t0)), points: pts.length / 2 };
});
console.log(`canvas full redraw per frame: ${r.fps} fps with ${r.points} points (headless, no GPU)`);
await b.close();
