import { chromium } from 'playwright-core';
import { mobilePage } from './mumu.mjs';
import assert from 'node:assert/strict';
process.env.NO_PROXY = '127.0.0.1,localhost';
const b = await chromium.connectOverCDP('http://127.0.0.1:19321');
const d = b.contexts()[0].pages()[0];
const m = await mobilePage();
try {
  await d.mouse.move(20, 500);
  for (const [p, name] of [
    [d, 'desktop'],
    [m, 'mobile'],
  ]) {
    await p.locator('.logo').first().click();
    await p.waitForSelector('.showcase .peek', { timeout: 15000 });
    await p.waitForTimeout(2900);
    const info = () =>
      p.evaluate(() => [
        document.querySelector('.hero h1').innerText,
        document
          .querySelector('.peek.after')
          .getAttribute('aria-label')
          .slice(4),
        document
          .querySelector('.peek.before')
          .getAttribute('aria-label')
          .slice(4),
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ]);
    const a = await info();
    console.log(name, a);
    assert.equal(a[3], a[4]);
    await p.screenshot({ path: 'work/preview/' + name + '-carousel.png' });
    await p.waitForTimeout(6600);
    const next = await info();
    assert.notEqual(next[0], a[0]);
    await p.locator('.peek.before').click();
    await p.waitForTimeout(400);
    const prev = await info();
    assert.equal(prev[0], next[2]);
    await p.locator('.peek.after').click();
    assert.equal((await info())[0], next[0]);
    console.log('自动轮播及前后切换通过');
  }
} finally {
  m.close();
  await b.close();
}
