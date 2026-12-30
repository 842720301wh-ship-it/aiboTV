import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const server = spawn('work/windows/Service.exe', ['--desktop'], {
  windowsHide: true,
  env: { ...process.env, APPDATA: path.resolve('work/desktop-test') }
});
const browser = await chromium.launch({channel:'chrome',headless:true});
try {
  const pages = [];
  for (const mobile of [false,true]) {
    const p = await browser.newPage({
      userAgent: mobile ? 'Android KanjubaApp' : 'Windows KanjubaDesktop',
      viewport: mobile ? {width:375,height:812} : {width:1280,height:760}
    });
    pages.push(p);
    p.setDefaultTimeout(7500);
    p.on('pageerror',e=>console.log(e.message));
    await p.route('**/api/updates*',r=>r.fulfill({json:{release:null}}));
    const requests=[];
    await p.route('**/api/catalog**',r=>{
      const pg = Number(new URL(r.request().url()).searchParams.get('pg'));
      requests.push(pg);
      return r.fulfill({json:{pages:2,items:Array.from({length:30},(_,i)=>({
        name:'电影'+i,id:pg*100+i,remarks:'正片',type:'电影',year:2026
      }))}});
    });
    await p.goto('http://127.0.0.1:17630');
    await p.locator('nav').getByText('电影').click();
    await p.getByText('最新科幻片').click();
    await p.locator('article').nth(29).waitFor();
    await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));
    await p.locator('article').nth(59).waitFor();
    assert.equal((await p.locator('header').first().boundingBox()).y,0);
    assert.deepEqual(requests,[1,2]);
    await p.locator('nav button:visible, footer button:visible').filter({ hasText: '我的' }).first().click();
    await p.getByText('设备配对',{exact:true}).click();
  }
  const [pc, phone]=pages;
  await pc.getByText('生成配对码').click();
  const qr=await pc.locator('img[alt="配对二维码"]').getAttribute('src');
  await phone.evaluate(async src=>{
    const img=new Image();
    img.src=src;
    await img.decode();
    const c=document.createElement('canvas');
    c.width=c.height=360;
    const ctx=c.getContext('2d');
    navigator.mediaDevices.getUserMedia=async()=>{
      const stream=c.captureStream(10);
      setInterval(()=>ctx.drawImage(img,0,0),100);
      return stream;
    };
  },qr);
  await phone.getByText('扫一扫').click();
  await phone.getByText('解除配对').waitFor();
  await phone.getByText('解除配对').click();
  console.log('Sticky header, infinite scroll and camera simulation passed');
} finally {
  await browser.close();
  server.kill();
}
