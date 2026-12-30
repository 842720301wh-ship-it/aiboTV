import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']})
try{
 const p=await b.newPage()
 const url=process.argv[2]
 assert.equal(new URL(url).hostname,'127.0.0.1')
 await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(u.origin!==url)return r.abort()
   if(u.pathname.startsWith('/api/')&&!u.pathname.startsWith('/api/ltx/'))return r.fulfill({json:{items:[],sources:[]}})
   return r.continue()
 })
 p.on('response',r=>{if(r.url().includes('/api/ltx/'))console.log(new URL(r.url()).pathname,r.status(),r.headers()['content-range'])})
 // Exercise the local streaming endpoint independently of the removed catalog UI.
 await p.goto(url)
 const id=await p.evaluate(async()=>{
   const post=path=>fetch('/api/ltx/'+path,{method:'POST',headers:{'X-LTX':'1'}})
   const {Items}=await (await post('directory?section=有码&page=1')).json()
   const response=await post('start?code='+encodeURIComponent(Items[0].Code))
   if(!response.ok)throw Error('Local stream failed')
   const id=(await response.text()).trim()
   const v=document.createElement('video')
   v.muted=true
   v.src='/api/ltx/stream?id='+encodeURIComponent(id)
   document.body.append(v)
   await v.play()
   return id
 })
 await p.waitForFunction(()=>document.querySelector('body > video').currentTime>.4,null,{timeout:30000})
 const progress=async()=>await p.evaluate(async()=>await (await fetch('/test/progress')).json())
 const [received,total]=await progress()
 console.log('At playback start',received,'/',total)
 assert.ok(received>0 && received<total,'expected playback before all pieces arrived')
 await p.waitForFunction(()=>document.querySelector('body > video').currentTime>6,null,{timeout:24000})
 console.log('After six seconds',await progress())
 const stats=await p.locator('body > video').evaluate(v=>[v.currentTime,v.videoWidth,v.getVideoPlaybackQuality().totalVideoFrames])
 console.log(stats)
 assert.ok(stats[1]===480 && stats[2]>60)
 await p.locator('body > video').evaluate(v=>{v.currentTime=180})
 await p.waitForFunction(()=>{const v=document.querySelector('body > video');return !v.seeking&&v.currentTime>182},null,{timeout:15000})
 const [afterSeek]=await progress()
 assert.ok(afterSeek<total)
 console.log('After seek',afterSeek,await p.locator('body > video').evaluate(v=>[v.currentTime,v.getVideoPlaybackQuality().totalVideoFrames]))
 const status=await p.evaluate(async id=>{
   document.querySelector('body > video').remove()
   return (await fetch('/api/ltx/stop?id='+encodeURIComponent(id),{method:'POST',headers:{'X-LTX':'1'}})).status
 },id)
 assert.equal(status,200)
}finally{await b.close()}
