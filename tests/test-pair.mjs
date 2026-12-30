import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const server = spawn('work/windows/Service.exe', ['--desktop'], {
  windowsHide: true,
  env: { ...process.env, APPDATA: path.resolve('work/test-config') },
});
let b;
try {
  b = await chromium.launch({ channel: 'chrome', headless: true });
  const pc = await b.newPage({ viewport: { width: 1280, height: 860 } });
  const mobile = await b.newPage({
    userAgent: 'Mozilla/5.0 (Linux; Android 13) Chrome/130 Mobile',
    viewport: { width: 390, height: 844 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  for (const p of [pc, mobile]) {
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => console.log('ERROR', e.message));
    await p.goto('http://127.0.0.1:17630');
    await p.waitForSelector('.hero');
  }
  await pc.click('.secondary');
  await pc.locator('nav button:visible, footer button:visible').filter({ hasText: '我的' }).first().click();
  await mobile.locator('nav button:visible, footer button:visible').filter({ hasText: '我的' }).first().click();
  await mobile.waitForTimeout(600);
  await mobile.screenshot({ path: 'work/newsettings.jpg' });
  for (const [name, id] of [
    ['软件更新', 'update'],
    ['源码许可', 'license'],
    ['赞助', 'sponsor'],
    ['免责声明', 'rules'],
    ['联系我们', 'contact'],
  ]) {
    await mobile.getByText(name, { exact: true }).first().click();
    if (id === 'update')
      await mobile.waitForFunction(
        () => !document.body.innerText.includes('正在检查更新'),
      );
    await mobile.waitForTimeout(450);
    console.log(id, (await mobile.locator('.about').innerText()).slice(0, 98));
    await mobile.screenshot({ path: 'work/' + id + '.jpg' });
    if (id === 'contact' || id === 'sponsor') {
      const [download] = await Promise.all([
        mobile.waitForEvent('download'),
        mobile.locator('.about a[download]').click(),
      ]);
      assert.ok(await download.path());
    }
    if (id === 'contact') {
      await mobile.getByText('复制群号').click();
      assert.equal(
        await mobile.evaluate(() => navigator.clipboard.readText()),
        '345353411',
      );
    }
    await mobile.locator('.detail-title button').first().click();
    await mobile.waitForSelector('.support-link');
  }
  for (const p of [pc, mobile])
    await p.getByText('设备配对', { exact: true }).click();
  await pc.getByText('生成配对码', { exact: true }).click();
  await pc.waitForSelector('.note b');
  const ip = await pc.locator('.note div').first().innerText();
  const code = await pc.locator('.note b').innerText();
  await mobile.fill('.about input', ip);
  await mobile.locator('.cta').click();
  await mobile.waitForSelector('input[maxlength="6"]');
  assert.ok(
    (await pc.locator('.note').innerText()).includes(
      (await mobile.locator('.note').innerText()).slice(-8),
    ),
  );
  await mobile.fill('input[maxlength="6"]', code);
  await mobile.locator('.cta').click();
  await mobile.getByText('立即同步').waitFor();
  await pc.getByText('立即同步').waitFor();
  await mobile.getByText('立即同步').click();
  await mobile.waitForFunction(
    () => JSON.parse(localStorage.saved || '[]').length === 1,
  );
  console.log('paired, favorite synced');
  await mobile.screenshot({ path: 'work/paired.jpg' });
  await mobile.locator('nav button:visible, footer button:visible').filter({ hasText: '首页' }).first().click();
  await mobile.click('.secondary');
  await pc.waitForFunction(
    () => JSON.parse(localStorage.saved || '[]').length === 0,
  );
  console.log('removal synced');
  await mobile.click('.primary');
  await mobile.waitForFunction(
    () => document.querySelector('video').currentTime > 1,
    null,
    { timeout: 30000 },
  );
  await mobile.locator('.player button').first().click();
  await pc.waitForFunction(
    () => JSON.parse(localStorage.records || '[]')[0]?.time > 0,
  );
  console.log('progress synced');
  await pc.getByText('解除配对').click();
  await pc.getByText('生成配对码', { exact: true }).waitFor();
  console.log('unpaired');
} finally {
  await b?.close();
  server.kill();
}

