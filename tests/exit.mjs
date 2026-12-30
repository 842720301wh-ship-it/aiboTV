import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
process.env.NO_PROXY = '127.0.0.1,localhost';
const b = await chromium.connectOverCDP('http://127.0.0.1:19321');
const p = b.contexts()[0].pages()[0];
try {
  await p.waitForSelector('article');
  console.log(
    await p.evaluate(() => [
      location.href,
      !!window.chrome?.webview,
      !!document.querySelector('.exit-dialog'),
    ]),
  );
  const ask = () =>
    execFileSync('pwsh', [
      '-NoProfile',
      '-Command',
      '(Get-Process Preview | Where-Object Path -eq "$PWD\\work\\preview\\Preview.exe").CloseMainWindow()',
    ]);
  ask();
  await p.waitForSelector('.exit-dialog', { timeout: 5000 });
  await p.waitForTimeout(500);await p.screenshot({ path: 'work/preview/close.png' });
  await p.keyboard.press('Escape');
  await p.locator('.exit-dialog').waitFor({ state: 'hidden' });
  console.log('关闭弹窗取消通过');
  if (process.argv.includes('--exit')) {
    ask();
    await p.locator('.exit-dialog .el-dialog__footer button').first().click();
    await p.waitForEvent('close', { timeout: 5000 }).catch(() => {});
    console.log('退出结果', p.isClosed());
  }
} finally {
  await b.close();
}

