// Plays the whole game in headless Chrome with the bot, taking screenshots and measuring frame times.
// node tools/play.mjs --out dir [--route long|short] [--from storage --save file.json] [--every 8] [--size 1440x810]
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const out = arg('out', '/tmp/play'), [w, h] = arg('size', '1440x810').split('x').map(Number), every = Number(arg('every', '8'));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
const problems = new Set();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.add(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => problems.add(`[pageerror] ${e.stack ?? e.message}`));
await page.goto(arg('url', 'http://localhost:5173/'), { waitUntil: 'load' });
if (arg('save')) { const s = readFileSync(arg('save'), 'utf8'); await page.evaluate((v) => localStorage.setItem('blacksite.save.v1', v), s); await page.reload({ waitUntil: 'load' }); }
await page.waitForTimeout(2500);
const choices = arg('route', 'long') === 'long'
  ? { office: 'duct', security: 'code', lasers: 'lit', pumps: 'valves', secret: true, logs: true }
  : { office: 'door', security: 'duct', lasers: 'dark', pumps: 'terminal', secret: false, logs: false };
await page.evaluate(async ([c, from, cont]) => {
  if (cont) bs.app.continueGame(); else bs.app.newGame();
  await new Promise((r) => setTimeout(r, 1500));
  const { play } = await import('/dev/play.ts');
  window.report = play(bs.game, c, from);
  window.frames = []; let last = performance.now();
  const f = (t) => { window.frames.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
}, [choices, arg('from', 'start'), !!arg('save')]);
let n = 0, room = '', stuck = 0, was = '';
for (;;) {
  await page.waitForTimeout(every * 1000);
  const r = await page.evaluate(() => ({ ...window.report, log: window.report.log.slice(-1), save: localStorage.getItem('blacksite.save.v1') }));
  const name = `${String(++n).padStart(3, '0')}-${r.room}.png`;
  await page.screenshot({ path: `${out}/${name}` });
  if (r.room !== room && r.save) { writeFileSync(`${out}/save-${r.room}.json`, r.save); room = r.room; }
  console.log(`${name} ${r.where} ${r.stats.time?.toFixed(0)}s caught ${r.stats.caught} spotted ${r.stats.spotted} ${r.log[0] ?? ''}`);
  const now = r.where + r.log[0] + r.stats.time; stuck = now === was ? stuck + 1 : 0; was = now;
  if (r.done || r.error || r.over === 'caught' || stuck > 5) { console.log(r.done ? 'DONE' : `STOPPED ${r.error} over=${r.over}`); break; }
}
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/end.png` });
const f = (await page.evaluate(() => window.frames)).sort((a, b) => a - b);
console.log(`frames ${f.length}, median ${f[f.length >> 1].toFixed(1)} ms, 99% under ${f[Math.floor(f.length * 0.99)].toFixed(1)} ms, worst ${f.at(-1).toFixed(0)} ms`);
for (const p of problems) console.log(p);
await browser.close();
