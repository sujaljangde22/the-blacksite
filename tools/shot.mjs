// Headless screenshots of the running dev server, using the installed Google Chrome.
// node tools/shot.mjs --url http://localhost:5173/dev/tiles.html --out /tmp/a.png
//   [--size 1440x810] [--wait 1500] [--keys "KeyW:400,wait:200,KeyE"] [--eval "js expression"] [--eval-after "js"]
import { chromium } from 'playwright-core';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const [w, h] = arg('size', '1440x810').split('x').map(Number);
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: w, height: h } });
page.on('console', (m) => console.log(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => console.log(`[pageerror] ${e.stack ?? e.message}`));
await page.goto(arg('url', 'http://localhost:5173/'), { waitUntil: 'load' });
await page.waitForTimeout(Number(arg('wait', '1500')));
if (arg('eval')) console.log('eval:', JSON.stringify(await page.evaluate(arg('eval'))));
for (const step of (arg('keys', '') || '').split(',').filter(Boolean)) {
  const [key, ms] = step.split(':');
  if (key === 'wait') await page.waitForTimeout(Number(ms));
  else {
    await page.keyboard.down(key);
    await page.waitForTimeout(Number(ms ?? 60));
    await page.keyboard.up(key);
    await page.waitForTimeout(60);
  }
}
if (arg('eval-after')) console.log('eval-after:', JSON.stringify(await page.evaluate(arg('eval-after'))));
if (arg('out')) await page.screenshot({ path: arg('out') });
await browser.close();
