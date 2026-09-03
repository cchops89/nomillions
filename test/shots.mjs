// NOMILLIONS — drives the real page through a launch and saves screenshots.
// playwright-core + system Chrome, real timing. Every player-facing transition is done by
// clicking/dragging the REAL DOM; the bridge is only used to read state.
import { chromium } from 'playwright-core';

const URL = process.env.URL || 'http://localhost:8160/';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const W = +(process.env.W || 1280), H = +(process.env.H || 900), P = process.env.PREFIX || 'test/shot-';
const out = []; let fails = 0;
const ok = (n, c, x = '') => { if (!c) fails++; out.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`); };

const browser = await chromium.launch({ executablePath: CHROME, headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-logging=stderr'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/jup\.ag|fonts\.g/i.test(m.text() + ((m.location && m.location()) || {}).url)) errors.push('CONSOLE ' + m.text()); });

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__g && window.__g.chart && window.__g.rows.length > 10, null, { timeout: 25000 });
await page.waitForTimeout(1200);
ok('boots with chart data', true);
await page.screenshot({ path: P + 'hero.png' });
if (process.env.QUICK) { await browser.close(); console.log('quick shot saved'); process.exit(0); }
await page.locator('#terminal').scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await page.screenshot({ path: P + 'terminal.png' });

// arm via the real button
await page.click('#bonkToggle');
await page.waitForTimeout(600);
const armed = await page.evaluate(() => document.getElementById('chartStage').classList.contains('armed') && window.__g.game.state);
ok('bonk toggle arms → aim', armed === 'aim', String(armed));
await page.screenshot({ path: P + 'armed.png' });

// real drag on the game canvas: pull back-and-down from the middle of the stage
const box = await page.locator('#game').boundingBox();
const cx = box.x + box.width * 0.5, cy = box.y + box.height * 0.5;
await page.mouse.move(cx, cy); await page.mouse.down();
for (let i = 1; i <= 12; i++) { await page.mouse.move(cx - 11 * i, cy + 9 * i); await page.waitForTimeout(16); }
await page.screenshot({ path: P + 'pull.png' });
await page.mouse.up();
await page.waitForTimeout(150);
ok('drag + release launches', await page.evaluate(() => window.__g.game.state) === 'flight');
// tap once mid-air to slam
await page.waitForTimeout(900);
await page.screenshot({ path: P + 'flight.png' });
await page.mouse.click(cx, cy);
await page.waitForTimeout(700);
await page.screenshot({ path: P + 'slam.png' });
// let it play out, tapping every 1.4s
// headless swiftshader runs the sim well under real time, so wait on STATE, not a count
for (let i = 0; i < 120; i++) {
  const st = await page.evaluate(() => window.__g.game.state);
  if (st !== 'flight') break;
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(1400);
}
const done = await page.evaluate(() => ({ state: window.__g.game.state, peak: window.__g.game.peakMc, smashed: window.__g.game.smashed, rows: window.__g.game.rows.length, tail: window.__g.rows.slice(-3).map(r => r.time) }));
ok('run finishes with a card', done.state === 'done' && (await page.locator('#gCard.show').count()) === 1, JSON.stringify(done));
ok('fake candles ride the real tail (ascending times)', done.tail[0] < done.tail[1] && done.tail[1] < done.tail[2], done.tail.join(','));
await page.screenshot({ path: P + 'done.png' });
await page.click('#gcReset');
await page.waitForTimeout(500);
ok('back to reality clears the run', await page.evaluate(() => window.__g.game.rows.length === 0 && !document.getElementById('chartStage').classList.contains('armed')));
// the overlay must actually be blank — the first build left the last frame painted (frozen jeets)
ok('overlay canvas cleared after back to reality', await page.evaluate(() => {
  const c = document.getElementById('game'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i]) return false;
  return true;
}));
ok('no page errors', errors.length === 0, errors.slice(0, 4).join(' | '));
await browser.close();
console.log(out.join('\n'));
console.log(`\n${out.length - fails}/${out.length} passed`);
process.exit(fails ? 1 : 0);
