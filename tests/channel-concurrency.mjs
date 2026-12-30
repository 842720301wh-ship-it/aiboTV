// Opt-in streaming benchmark. Requires a running desktop client on localhost.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { channelHost } from '../frontend/src/features/catalog/channel.js'

const heartbeat = process.argv.includes('--heartbeat')
const ids = process.argv.slice(2).filter(arg=>arg!=='--heartbeat')
assert.ok(ids.length && ids.length <= 4 && ids.every(id => /^\d+$/.test(id)),
  'Supply one to four channel video message IDs')
const browser = await chromium.launch({channel:'chrome',headless:true})
try {
  const pages = await Promise.all(ids.map(async () => {
    const page = await browser.newPage()
    await page.route('**/*', r => {
      const u = new URL(r.request().url())
      if (u.origin === channelHost || (u.origin === 'http://127.0.0.1:17630' && u.pathname === '/')) return r.continue()
      return r.abort()
    })
    await page.goto('http://127.0.0.1:17630/')
    return page
  }))
  const results = await Promise.all(pages.map((p,i)=>p.evaluate(async ({id,host,heartbeat})=>{
    const v = document.createElement('video')
    v.muted = true
    document.body.replaceChildren(v)
    const start = performance.now()
    const result = {id, waits:0}
    let active = false
    v.onwaiting = () => { if(active) result.waits++ }
    const next = () => new Promise((resolve,reject)=>{
      const timer = setTimeout(()=>reject(Error('timeout')),45000)
      v.onplaying=()=>{clearTimeout(timer);resolve()}
      v.onerror=()=>{clearTimeout(timer);reject(Error('media '+v.error?.code))}
    })
    const sample = async (ms=8000) => {
      active = true
      const t = v.currentTime, frames = v.getVideoPlaybackQuality().totalVideoFrames
      await new Promise(ok=>setTimeout(ok,ms))
      active = false
      return [Math.round((v.currentTime-t)*1000),v.getVideoPlaybackQuality().totalVideoFrames-frames]
    }
    try {
      const r = await fetch(host+'/play/'+id,{method:'POST',signal:AbortSignal.timeout(10000)})
      if (!r.ok) throw Error('HTTP '+r.status)
      v.src = host+(await r.json()).path
      const playing = next()
      v.play().catch(()=>{})
      await playing
      result.startMs = Math.round(performance.now()-start)
      result.head = await sample(heartbeat?75000:8000)
      if(heartbeat){
        for(const position of [.1,.9,.25,.75]){
          v.currentTime = v.duration*position
          await new Promise(ok=>setTimeout(ok,450))
        }
      }
      const seek = performance.now()
      const resume = next()
      v.currentTime = v.duration*.5
      await resume
      result.seekMs = Math.round(performance.now()-seek)
      result.middle = await sample()
    } catch(e) { result.error = e.message }
    finally { v.pause();v.removeAttribute('src');v.load() }
    return result
  },{id:ids[i],host:channelHost,heartbeat})))
  console.log(JSON.stringify(results))
  assert.ok(results.every(r=>!r.error && (!heartbeat || r.head[0]>70000) && [r.head,r.middle].every(([ms,frames])=>ms>6000&&frames>0)))
} finally {
  await browser.close()
}
