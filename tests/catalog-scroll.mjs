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
    const pg = Number(url.searchParams.get('pg') || 1);
    calls++;
    if (pg === 5) {
      await p.waitForTimeout(500);
    } else if (pg > 1) {
      await p.waitForTimeout(100);
      await p.evaluate(() => {
        window.beforeAppend = Array.from(document.querySelectorAll('main article')).filter(el => el.getBoundingClientRect().bottom > 0 && el.getBoundingClientRect().top < innerHeight);
        window.marker = document.querySelector('.page-edge');
      });
    }
    await route.fulfill({ json: { pages: 5, items: Array.from({length: 160}, (_,i) => ({
      src: '金鹰', id: String(pg*1000+i), name: '剧集'+pg+'-'+i,
      updated: String(pg), type: '电视剧', remarks: '', year: '2026', pic: 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=', lines: [],
    })) } });
  });
  await p.goto('http://localhost:17630');
  await p.locator('main .card').first().waitFor();
  const positions = {};
  for (const name of ['发现','首页','发现','首页']) {
    const current = name === '发现' ? '首页' : '发现';
    if (!positions[current]) {
      for (let i = 2; i <= 4; i++) {
        await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await p.waitForFunction(i => Array.from(document.querySelectorAll('main .card strong'))
          .some(el => el.textContent.startsWith('剧集' + i + '-')), i, { timeout: 4000 });
        await p.waitForTimeout(200);
        assert.ok(await p.evaluate(() => window.beforeAppend.length && window.beforeAppend.every(el => el.isConnected)));
        assert.ok(await p.evaluate(() => window.marker === document.querySelector('.page-edge')));
      }
      await p.evaluate(tab => {
        window.savedCards ??= {};
        window.savedCards[tab] = document.querySelector('main article');
      }, current);
      positions[current] = await p.evaluate(()=>window.scrollY);
    }
    const count = await p.locator('main article').count();
    const elapsed = await p.evaluate(async name=>{
      const before = performance.now();
      Array.from(document.querySelectorAll('header nav button')).find(el=>el.textContent.trim()===name).click();
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      return Math.round(performance.now()-before);
    },name);
    console.log(name,count,elapsed);
    assert.ok(count > 0 && count < 120);
    await p.waitForFunction(y=>Math.abs(scrollY-y)<2 && document.querySelector('main .card strong'),positions[name] || 0,{timeout:3000});
    if (positions[name]) {
      assert.ok(await p.evaluate(tab => window.savedCards[tab].isConnected, name));
    }
  }
  assert.equal(calls,7);
  await p.evaluate(() => {
    window.changes = 0;
    new MutationObserver(entries => window.changes += entries.length)
      .observe(document.querySelector('main .grid'), { childList:true, subtree:true });
  });
  await p.waitForTimeout(1000);
  assert.equal(calls,7);
  assert.equal(await p.evaluate(() => window.changes),0);
  await p.locator('header nav button').filter({hasText:'发现'}).click();
  await p.evaluate(()=>window.scrollTo(0,0));
  await p.waitForFunction(()=>document.querySelector('main .card strong')?.textContent==='剧集1-0');
  await p.setViewportSize({width:1100,height:720});
  await p.locator('[aria-label="切换布局"]').click();
  await p.waitForFunction(()=>document.querySelector('main .compact')?.scrollHeight > 5000);
  await p.evaluate(()=>window.scrollTo(0,4000));
  await p.waitForFunction(()=>Array.from(document.querySelectorAll('main article')).some(el=>{
    const rect = el.getBoundingClientRect();
    return rect.top < 350 && rect.bottom > 150;
  }));
  await p.evaluate(()=>window.scrollTo(0,0));
  await p.waitForFunction(()=>document.querySelector('main .card strong')?.textContent==='剧集1-0');
  // Leave Discover with page 5 in flight. Its detached grid must remain
  // unchanged until we return, then consume the response exactly once.
  const request = p.waitForRequest(r => r.url().includes('pg=5'));
  await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await request;
  await p.evaluate(() => {
    window.hiddenGrid = document.querySelector('main .grid');
    document.querySelector('header nav button').click();
  });
  await p.waitForFunction(() => !window.hiddenGrid.isConnected);
  await p.waitForTimeout(750);
  assert.equal(await p.evaluate(() => window.hiddenGrid.textContent.includes('剧集5-')), false);
  await p.locator('header nav button').filter({hasText:'发现'}).click();
  await p.waitForFunction(() => window.hiddenGrid.textContent.includes('剧集5-'), null, {timeout:3000});
  assert.equal(calls,8);
} finally { await browser.close(); }
