import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const server = process.env.USE_PREVIEW
  ? null
  : spawn('work/windows/Service.exe', ['--desktop'], {
      windowsHide: true,
      env: { ...process.env, APPDATA: path.resolve('work/ui-test') },
    });
let b;
try {
  b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({
    userAgent: 'Mozilla/5.0 (Linux; Android 13) Chrome/130 Mobile',
    isMobile: true,
    hasTouch: true,
  });
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => console.log(e.message));
  await p.addInitScript(() => {
    localStorage.auto = 'false';
    localStorage.resume = 'false';
  });
  await p.route('**/api/updates*', (r) =>
    r.fulfill({ json: { release: null } }),
  );
  await p.route('**/api/catalog**', (r) =>
    r.request().url().includes('providers=1')
      ? r.fulfill({ json: ['金鹰'] })
      : r.fulfill({
          json: {
            items: [
              {
                id: '1',
                src: '金鹰',
                name: '测试剧集',
                year: '2026',
                updated: '',
                type: '电视剧',
                remarks: '',
                pic: '/logo.svg',
                lines: [
                  Array.from({ length: 36 }, (_, i) => ({
                    name: '第' + (i + 1) + '集',
                    url: '/missing.mp4',
                  })),
                ],
              },
            ],
          },
        }),
  );
  await p.route('**/missing.mp4', (r) => {});
  await p.goto('http://127.0.0.1:17630');
  await p.waitForSelector('.hero');
  for (const [width, height] of [
    [280, 653],
    [320, 568],
    [360, 640],
    [375, 812],
    [390, 844],
    [412, 915],
    [430, 932],
    [600, 960],
    [768, 1024],
    [820, 1180],
    [1024, 768],
    [568, 320],
    [844, 390],
    [932, 430],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(240);
    const check = async (name) => {
      const bad = await p.evaluate(() => {
        const errors = [];
        for (const el of document.querySelectorAll(
          'html,.top,.player,.theater,.episodes,.el-drawer__body,.page-bar,nav,.hero,.about,.tabs',
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push([el.className, el.scrollWidth, el.clientWidth]);
        }
        return errors;
      });
      assert.deepEqual(bad, [], 'overflow ' + width + ' ' + name);
      if ([320, 390, 768, 844].includes(width))
        await p.screenshot({ path: 'work/' + name + width + '.jpg' });
    };
    await check('screen');
    await p.locator('nav button:visible, footer button:visible').filter({ hasText: '我的' }).first().click();
    await p.waitForSelector('.support-link');
    await p.waitForTimeout(400);
    await check('prefs');
    assert.ok(await p.locator('.el-switch').count());
    await p.getByText('源码许可', { exact: true }).click();
    await p.waitForSelector('.about');
    await check('license');
    assert.equal(await p.locator('.el-drawer').count(), 0);
    assert.equal(await p.locator('.personal-content .about').count(), 1);
    await p.locator('nav button:visible, footer button:visible').filter({ hasText: '首页' }).first().click();
    await p.locator('.primary').click();
    await p.waitForSelector('.episodes button');
    await check('play');
    await p
      .locator('video')
      .evaluate((v) => v.dispatchEvent(new Event('ended')));
    await p.waitForTimeout(50);
    assert.equal(await p.locator('.episodes .on').innerText(), '第2集');
    await p.locator('.player button').first().click();
    await p.waitForSelector('.player', { state: 'hidden' });
    console.log(width, height, 'ok');
  }
} finally {
  await b?.close();
  server?.kill();
}

