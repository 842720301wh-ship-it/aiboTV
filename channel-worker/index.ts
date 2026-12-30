import {indexCategories, filterVideos} from './categories.js'
import {Budget} from './budget.js'
import {clientKey, reject, BurstLimit} from './limits.js'
import { newClient, closeClient, getBinMessages, handleStream } from './upstream/src/streamer'
import { tg } from './upstream/src/telegram'
import { classifyError } from './upstream/src/bots'
import { Api } from 'telegram'
import bigInt from 'big-integer'
import { Buffer } from 'node:buffer'
export {GuardDO} from './upstream/src/guard'

const channel = '@pianpianvater'
const minute = 60000
const empty = (status:number)=>new Response(null,{status})
const json = (data:unknown)=>Response.json(data,{headers:{'Cache-Control':'no-store'}})
const range = (from:number,to:number)=>Array.from({length:to-from+1},(_,i)=>from+i)
// Use the last photo in this album, even if a video or text follows it.
const coverSQL = "coalesce((select max(p.id) from posts p where p.album=v.album and p.kind='photo'),v.id)"
const querySQL = "select v.id,v.name,v.duration,v.bytes,v.date,v.album,"+coverSQL+" as cover,coalesce((select group_concat(p.caption,' ') from posts p where p.album=v.album and p.caption<>''),'') as caption from posts v where v.kind='video'"

