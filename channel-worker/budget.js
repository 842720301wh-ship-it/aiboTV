export const dayMs = 86400000
export const limits = { workers:80000, objects:80000, reads:4000000, writes:80000, gbSeconds:10400 }
export const nextDay = now => (Math.floor(now / dayMs)+1)*dayMs

// This object is the single admission point. No quota lookups need a second DO.
export class Budget {
  constructor(saved, persist, now=Date.now()) {
    this.persist = persist
    this.data = saved
    this.roll(now)
  }
  roll(now) {
    if(this.data?.until === nextDay(now)) return
    this.data = {until:nextDay(now), workers:0, objects:0, reads:0, writes:0, gbSeconds:0, last:now}
  }
  paused(now=Date.now()) {
    this.roll(now)
    return Object.keys(limits).some(k=>this.data[k] >= limits[k])
  }
  add(counts,now=Date.now()) {
    this.roll(now)
    for(const k of Object.keys(limits)) this.data[k] += counts[k] || 0
  }
  event(kind,now=Date.now()) {
    if(this.paused(now)) return false
    const d=this.data
    // Estimate shared active time only once across overlapping streams.
    const elapsed = Math.max(0,Math.min(60000,now-d.last))
    d.last=now
    d.gbSeconds += elapsed*0.128/1000
    d.objects++
    d.writes++ // one checkpoint
    if(kind==='request') {d.workers++; d.reads+=6}
    if(kind==='alarm') {d.reads+=16;d.writes+=10}
    if(kind==='guard') d.reads+=4
    this.persist(d)
    return !this.paused(now)
  }
  guard(op) {
    // Account for GuardDO storage operations as well as its invocation.
    const writes=({acquire:1,beat:1,release:1,'cooldown.get':0,add:1})[op] ?? 1
    if (this.paused()) return
    this.add({writes,gbSeconds:0.01})
    if (this.paused()) this.persist(this.data)
    else this.event('guard')
  }
}
