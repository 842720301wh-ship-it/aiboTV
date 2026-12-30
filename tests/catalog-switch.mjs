import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { build } from 'vite';
const { output } = await build({
  root: 'frontend', logLevel: 'error', build: { write: false },
});
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const p = await browser.newPage({ userAgent: 'Mozilla/5.0 KanjubaDesktop', viewport: { width: 1905, height: 900 } });
  await p.route('http://localhost:17630/**', route => {
    const path = new URL(route.request().url()).pathname.slice(1) || 'index.html';
    const asset = output.find(x => x.fileName === path);
    if (!asset) return route.abort();
    const contentType = path.endsWith('.js') ? 'text/javascript'
      : path.endsWith('.css') ? 'text/css' : 'text/html';
    return route.fulfill({ contentType, body: asset.code ?? asset.source });
  });
  let calls = 0;
  await p.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.endsWith('/catalog')) return route.fulfill({ json: {} });
    if (url.searchParams.has('providers')) return route.fulfill({ json: ['金鹰'] });
    if (url.searchParams.has('categories')) return route.fulfill({ json: { categories: [] } });
    const id = String(++calls);
    await new Promise(resolve => setTimeout(resolve, 350));
    await route.fulfill({ json: { items: [{
      src: '金鹰', id, name: '测试剧集' + id, updated: '', type: '电视剧',
      remarks: '', year: '2026', pic: '/logo.svg', lines: [],
    }] } });
  });
  await p.goto('http://localhost:17630');
  const tab = name => p.locator('header nav button').filter({ hasText: name }).click();
  const card = id => p.locator('.card').filter({ hasText: '测试剧集' + id }).first().waitFor({ timeout: 5000 });
  await card(1);
  await tab('发现');
  await card(1);
  await tab('追剧');
  await tab('首页');
  await card(1);
  await tab('发现');
  await card(1);
  assert.equal(calls, 1);
  await p.locator('[aria-label="刷新"]').first().click();
  await card(2);
  assert.equal(calls, 2);
} finally {
  await browser.close();
}