// Preserve the deployed SQLite object name and bot session across upgrades.
export class Probe {
  sql:any
  storage:any
  budget:Budget
  catalog:any
  boundTickets=new Map<string,{mid:number,expires:number}>()
  busy=false
  browsing=new BurstLimit(8,4000)
  playing=new BurstLimit(5,10000)
  signingKey!:CryptoKey
  async sign(resource:string){
    const bytes=await crypto.subtle.sign('HMAC',this.signingKey,new TextEncoder().encode(resource))
    return Buffer.from(bytes).toString('hex')
  }
  constructor(private state:DurableObjectState,private env:any){
    this.storage=state.storage
    state.blockConcurrencyWhile(async()=>{
      let key=await state.storage.get<Uint8Array>('linkKey')
      if(!key){
        key=crypto.getRandomValues(new Uint8Array(32))
        await state.storage.put('linkKey',key)
      }
      this.signingKey=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
    })
    const db=state.storage.sql
    db.exec("create table if not exists daily(id integer primary key, data text)")
    const saved=db.exec("select data from daily where id=1").toArray()[0]?.data
    this.budget=new Budget(JSON.parse(String(saved||(env.BUDGET_SEED64?atob(env.BUDGET_SEED64):'null'))),
      (d:any)=>db.exec("insert into daily values(1,?) on conflict(id) do update set data=excluded.data",JSON.stringify(d)))
    this.sql={exec:(q:string,...args:any[])=>{
      const cursor=db.exec(q,...args)
      const rows=cursor.toArray()
      this.budget.add({reads:cursor.rowsRead,writes:cursor.rowsWritten})
      if(this.budget.paused())this.budget.persist(this.budget.data)
      return rows
    }}
    this.sql.exec("create table if not exists posts(id integer primary key, album text not null, kind text, caption text, name text, duration integer, bytes integer, date integer, media text)")
    this.sql.exec("create index if not exists albums on posts(album,kind,id)")
    this.sql.exec("create table if not exists catalog_pages_v2(page integer primary key,body text)")
    this.sql.exec("create table if not exists tickets(token text primary key, mid integer, expires integer)")
    this.sql.exec("create table if not exists thumbs(id integer primary key, media text, body blob)")
    this.sql.exec("create table if not exists refs(id integer primary key, media text, data text)")
  }
  rows(q:string,...args:any[]){return this.sql.exec(q,...args)}
  async client(fn:(c:any)=>Promise<any>){
    const c=await newClient({...this.env,BUDGET:this.budget,SESSIONS:this.storage},this.env.BOT_TOKEN)
    try{return await fn(c)}finally{await closeClient(c)}
  }
  async validate(){
    if(this.env.CHANNEL_ID?.toLowerCase()!==channel) throw Error('channel')
    const chat=await tg(this.env,'getChat',{chat_id:channel})
    if(!chat.ok || chat.result.type!=='channel'||chat.result.has_protected_content||chat.result.username?.toLowerCase()!==channel.slice(1))throw Error('channel')
    const cid=String(chat.result.id)
    const previous=await this.storage.get('cid')
    if(previous && previous!==cid)throw Error('changed')
    const m=await tg(this.env,'getChatMember',{chat_id:cid,user_id:Number(this.env.BOT_TOKEN.split(':')[0])})
    if(!m.ok||!['member','administrator','creator'].includes(m.result.status))throw Error('member')
    await this.storage.put({cid,verifiedAt:Date.now()})
    return cid
  }
  async read(c:any,cid:string,ids:number[]){
    return (await getBinMessages(c,this.env.BOT_TOKEN.split(':')[0],cid,ids)).filter(Boolean)
  }
  save(messages:any[],from:number,to:number){
    this.storage.transactionSync(()=>{
      const previous=new Map<number,any>(this.rows("select * from posts where id between ? and ?",from,to).map((r:any)=>[r.id,r]))
      let changed=false
      for(const m of messages){
        if(!m || m.noforwards || m.id<from||m.id>to)continue
        const doc=m.media?.document, photo=m.media?.photo
        const attr=doc?.attributes||[]
        const video=attr.find((a:any)=>a.className==='DocumentAttributeVideo')
        const name=attr.find((a:any)=>a.fileName)?.fileName||''
        const kind=photo||doc?.mimeType?.startsWith('image/')?'photo':doc&&(video||doc.mimeType?.startsWith('video/'))?'video':'text'
        if(kind==='text'&&!m.groupedId)continue
        const next={id:m.id,album:m.groupedId?.toString()||'m'+m.id,kind,
          caption:(m.message||'').trim().slice(0,1500),name:name.slice(0,255),
          duration:Math.round(video?.duration||0),bytes:Number(doc?.size||0),date:Number(m.date||0),media:String(photo?.id||doc?.id||'')}
        const old=previous.get(m.id)
        previous.delete(m.id)
        if(old && Object.entries(next).every(([k,v])=>old[k]===v))continue
        changed=true
        const ref=photo||doc
        const sizes=photo?.sizes||doc?.thumbs||[]
        const thumb=['m','x','s'].find(t=>sizes.some((s:any)=>s.type===t))
        if(thumb&&ref?.fileReference&&ref.accessHash){
          this.sql.exec('insert or replace into refs values(?,?,?)',m.id,String(ref.id),JSON.stringify({
            dc:ref.dcId,hash:String(ref.accessHash),ref:Buffer.from(ref.fileReference).toString('base64'),thumb,photo:!!photo
          }))
        }
        this.sql.exec('insert or replace into posts values(?,?,?,?,?,?,?,?,?)',...Object.values(next))
      }
      for(const id of previous.keys()){
        this.sql.exec('delete from posts where id=?',id)
        this.sql.exec('delete from refs where id=?',id)
        this.sql.exec('delete from thumbs where id=?',id)
      }
      if(changed||previous.size){
        this.sql.exec("delete from catalog_pages_v2")
        this.catalog=undefined
        this.boundTickets.clear()
      }
    })
  }
  async alarm(){
    if(this.busy)return
    if(!this.budget.event('alarm')){
      await this.storage.setAlarm(this.budget.data.until+1000)
      return
    }
    this.busy=true
    let delay=4*minute
    let stage='verify'
    try{
      const cid=await this.validate()
      let high=Number(await this.storage.get('high')||0)
      let low=Number(await this.storage.get('low')||0)
      const last=Number(await this.storage.get('latest')||0)
      await this.client(async c=>{
        if(!high||Date.now()-last>4*minute||low<=1){
          stage='recent'
          // Public album links provide the high-water mark, including skipped message IDs.
          let end=high||Number(this.env.MESSAGE_ID)
          try{
            const page=await fetch('https://t.me/s/'+channel.slice(1),{signal:AbortSignal.timeout(8000)})
            if(page.ok){
              const html=await page.text()
              for(const match of html.matchAll(/(?:data-post="|https:\/\/t\.me\/)pianpianvater\/(\d+)/gi))
                end=Math.max(end,Number(match[1]))
            }
          }catch{}
          if(!Number.isSafeInteger(end)||end<1)throw Error('missing')
          if(!high)low=end+1
          const cursor=Math.max(high,Number(await this.storage.get('cursor')||0))
          const from=high?Math.max(1,cursor-19):Math.max(1,end-69)
          const to=Math.min(from+99,end+25)
          const recent=await this.read(c,cid,range(from,to))
          this.save(recent,from,to)
          high=Math.max(high,...recent.map((x:any)=>x.id))
          if(!high)throw Error('missing')
          low=Math.min(low,from)
          await this.storage.put({high,low,latest:Date.now()})
          if(to<end||high===to){await this.storage.put({latest:0,cursor:to});delay=5000}
          else await this.storage.delete('cursor')
        }
        if(low>1 && stage!=='recent'){
          stage='history'
          const from=Math.max(1,low-100)
          const batch=await this.read(c,cid,range(from,low-1))
          this.save(batch,from,low-1)
          low=from
          await this.storage.put('low',low)
        }
        if(low>1)delay=22000
      })
      this.sql.exec('delete from tickets where expires<?',Date.now())
      await this.storage.put({syncError:'',updated:Date.now()})
    }catch(e:any){
      if(stage==='verify'&&['channel','member','changed'].includes(e.message))await this.storage.delete('verifiedAt')
      const f=classifyError(e)
      delay=f.kind==='flood'?(f.seconds+5)*1000:minute
      await this.storage.put('syncError',stage+'-'+f.kind)
    }finally{
      this.busy=false
      await this.storage.setAlarm(this.budget.paused()?this.budget.data.until+1000:Date.now()+delay)
    }
  }
  // Keep the expensive album joins across cold starts. Invalidate in the same
  // transaction as any change to the source posts, including deleted photos.
  loadCatalog(){
    const pages=this.rows("select body from catalog_pages_v2 order by page")
    if(pages.length)return indexCategories(pages.flatMap((p:any)=>JSON.parse(p.body)))
    const rows=this.rows(querySQL+" order by v.id desc")
    this.storage.transactionSync(()=>{
      for(let i=0;i<rows.length;i+=24)
        this.sql.exec("insert into catalog_pages_v2 values(?,?)",i,JSON.stringify(rows.slice(i,i+24)))
    })
    return indexCategories(rows)
  }
  async list(u:URL,ip:string){
    const state=await this.storage.get(['low','high','latest','syncError','updated'])
    const q=(u.searchParams.get('q')||'').trim().slice(0,80)
    const before=Number(u.searchParams.get('before')||2147483647)
    if(!Number.isSafeInteger(before)||before<1)return empty(400)
    const page=Number(u.searchParams.get('page')||1)
    if(!Number.isInteger(page)||page<1||page>1000000)return empty(400)
    this.catalog??=this.loadCatalog()
    const found=filterVideos(this.catalog.rows,q,u.searchParams.get('category'))
    const total=found.length
    const start=(page-1)*24
    const rows=found.filter((r:any)=>r.id<before).slice(start,start+25)
    const until=(Math.floor(Date.now()/(15*minute))+5)*15*minute
    const items=await Promise.all(rows.slice(0,24).map(async (r:any)=>({
      id:r.id,categories:r.categories,title:r.caption.replace(/[#＃][\p{L}\p{M}\p{N}_]+/gu,'').trim().split(/\r?\n/)[0].trim().slice(0,160)||r.name||'视频 '+r.id,
      name:r.name,date:r.date,bytes:r.bytes,duration:r.duration,cover:r.cover+'?e='+until+'&s='+await this.sign('cover/'+r.cover+'/'+until+'/'+ip)
    })))
    return json({items,categories:this.catalog.categories,total,next:rows.length>24?items.at(-1).id:null,nextSync:await this.storage.getAlarm(),
      synced:state.get('low')===1,oldest:state.get('low'),latest:state.get('high'),updated:state.get('latest'),error:state.get('syncError')||''})
  }
  async cover(id:number,cid:string){
    const row=this.rows("select p.media,t.body from posts p left join thumbs t on t.id=p.id and p.media=t.media where p.id=? and exists (select 1 from posts v where v.album=p.album and v.kind='video' and p.id="+coverSQL+")",id)[0]
    if(!row)return empty(404)
    let body=row.body
    if(!body){
      body=await this.client(async c=>{
        const saved=this.rows("select data from refs where id=? and media=?",id,row.media)[0]
        if(saved){
          const d=JSON.parse(saved.data)
          const Location=d.photo?Api.InputPhotoFileLocation:Api.InputDocumentFileLocation
          try{
            const data=await c.downloadFile(new Location({
              id:bigInt(row.media),accessHash:bigInt(d.hash),fileReference:Buffer.from(d.ref,'base64'),thumbSize:d.thumb
            }),{dcId:d.dc})
            if(data?.length&&data.length<500000&&data[0]===255&&data[1]===216)return new Uint8Array(data).buffer
          }catch(e){
            if(classifyError(e).kind==='flood')throw e
          }
        }
        const [m]=await this.read(c,cid,[id])
        const sizes=m?.media?.photo?.sizes||m?.media?.document?.thumbs||[]
        const size=sizes.find((s:any)=>s.type==='m')||sizes.find((s:any)=>s.type==='x')||sizes.find((s:any)=>s.type==='s')
        if(!size||m.noforwards)return null
        const data=await c.downloadMedia(m,{thumb:size.type})
        if(!data||data.length>500000||data[0]!==255||data[1]!==216)return null
        return new Uint8Array(data).buffer
      })
      if(!body)return empty(404)
      this.sql.exec('insert or replace into thumbs values(?,?,?)',id,row.media,body)
    }
    return new Response(body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, max-age=900'}})
  }
  async fetch(req:Request){
    const url=new URL(req.url)
    if(!this.budget.event('request')){
      const until=this.budget.data.until
      const response=reject(503,req.headers.get('Origin'),Math.ceil((until-Date.now())/1000))
      response.headers.set('X-Quota-Reset',String(until))
      return response
    }
    const ip=req.headers.get('X-Channel-Client')
    if(!ip)return empty(403)
    const retry=url.pathname==='/videos'?this.browsing.retry(ip):
      url.pathname.startsWith('/play/')?this.playing.retry(ip):0
    if(retry)return reject(429,req.headers.get('Origin'),retry)
    const verified=await this.storage.get('verifiedAt')
    if(!this.busy && (await this.storage.getAlarm()==null||verified===undefined&&!await this.storage.get('syncError')))await this.storage.setAlarm(Date.now()+100)
    if(!verified||Date.now()-verified>15*minute)return empty(503)
    if(url.pathname==='/videos')return this.list(url,ip)
    const cid=await this.storage.get('cid')
    if(!cid)return empty(503)
    const [,action,value]=url.pathname.split('/')
    if(action==='cover'){
      const until=Number(url.searchParams.get('e'))
      const sig=url.searchParams.get('s')||''
      if(!Number.isSafeInteger(until)||until<=Date.now()||!/^[a-f0-9]{64}$/.test(sig))return empty(403)
      const data=new TextEncoder().encode('cover/'+value+'/'+until+'/'+ip)
      if(!await crypto.subtle.verify('HMAC',this.signingKey,Buffer.from(sig,'hex'),data))return empty(403)
      return this.cover(Number(value),cid)
    }
    if(action==='play'){
      const mid=Number(value)
      if(!this.rows("select id from posts where id=? and kind='video'",mid).length)return empty(404)
      const token=crypto.randomUUID()
      this.sql.exec('insert into tickets values(?,?,?)',await this.sign('pending/'+token+'/'+req.headers.get('User-Agent')),mid,Date.now()+90000)
      return json({path:'/video/'+token})
    }
    const [bound,pending]=await Promise.all([
      this.sign('video/'+value+'/'+ip),
      this.sign('pending/'+value+'/'+req.headers.get('User-Agent'))
    ])
    // A browser may use a different route for media. Only the first media request
    // can redeem this short-lived ticket, atomically binding later ranges to its IP.
    const now=Date.now()
    let ticket=this.boundTickets.get(bound)
    if(!ticket||ticket.expires<=now){
      const row=this.rows("select token,mid,expires from tickets join posts on posts.id=mid where token in (?,?) and expires>? and kind='video'",bound,pending,now)[0]
      if(!row)return empty(403)
      const expires=row.token===pending?now+8*3600000:row.expires
      if(row.token===pending)this.sql.exec('update tickets set token=?,expires=? where token=?',bound,expires,pending)
      ticket={mid:row.mid,expires}
      this.boundTickets.set(bound,ticket)
      if(this.boundTickets.size>256)this.boundTickets.delete(this.boundTickets.keys().next().value!)
    }
    const mid=ticket.mid
    const stream=await handleStream(new Request('https://media/dl/'+mid+'?name=channel.mp4',req),{
      ...this.env,BUDGET:this.budget,CLIENT_KEY:ip,PLAY_TICKET:value,SESSIONS:this.storage,FILE_MAP:{get:async()=>JSON.stringify({cid,mid})}
    })
    if(stream.status===429)return reject(429,req.headers.get('Origin'),5)
    if(!stream.ok&&stream.status!==416)return empty(stream.status)
    return stream
  }
}
let resumeAt=0
export default {
  async fetch(req:Request,env:any){
    const url=new URL(req.url)
    const origin=req.headers.get('Origin')||''
    if(origin&&!/^http:\/\/127\.0\.0\.1:(17628|17630)$/.test(origin))return empty(403)
    const path=url.pathname
    const list=path==='/videos'
    const play=/^\/play\/\d{1,10}$/.test(path)
    const video=/^\/video\/[a-f0-9-]{36}$/.test(path)
    const photo=/^\/cover\/\d{1,10}$/.test(path)
    if(req.headers.has('Transfer-Encoding')||Number(req.headers.get('Content-Length'))>0||req.url.length>2048)return empty(400)
    if(photo&&(!url.searchParams.has('s')||!url.searchParams.has('e')))return empty(403)
    if(!(list||play||video||photo))return empty(404)
    if((play&&req.method!=='POST')||(!play&&req.method!=='GET'&&!(video&&req.method==='HEAD')))return empty(405)
    if((list||play)&&!origin)return empty(403)
    try{
      if(Date.now()<resumeAt)return reject(503,origin,Math.ceil((resumeAt-Date.now())/1000))
      const key=clientKey(req.headers)
      if(!key)return reject(403,origin)
      const limiter=list?env.LIST_LIMIT:play?env.PLAY_LIMIT:photo?env.COVER_LIMIT:env.VIDEO_LIMIT
      const {success}=await limiter.limit({key})
      if(!success)return reject(429,origin,60)
      const stub=env.STREAMER.get(env.STREAMER.idFromName('sample'))
      const internal=new Request(req)
      internal.headers.set('X-Channel-Client',key)
      const response=await stub.fetch(internal)
      const headers=new Headers(response.headers)
      if(response.status===503&&headers.has('X-Quota-Reset'))resumeAt=Number(headers.get('X-Quota-Reset'))
      headers.delete('access-control-allow-origin')
      if(origin)headers.set('access-control-allow-origin',origin)
      headers.set('Vary','Origin')
      if(!photo)headers.set('Cache-Control','no-store')
      return new Response(response.body,{status:response.status,headers})
    }catch{return reject(503,origin,5)}
  }
}
