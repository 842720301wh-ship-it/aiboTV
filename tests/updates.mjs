import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { repo } from '../frontend/src/features/settings/release.js';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const next =
  'v' +
  version
    .split('.')
    .map((x, i) => (i === 2 ? Number(x) + 1 : x))
    .join('.');
const server = spawn('release/看剧吧.exe', ['test'], {
  windowsHide: true,
  env: { ...process.env, APPDATA: path.resolve('work/update-test') },
});
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const mobile of [true, false]) {
    const p = await browser.newPage(
      mobile
        ? {
            userAgent: 'Android KanjubaApp arm64-v8a',
            viewport: { width: 390, height: 844 },
          }
        : {},
    );
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    let data,
      calls = 0;
    await p.route('**/api/updates*', (r) => {
      calls++;
      return data === null
        ? r.fulfill({ status: 502, body: 'offline' })
        : r.fulfill({ json: data });
    });
    const assets = ['Kanjuba-arm64.apk', 'Kanjuba.exe'].map((name) => ({
      name,
      browser_download_url: repo + '/releases/download/' + next + '/' + name,
    }));
    const item = {
      tag_name: next,
      body: '新增设备配对和播放进度同步。\n优化小屏手机的选集布局。',
      assets,
    };
    const dialog = p.locator('.update-prompt');
    async function launch(response) {
      data = response;
      calls = 0;
      await p.goto('http://127.0.0.1:17628');
      await p.waitForSelector('.hero');
      await p.waitForTimeout(400);
      assert.equal(calls, 1);
    }
    await launch({ release: item });
    await dialog.waitFor();
    assert.equal(
      await dialog.locator('a').getAttribute('href'),
      assets[mobile ? 0 : 1].browser_download_url,
    );
    const bounds = await dialog.boundingBox();
    for (const action of await dialog.locator('button,a').all()) {
      const box = await action.boundingBox();
      assert.ok(
        box &&
          box.x >= bounds.x &&
          box.y >= bounds.y &&
          box.x + box.width <= bounds.x + bounds.width + 1 &&
          box.y + box.height <= bounds.y + bounds.height + 1,
      );
    }
    await p.screenshot({
      path: 'work/update-' + (mobile ? 'mobile' : 'desktop') + '.jpg',
    });
    await dialog.getByText('稍后再说').click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(new URL(p.url()).hash, '');
    await launch({ release: { tag_name: next } });
    await dialog.waitFor();
    assert.equal(
      await dialog.locator('a').getAttribute('href'),
      repo + '/releases/latest',
    );
    await p.goBack();
    await dialog.waitFor({ state: 'hidden' });
    for (const response of [
      null,
      { release: null },
      { release: { tag_name: 'v' + version } },
      { release: { tag_name: '0.9.1' } },
      { release: { tag_name: next + '-rc.1' } },
      { release: item, stale: true },
    ]) {
      await launch(response);
      assert.equal(await dialog.isVisible(), false);
    }
    assert.deepEqual(errors, []);
    console.log(mobile ? 'Android' : 'Windows', 'update cases passed');
    await p.close();
  }
} finally {
  await browser?.close();
  server.kill();
}
