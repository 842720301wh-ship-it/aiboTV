import {test} from 'node:test'
import assert from 'node:assert/strict'
import {stripTypeScriptTypes} from 'node:module'
import {readFileSync} from 'node:fs'
const js=stripTypeScriptTypes(readFileSync(new URL('./upstream/src/guard.ts',import.meta.url),'utf8'),{mode:'transform'})
const {GuardDO, BEAT_MS}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))

test('recover legacy connections, persist a single heartbeat record and enforce IP limit',async t=>{
  assert.equal(BEAT_MS,60000)
  t.mock.timers.enable({apis:['Date'],now:1000})
  const lease={file:'file',ip:'client',exp:91000}
  const db=new Map([['stats',{bytes:12}],['leases',{a:lease,b:lease,c:lease,d:lease}]])
  let ready,guard,writes=0
  async function restart(){
    guard=new GuardDO({
      blockConcurrencyWhile:fn=>{ready=fn()},
      storage:{
        get:async k=>structuredClone(db.get(k)),
        put:async(k,v)=>{writes++;db.set(k,structuredClone(v))}
      }
    },{})
    await ready
  }
  async function call(op,id,bytes=0){
    return (await guard.fetch(new Request('https://guard/'+op,{method:'POST',body:JSON.stringify({...lease,id,bytes})}))).json()
  }
  await restart()
  assert.equal((await call('acquire','e')).ok,false)
  t.mock.timers.tick(60000)
  await call('beat','a',512)
  assert.equal(writes,1)
  await restart()
  t.mock.timers.tick(121000)
  const stats=await call('stats')
  assert.equal(stats.active,1)
  assert.equal(stats.bytes,524)
  await call('release','a',1)
  await restart()
  assert.equal((await call('stats')).active,0)
  assert.equal((await call('stats')).bytes,525)
})
