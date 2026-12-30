import {testClip} from './test-clip.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
process.env.NO_PROXY='127.0.0.1,localhost'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
const p=await b.newPage()
p.setDefaultTimeout(20000)
p.on('pageerror',e=>console.error(e.message))
const item={id:'7',src:'测试',name:'缓存回归',year:'2026',type:'短片',pic:'/logo.svg',remarks:'正片',updated:'',lines:[[{name:'正片',url:'http://127.0.0.1:17630/check.webm'}]]}
await p.route('**/api/catalog**',r=>r.fulfill({json:r.request().url().includes('providers=1')?['测试']:{items:[item],pages:1}}))
await p.route('**/api/updates*',r=>r.fulfill({json:{release:null}}))
await p.goto('http://127.0.0.1:17630')
const bytes=await testClip(p)
assert(bytes.length>200,'录像未生成有效帧');await p.route('**/check.webm',r=>r.fulfill({contentType:'video/webm',body:Buffer.from(bytes)}))
await p.locator('.primary').click()
await p.getByText('缓存本集').click()
await p.waitForFunction(()=>JSON.parse(localStorage['local-videos']||'[]').length>0)
await p.locator('.player button').first().click()
await p.locator('nav').getByText('我的').click()
await p.locator('summary').first().click()
await p.context().setOffline(true)
await p.locator('details label button').first().click()
await p.waitForTimeout(1400);console.log(bytes.length,await p.evaluate(()=>{const v=document.querySelector('video');return [v?.videoWidth,v?.src,v?.error?.message,document.querySelector('.player')?.innerText]}));await p.waitForFunction(()=>document.querySelector('video')?.videoWidth===160)
assert(await p.locator('video').evaluate(v=>v.src.startsWith('blob:')))
console.log('测试视频保存和断网播放通过')
}finally{await b.close()}



