// Run with a local seekable MP4 of at least ten seconds.
import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const clip=readFileSync(process.argv[2])
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
for(const width of [1366,390]) {
 const desktop=width>900
 const p=await browser.newPage({viewport:{width,height:800},hasTouch:!desktop,userAgent:desktop?'Mozilla/5.0 KanjubaDesktop':'Mozilla/5.0 Android'})
 p.setDefaultTimeout(12000)
 p.on('pageerror',e=>console.error(e.message))
 await p.addInitScript(()=>{
   localStorage.setItem('kanjuba.r18','yes')
   localStorage.setItem('kanjuba.r18.mask','yes')
   window.chrome.webview={addEventListener(){},removeEventListener(){},postMessage(){}}
 })
 let tickets=0
 await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   const headers={'Access-Control-Allow-Origin':'*'}
   const categories=['旅行','摄影','城市','自然','音乐','生活','运动','纪录片','风景','海洋','街拍']
   if(u.pathname==='/videos')return r.fulfill({headers,json:{categories,total:12,items:Array.from({length:12},(_,id)=>({id:id+1,title:'城市漫游 · 日落时分 '+(id+1),date:1798590000,bytes:156000000,duration:60,categories:[categories[id%categories.length]]}))}})
   if(u.pathname.startsWith('/play/'))return r.fulfill({headers,json:{path:'/video/'+String(++tickets).padStart(36,'0')}})
   if(u.pathname.startsWith('/video/')){
     const start=Number(r.request().headers().range?.match(/bytes=(\d+)/)?.[1]||0)
     return r.fulfill({status:206,contentType:'video/mp4',headers:{...headers,'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+(clip.length-1)+'/'+clip.length},body:clip.subarray(start)})
   }
   if(u.hostname!=='127.0.0.1')return r.abort()
   if(u.pathname.startsWith('/api/'))return r.fulfill({json:{items:[],sources:[]}})
   return r.fulfill({path:path.resolve('backend/internal/webui/dist',u.pathname==='/'?'index.html':u.pathname.slice(1))})
 })
 await p.goto('http://127.0.0.1:17628/')
 await p.locator('button:visible').filter({hasText:'起飞'}).first().click()
 await p.locator('main .grid .card').first().waitFor()
 assert.equal(await p.getByText('频道视频',{exact:true}).count(),0)
 await p.screenshot({path:'work/channel-'+width+'.png'})
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
 if(desktop)assert.ok(await p.locator('.window-buttons').evaluate(el=>el.getBoundingClientRect().right>innerWidth-20))
 await p.locator('main .grid .card').first().click()
 await p.waitForFunction(()=>document.querySelector('video')?.currentTime>.1)
 const video=p.locator('video')
 await video.evaluate(v=>{v.pause();window.seeks=0;v.onseeking=()=>window.seeks++})
 const {x,y,width:w,height:h}=await p.locator('.timeline').boundingBox()
 if(desktop){
   await p.mouse.move(x+6,y+h/2)
   await p.mouse.down()
   await p.mouse.move(x+w*.65,y+h/2,{steps:20})
   assert.equal(await p.evaluate(()=>window.seeks),0)
   await p.mouse.up()
 } else {
   const session=await p.context().newCDPSession(p)
   const touch=(type,left)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:left?[{x:left,y:y+h/2}]:[]})
   await touch('touchStart',x+6)
   for(let i=1;i<=20;i++)await touch('touchMove',x+6+(w*.65-6)*i/20)
   assert.equal(await p.evaluate(()=>window.seeks),0)
   await touch('touchEnd')
 }
 await p.waitForFunction(()=>{const v=document.querySelector('video');return !v.seeking&&v.currentTime>v.duration*.6})
 assert.equal(await p.evaluate(()=>window.seeks),1)
 await video.evaluate(v=>{v.src='data:video/mp4,invalid'})
 await p.waitForFunction(()=>{const v=document.querySelector('video');return !v.paused&&!v.seeking&&v.currentTime>v.duration*.6})
 assert.equal(tickets,2)
 await p.locator('.theater aside .episodes button').first().waitFor()
 await p.screenshot({path:'work/player-reuse-'+width+'.png'})
 await p.locator('.player .flight-tag').first().click()
 await p.locator('.facets .choices button.on').filter({hasText:'旅行'}).waitFor()
 console.log(width,'seek and recovery passed')
 await p.close()
}
}finally{await browser.close()}
