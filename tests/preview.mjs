import { mobilePage } from './mumu.mjs';
process.env.NO_PROXY = 'localhost,127.0.0.1';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const sessions = [];
async function connect(port) {
  const b = await chromium.connectOverCDP('http://127.0.0.1:' + port, {
    timeout: 8000,
  });
  sessions.push(b);
  const p = b
    .contexts()[0]
    .pages()
    .find((x) => x.url().startsWith('http://127.0.0.1:176'));
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => console.error(e.message));
  console.log(
    port,
    p.url(),
    await p.evaluate(() => [
      innerWidth,
      innerHeight,
      document.body.scrollWidth,
      document.querySelectorAll('article').length,
    ]),
  );
  return p;
}
const click = (p, s) => p.locator(s).first().click();
const close = async (p) => {
  if (await p.locator('.player').count()) await click(p, '.player button');
  while (await p.locator('.preferences:visible').count()) {
    await click(p, '.page-bar button');
    await p.waitForTimeout(500);
  }
};
const nav = async (p, t) =>
  p
    .locator('nav:visible button,footer:visible button')
    .filter({ hasText: t })
    .first()
    .click();
const shot = (p, name) =>
  p.screenshot({ path: 'work/preview/' + name + '.png', timeout: 12000 });
async function pair(d, m) {
  for (const p of [d, m]) {
    await close(p);
    await nav(p, '我的');
    await click(p, '.shortcuts button:nth-child(3)');
    await p.waitForTimeout(600);
  }
  if (
    (await d.getByText('生成配对码').count()) ||
    (await d.getByText('重新生成').count())
  ) {
    await click(d, '.about .cta');
    await d.waitForTimeout(1500);
    const code = await d.locator('.note b').innerText();
    const addr = await d.locator('.note div').allTextContents();
    const mark = (await d.locator('.note').innerText()).match(/[A-F0-9]{8}/)[0];
    let match = false;
    for (const ip of addr) {
      await m.locator('.about input').first().fill(ip);
      await click(m, '.about .cta');
      await m.waitForSelector('.about .note,.about [role=alert]', {
        timeout: 15000,
      });
      if (
        (await m.locator('.note').allTextContents()).join('').includes(mark)
      ) {
        match = true;
        break;
      }
    }
    assert(match, '配对识别码不匹配或无法连接');
    await m.locator('[placeholder="6 位配对码"]').fill(code);
    await click(m, '.about .cta');
  }
  await m.getByText('立即同步').waitFor();
  await click(d, '.about .cta');
  await d.getByText('已连接').waitFor();
  console.log('paired');
  for (const p of [m, d]) await close(p);
}
async function play(p, name) {
  await close(p);
  await nav(p, '首页');
  await p.waitForSelector('.primary', { timeout: 20000 });
  await p.waitForTimeout(3000);
  await shot(p, name + '-home');
  await click(p, '.primary');
  await p.waitForSelector('.episodes button', { timeout: 20000 });
  assert.equal(await p.locator('video[controls]').count(), 0);
  await p
    .waitForFunction(
      () =>
        document.querySelector('video')?.currentTime > 1 &&
        document.querySelector('video').videoWidth > 0,
      null,
      { timeout: 35000 },
    )
    .catch(() => {});
  console.log(
    name,
    await p.evaluate(() => {
      const v = document.querySelector('video');
      return [
        v.currentTime,
        v.duration,
        v.videoWidth,
        document.querySelector('aside .el-select')?.innerText,
        document.querySelector('.overlay')?.innerText,
      ];
    }),
  );
  await p.locator('video').evaluate((v) => v.pause());
  await p.waitForTimeout(350);
  await shot(p, name + '-player');
  assert(
    await p
      .locator('video')
      .evaluate((v) => v.currentTime > 0 && v.videoWidth > 0),
  );
  await p.locator('video').evaluate((v) => v.pause());
  await p.locator('[aria-label="倍速"]').selectOption('1.5');
  assert.equal(await p.locator('video').evaluate((v) => v.playbackRate), 1.5);
  await p.locator('.timeline').evaluate((el) => {
    el.value = el.max * 0.3;
    el.dispatchEvent(new Event('input'));
  });
  await p.waitForTimeout(700);
  await close(p);
}
try {
  const d = await connect(19321);
  if (process.argv[2] === 'pc') await play(d, 'desktop');
  else {
    const m = await mobilePage();
    sessions.push(m);
    console.log(
      await m.evaluate(() => [
        innerWidth,
        innerHeight,
        document.body.scrollWidth,
        document.querySelectorAll('article').length,
      ]),
    );
    if (process.argv[2] === 'mobile') await play(m, 'mobile');
    else {
      await pair(d, m);
      await nav(d, '首页');
      await d.waitForSelector('.secondary');
      await d.waitForTimeout(2500);
      if (!(await d.locator('.secondary').innerText()).includes('已'))
        await click(d, '.secondary');
      await d.waitForTimeout(1200);
      await nav(m, '我的');
      await click(m, '.shortcuts button:nth-child(3)');
      await click(m, '.about .cta');
      await m.waitForTimeout(800);
      const state = (p) =>
        p.evaluate(() =>
          [localStorage.saved, localStorage.records].map((v) =>
            JSON.parse(v || '[]').map((x) => [x.src, x.id, x.time ?? null]),
          ),
        );
      assert.deepEqual(await state(m), await state(d));
      console.log(
        '同步一致',
        (await state(m)).map((x) => x.length),
      );
      await close(m);
    }
  }
} finally {
  for (const b of sessions) await b.close();
}
