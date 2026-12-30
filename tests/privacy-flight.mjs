import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import path from 'node:path'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
for(const width of [1366,390]){
const p=await b.newPage({viewport:{width,height:840}})
p.setDefaultTimeout(12000)
p.on('pageerror',e=>console.log(e.message))
let query, covers=0
await p.route('**/*',async route=>{
 const u=new URL(route.request().url())
 if(u.hostname==='kanjuba-tg-check-7c381b.tg-stage.workers.dev'){
   query=u.searchParams
   const id=Number(query.get('page'))||1
   const categories=['旅行','生活','运动','自然','城市','纪录片','音乐']
   if(u.pathname.startsWith('/cover/')){
     covers++
     if(!route.request().headers().origin)return route.fulfill({status:403})
     return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="90" height="60"/>'})
   }
   if(u.pathname.startsWith('/play/')) return route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'}})
   return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{categories,total:query.get('category') ? 1 : 25,items:Array.from({length:id===1&&!query.get('category')?24:1},(_,i)=>{
     const key=i?i+2:id
     return {id:key,title:'频道测试'+key,cover:100+key,date:1,bytes:1,duration:100,categories:['旅行']}
   })}})
 }
 if(u.hostname!=='127.0.0.1')return route.abort()
 if(u.pathname.startsWith('/api/'))return route.fulfill({json:{items:[],sources:[]}})
 return route.fulfill({path:path.resolve('backend/internal/webui/dist',u.pathname==='/'?'index.html':u.pathname.slice(1))})
})
await p.goto('http://127.0.0.1:17628/')
const click=t=>p.locator('button:visible').filter({hasText:t}).first().click()
const open=async()=>{await click('我的');await click('隐私设置'); await p.locator('.privacy-row .el-switch').first().click()}
await open()
await click('否，返回')
assert.equal(query,undefined)
assert.equal(await p.getByText('起飞',{exact:true}).count(),0)
await p.locator('.privacy-row .el-switch').first().click()
await click('是，我已满')
await p.locator('.privacy-row .el-switch').last().click()
await click('起飞')
await p.locator('main .grid .card').first().waitFor()
assert.equal(await p.locator('main .sorter, [aria-label="选择页码"]').count(),0)
assert.ok(await p.locator('[aria-label="切换布局"]').evaluate(el =>
  el.parentElement.getBoundingClientRect().right - el.getBoundingClientRect().right < 2))
assert.equal(covers,0)
assert.equal(await p.locator('main .grid .card img[src^="https"]').count(),0)
assert.equal(await p.locator('main .card img.front-cover').count(),0)
assert.equal(await p.getByText(/上一页|下一页/).count(),0)
assert.equal(await p.locator('main .grid .card').count(),24)
await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight))
await p.getByText('频道测试2',{exact:true}).waitFor()
assert.equal(await p.locator('main .grid .card').count(),25)
assert.ok(await p.evaluate(()=>window.scrollY>0))
assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
assert.equal(await p.getByText('磁力片库').count(),0)
await p.locator('.facets').getByText('旅行').click()
await p.waitForFunction(()=>document.querySelectorAll('main .grid .card').length===1)
await p.locator('[aria-label="切换布局"]').click()
await p.locator('main .grid.compact').waitFor()
assert.equal(query.get('category'),'旅行')
assert.equal(query.get('page'),'1')
await p.locator('.top input').fill('测试')
await p.waitForRequest(r=>new URL(r.url()).searchParams.get('q')==='测试')
await p.locator('main .grid .card').first().waitFor()
assert.equal(query.get('category'),'旅行')
await click('我的')
await click('隐私设置')
await p.locator('.privacy-row .el-switch').last().click()
await click('起飞')
await p.locator('main .grid .card img[src^="https"]').first().waitFor({state:'attached'})
await p.waitForFunction(()=>document.querySelector('main .card img')?.naturalWidth===90)
const cover = p.locator('main .card img').first()
await p.locator('main .card .poster').first().hover()
for (const compact of [false, true]) {
  if (compact) await p.locator('[aria-label="切换布局"]').click()
  assert.ok(await cover.evaluate(img => {
    const frame = img.parentElement.getBoundingClientRect()
    const style = getComputedStyle(img)
    const rect = img.getBoundingClientRect()
    return style.transform === 'none' &&
      Math.abs(frame.left - (rect.left + rect.width * .53)) < 1 &&
      Math.abs(frame.right - rect.right) < 1 &&
      Math.abs(frame.height - rect.width * img.naturalHeight / img.naturalWidth) < 1
  }))
}
await p.locator('main .grid .card').first().click()
await p.waitForFunction(()=>document.querySelector('video')?.poster.startsWith('blob:'))
await p.locator('.player video').waitFor({state:'attached'})
assert.equal(await p.locator('.el-dialog:visible').count(),0)
await p.locator('.player .overlay').filter({hasText:'重试'}).waitFor()
const retry=p.waitForRequest(r=>r.url().includes('/play/'))
await p.locator('.player .overlay').filter({hasText:'重试'}).click()
await retry
await p.locator('.playback-title button').first().click()
await p.locator('.player').waitFor({state:'detached'})
await open()
assert.equal(await p.getByText('起飞',{exact:true}).count(),0)
console.log(width,'passed')
await p.close()
}
}finally{await b.close()}
