import { chromium } from 'playwright-core';
import { mobilePage } from './mumu.mjs';
import assert from 'node:assert/strict';
process.env.NO_PROXY = '127.0.0.1,localhost';
const b = await chromium.connectOverCDP('http://127.0.0.1:19321');
const d = b.contexts()[0].pages()[0];
const m = await mobilePage();
try {
  await d.reload();
  await d.locator('.primary').waitFor();
  await m.evaluate(() => {
    location.reload();
  });
  await m.waitForTimeout(2200);
  await m.locator('.primary').click();
  await m.waitForSelector('.transfer', { timeout: 20000 });
  await m.waitForFunction(
    () => document.querySelector('video')?.readyState >= 2,
    null,
    { timeout: 45000 },
  );
  const title = await m.evaluate(
    () => document.querySelector('.theater h2').innerText,
  );
  await m.locator('.transfer button:last-child').click();
  await d.getByText('接收播放').waitFor({ timeout: 16000 });
  await d.getByText('接收播放').click();
  await d.waitForFunction(
    () => document.querySelector('video')?.readyState >= 2,
    null,
    { timeout: 55000 },
  );
  assert.equal(await d.locator('.theater h2').first().innerText(), title);
  console.log('配对投播通过', title);
  for (const [p, name] of [
    [m, 'mobile'],
    [d, 'desktop'],
  ]) {
    await p.evaluate(() => document.querySelector('video').pause());
    await p.waitForTimeout(500);
    await p.screenshot({ path: 'work/preview/' + name + '-player.png' });
    await p.locator('.player button').first().click();
  }
} finally {
  m.close();
  await b.close();
}
