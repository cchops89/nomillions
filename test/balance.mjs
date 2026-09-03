// NOMILLIONS balance probe — flies the REAL update() at fixed dt, a few steps per animation
// frame so the chart's price scale (which collisions are measured against) keeps up.
// Policies: none = launch and never tap; timer = tap every 1.4s like a human; greedy = tap
// whenever falling with a charge in hand.
import { chromium } from 'playwright-core';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://localhost:8160/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__g && window.__g.chart && window.__g.rows.length > 10, null, { timeout: 25000 });
await page.waitForTimeout(800);
await page.locator('#terminal').scrollIntoViewIfNeeded();
async function run(policy, power = 1, elev = 45) {
  return page.evaluate(({ policy, power, elev }) => new Promise(res => {
    const g = window.__g.game;
    g.arm(true); g.startAim(); g.launch(power, elev);
    let t = 0, lastTap = 0, steps = 0;
    function tick() {
      for (let i = 0; i < 4 && g.state === 'flight'; i++) {
        g.update(1 / 60); t += 1 / 60; steps++;
        const n = g.N;
        if (policy === 'timer' && t - lastTap > 1.4) { lastTap = t; g.doSlam(); }
        if (policy === 'greedy' && n.vy < 0 && n.y > 0.4 && g.slams > 0) g.doSlam();
        if (t > 90) g.finish();
      }
      if (g.state === 'flight') requestAnimationFrame(tick);
      else { const r = { policy, peak: g.peakMc, mult: g.peakMc / g.mcapAt(0), smashed: g.smashed, candles: g.rows.length, air: t }; g.reset(true); res(r); }
    }
    requestAnimationFrame(tick);
  }), { policy, power, elev });
}
const fmt = v => v >= 1e9 ? '$'+(v/1e9).toFixed(2)+'B' : v >= 1e6 ? '$'+(v/1e6).toFixed(2)+'M' : '$'+(v/1e3).toFixed(0)+'K';
for (const policy of ['none', 'timer', 'greedy']) {
  const rs = [];
  for (let i = 0; i < 3; i++) rs.push(await run(policy));
  const avg = k => rs.reduce((a, r) => a + r[k], 0) / rs.length;
  console.log(`${policy.padEnd(7)} peak avg ${fmt(avg('peak')).padEnd(9)} range ${fmt(Math.min(...rs.map(r=>r.peak)))}–${fmt(Math.max(...rs.map(r=>r.peak)))}  x${avg('mult').toFixed(0)}  jeets ${avg('smashed').toFixed(0)}  candles ${avg('candles').toFixed(0)}  air ${avg('air').toFixed(1)}s`);
}
await browser.close();
