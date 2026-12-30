// Explicit online smoke test. Output excludes credentials, filenames and captions.
import assert from 'node:assert/strict'
import { channelHost } from '../frontend/src/features/catalog/channel.js'

async function list(page = 1, q = '') {
  const response = await fetch(channelHost + '/videos?' + new URLSearchParams({ page, q }), {
    headers: { Origin: 'http://127.0.0.1:17628' },
    signal: AbortSignal.timeout(20000),
  })
  assert.equal(response.status, 200)
  return response.json()
}
const { items, total, synced, oldest, latest, updated, error } = await list()
const pages = Math.ceil(total / 24)
console.log({ total, pages, synced, oldest, latest, updated, error })
assert.ok(items.length > 0)
assert.equal(items.length, Math.min(total, 24))
const first = items[0]
const search = await list(1, String(first.id))
assert.ok(search.items.some(item => item.id === first.id))
const cover = await fetch(channelHost + '/cover/' + first.cover, { signal: AbortSignal.timeout(20000) })
assert.equal(cover.status, 200)
assert.equal(cover.headers.get('content-type'), 'image/jpeg')
const data = new Uint8Array(await cover.arrayBuffer())
assert.deepEqual([...data.slice(0, 2)], [255, 216])
const last = await list(pages)
console.log({ first: first.id, cover: parseInt(first.cover), last: last.items.at(-1)?.id })
if (last.total === total) assert.equal(last.items.length, total - 24 * (pages - 1))
if (process.argv.includes('--all')) {
  assert.ok(synced, 'History sync is still running')
  const ids = items.map(row => row.id)
  for (let page = 2; page <= pages; page++) {
    await new Promise(resolve => setTimeout(resolve,4200))
    const result = page === pages ? last : await list(page)
    assert.equal(result.total, total, 'Catalog changed during scan')
    ids.push(...result.items.map(row => row.id))
  }
  assert.equal(ids.length, total)
  assert.ok(ids.every((id, i) => !i || id < ids[i - 1]))
  console.log('Verified unique descending message IDs', ids.length)
}
