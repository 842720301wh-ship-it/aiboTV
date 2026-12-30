import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({channel:'chrome',args:['--disable-features=OverlayScrollbar'],ignoreDefaultArgs:['--hide-scrollbars']});
try {
  const p = await browser.newPage({userAgent:'Windows KanjubaDesktop',viewport:{width:1905,height:900}});
  p.setDefaultTimeout(7000); await p.addInitScript(()=>{Object.defineProperty(HTMLMediaElement.prototype,'src',{set(){}}); HTMLMediaElement.prototype.play=async()=>{};});
  await p.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'localhost') return r.abort();
    if (!u.pathname.startsWith('/api/')) return r.fulfill({path:'backend/internal/webui/dist'+(u.pathname==='/'?'/index.html':u.pathname)});
    const q = u.searchParams;
    if (q.has('providers')) return r.fulfill({json:['金鹰','红牛','如意','iKun','360']});
    const src=q.get('src') || '金鹰';
    const items=Array.from({length:32},(_,i)=>({src,id:String(i+1),name:'剧集'+i,type:'电视剧',year:'2026',remarks:'',lines:[],updated:String(i)}));
    if(q.get('wd') || q.has('ids')){
      items.length=1;
      items[0].name=q.get('wd') || '剧集'+(Number(q.get('ids'))-1);
      items[0].id=q.get('ids') || String(Number(q.get('wd').slice(2))+1);
      items[0].lines=src==='如意'?[]:[[{name:'01',url:'https://example.invalid/video.mp4'}]];
      if(src==='iKun') items[0].year='2020';
      if(src==='360') items.length=0;
    }
    return r.fulfill({json:{pages:1,items,categories:[]}});
  });
  p.on('pageerror',e=>console.log(e.message)); await p.goto('http://localhost:17630');
  const card=p.locator('main .card').first();
  await card.waitFor();
  const sizes=await p.evaluate(()=>[innerWidth-document.documentElement.clientWidth,innerWidth-document.querySelector('main.wrap').getBoundingClientRect().right]);
  console.log(sizes);
  assert.deepEqual(sizes,[0,16]);
  await card.click();
  await p.locator('.player .el-select:has([aria-label=切换片源])').first().click();
  await p.getByRole('option',{name:'红牛'}).waitFor();
  await p.getByText('正在查找其他片源…').waitFor({state:'hidden'});
  assert.deepEqual(await p.locator('.el-select-dropdown:visible [role=option]').allTextContents(),['金鹰','红牛']);
} finally { await browser.close(); }





