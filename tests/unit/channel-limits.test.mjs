import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clientKey,BurstLimit,reject} from '../../channel-worker/limits.js'

test('use only the edge address and group IPv6 temporary addresses',()=>{
  const key=ip=>clientKey(new Headers({'CF-Connecting-IP':ip,'X-Forwarded-For':'203.0.113.9'}))
  assert.equal(clientKey(new Headers({'X-Forwarded-For':'203.0.113.9'})),'')
  assert.equal(key('192.0.2.1'),key('::ffff:192.0.2.1'))
  assert.equal(key('2001:db8::1'),key('2001:0db8:0:0:1234::3'))
  assert.notEqual(key('2001:db8::1'),key('2001:db8:0:1::1'))
})
test('bursts exhaust only the requesting address and recover gradually',()=>{
  const limit=new BurstLimit(8,4000)
  for(let i=0;i<8;i++)assert.equal(limit.retry('a',0),0)
  assert.equal(limit.retry('a',0),4)
  assert.equal(limit.retry('b',0),0)
  assert.equal(limit.retry('a',3999),1)
  assert.equal(limit.retry('a',4000),0)
  assert.equal(limit.retry('a',4000),4)
  const r=reject(429,'http://127.0.0.1:17630',4)
  assert.equal(r.status,429)
  assert.equal(r.headers.get('retry-after'),'4')
  assert.equal(r.headers.get('cache-control'),'no-store')
})
