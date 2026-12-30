import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Budget,limits,nextDay} from '../../channel-worker/budget.js'

const before = Date.parse('2026-12-29T07:59:58+08:00')
const after = Date.parse('2026-12-29T08:00:00+08:00')
for(const [key,cap] of Object.entries(limits)){
  test(key+' stops admissions, survives restart, resumes at 08:00 UTC+8',()=>{
    let saved
    const persist=d=>{saved=structuredClone(d)}
    const b=new Budget(null,persist,before)
    assert.equal(nextDay(before),after)
    b.add({[key]:cap-(key==='reads'?7:key==='gbSeconds'?0.15:2)},before)
    assert.ok(b.event('request',before))
    assert.equal(b.event('request',before+1500),false)
    const restored=new Budget(saved,persist,before+1999)
    assert.equal(restored.event('alarm',before+1999),false)
    assert.ok(restored.event('alarm',after))
    assert.ok(restored.event('request',after))
    assert.equal(restored.data.workers,1)
  })
}
test('guard beats count their request, checkpoint and one combined storage write',()=>{
  const b=new Budget(null,()=>{})
  b.guard('beat')
  assert.equal(b.data.objects,1)
  assert.equal(b.data.writes,2)
})
