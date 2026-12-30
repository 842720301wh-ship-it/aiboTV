// Only use the connecting address assigned by Cloudflare, never X-Forwarded-For.
export function clientKey(headers) {
  const ip = headers.get('CF-Connecting-IP')?.trim()
  if (!ip) return ''
  if (!ip.includes(':')) return ip
  // Canonicalize compressed IPv6 and group temporary addresses by /64.
  const address = new URL('http://[' + ip + ']/').hostname.slice(1,-1)
  const [head,tail] = address.split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const words = [...left,...Array(8-left.length-right.length).fill('0'),...right]
  if (words.slice(0,6).join(':') === '0:0:0:0:0:ffff') {
    return words.slice(6).flatMap(x=>[parseInt(x,16) >> 8,parseInt(x,16) & 255]).join('.')
  }
  return words.slice(0,4).join(':') + '::/64'
}

export function reject(status, origin, retry) {
  const headers = new Headers({'Cache-Control':'no-store','Vary':'Origin'})
  if (origin) {
    headers.set('Access-Control-Allow-Origin',origin)
    headers.set('Access-Control-Expose-Headers','Retry-After')
  }
  if (retry) headers.set('Retry-After',String(retry))
  return new Response(null,{status,headers})
}

export class BurstLimit {
  constructor(capacity, refillMs) {
    this.capacity = capacity
    this.refillMs = refillMs
    this.clients = new Map()
  }
  retry(key, now = Date.now()) {
    const last = this.clients.get(key)
    const tokens = last ? Math.min(this.capacity,last.tokens+Math.max(0,now-last.time)/this.refillMs) : this.capacity
    if (tokens < 1) return Math.ceil((1-tokens)*this.refillMs/1000)
    this.clients.delete(key)
    this.clients.set(key,{time:now,tokens:tokens-1})
    if (this.clients.size > 4096) this.clients.delete(this.clients.keys().next().value)
    return 0
  }
}
