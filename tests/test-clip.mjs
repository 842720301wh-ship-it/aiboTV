// Produce a silent VP8 WebM in memory from canvas WebP keyframes. No fixture media in the application.
export async function testClip(page) {
 const frames=await page.evaluate(()=>{
  const c=document.createElement('canvas')
  c.width=160;c.height=90
  const ctx=c.getContext('2d')
  return Array.from({length:10},(_,n)=>{
   ctx.fillStyle='hsl('+n*30+',80%,50%)'
   ctx.fillRect(0,0,160,90)
   return c.toDataURL('image/webp',.8).split(',')[1]
  })
 })
 const hex=x=>Buffer.from(x,'hex')
 const bytes=(...parts)=>Buffer.concat(parts)
 function tag(id,...values){
  const data=bytes(...values)
  const size=Buffer.alloc(4)
  size.writeUInt32BE(0x10000000|data.length)
  return bytes(hex(id),size,data)
 }
 const header=tag('1a45dfa3',tag('4286',hex('01')),tag('42f7',hex('01')),tag('42f2',hex('04')),tag('42f3',hex('08')),tag('4282',Buffer.from('webm')),tag('4287',hex('02')),tag('4285',hex('02')))
 const duration=Buffer.alloc(8)
 duration.writeDoubleBE(5000)
 const info=tag('1549a966',tag('2ad7b1',hex('0f4240')),tag('4489',duration),tag('4d80',Buffer.from('test')),tag('5741',Buffer.from('test')))
 const tracks=tag('1654ae6b',tag('ae',tag('d7',hex('01')),tag('73c5',hex('01')),tag('83',hex('01')),tag('86',Buffer.from('V_VP8')),tag('e0',tag('b0',hex('a0')),tag('ba',hex('5a')))))
 const blocks=frames.map((str,i)=>{
  const webp=Buffer.from(str,'base64')
  const off=webp.indexOf('VP8 ')
  const payload=webp.subarray(off+8,off+8+webp.readUInt32LE(off+4))
  const head=hex('81000080')
  head.writeInt16BE(i*500,1)
  return tag('a3',head,payload)
 })
 return bytes(header,tag('18538067',info,tracks,tag('1f43b675',tag('e7',hex('00')),...blocks)))
}
