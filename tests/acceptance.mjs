import { chromium } from 'playwright-core';
import { mobilePage } from './mumu.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
process.env.NO_PROXY = '127.0.0.1,localhost';
const browser = await chromium.connectOverCDP('http://127.0.0.1:19321');
const d = browser.contexts()[0].pages()[0];
const m = await mobilePage();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shot = (p, n) => p.screenshot({ path: 'work/preview/' + n + '.png' });
const state = (p) =>
  p.evaluate(() =>
    ['saved', 'records'].map((key) =>
      JSON.parse(localStorage.getItem(key) || '[]').map((x) => [
        x.id,
        x.src,
        x.time ?? null,
      ]),
    ),
  );
async function navigate(p, name) {
  await p.evaluate(() => {
    if (document.querySelector('.exit-dialog'))
      document.querySelector('.exit-dialog .el-dialog__headerbtn').click();
  });
  for (let i = 0; i < 3; i++) {
    if (
      !(await p.evaluate(() => !!document.querySelector('.page-bar,.player')))
    )
      break;
    await p.evaluate(() => history.back());
    await wait(600);
  }
  await p
    .locator('nav:visible button,footer:visible button')
    .filter({ hasText: name })
    .first()
    .click();
  await wait(500);
}
try {
  for (const [p, label] of [
    [d, 'windows'],
    [m, 'android'],
  ]) {
    await navigate(p, '发现');
    await p.waitForSelector('.filter-row .fold', { timeout: 15000 });
    await p.waitForSelector('article');
    const check = () =>
      p.evaluate(() => [
        document.documentElement.clientWidth,
        document.documentElement.scrollWidth,
        document.querySelectorAll('article').length,
      ]);
    const initial = await check();
    console.log(label, initial);
    assert.equal(initial[0], initial[1]);
    await p.locator('.filter-row .fold').first().click();
    assert(await p.evaluate(() => !!document.querySelector('.choices.open')));
    await p.locator('.filter-row .fold').first().click();
    await shot(p, label + '-discovery');
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await wait(5500);
    const after = await check();
    console.log('滚动后', after);
    assert(after[2] > initial[2]);
  }
  await navigate(m, '首页');
  await wait(3000);
  await m.locator('.secondary').first().click();
  await wait(7200);
  assert.deepEqual(await state(m), await state(d));
  console.log('手机收藏变更已同步到电脑');
  await navigate(d, '首页');
  await wait(2500);
  await d.locator('.secondary').click();
  await wait(7100);
  assert.deepEqual(await state(m), await state(d));
  console.log('电脑收藏变更已同步到手机');
  await navigate(d, '我的');
  await shot(d, 'density');
  await navigate(m, '我的');
  await shot(m, 'personal');
  await d.locator('.shortcuts button:nth-child(3)').click();
  await wait(700);
  await shot(d, 'paired');
  await navigate(d, '发现');
  await d.locator('article').first().waitFor();
  const title = '心诉';
  await d.locator('form input').fill(title);
  await d.locator('form input').press('Enter');
  await d.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('.origin')).some((x) =>
        x.innerText.includes('·'),
      ),
    null,
    { timeout: 30000 },
  );
  console.log('实搜同片多源聚合通过');
  await shot(d, 'search');
  execFileSync('pwsh', [
    '-NoProfile',
    '-Command',
    '(Get-Process Preview | Where-Object Path -eq "$PWD\\work\\preview\\Preview.exe").CloseMainWindow()',
  ]);
  await d.locator('.exit-dialog').waitFor({ timeout: 5000 });
  await wait(550);await shot(d, 'close');
  await d.keyboard.press('Escape');
  await d.locator('.exit-dialog').waitFor({ state: 'hidden' });
  console.log('退出弹窗取消通过');
} finally {
  m.close();
  await browser.close();
}

