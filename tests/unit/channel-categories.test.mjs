import test from 'node:test'
import assert from 'node:assert/strict'
import {indexCategories, filterVideos} from '../../channel-worker/categories.js'

test('album categories are unique, ordered by frequency and filtered before pagination', () => {
  const {rows,categories} = indexCategories([
    {id:1, name:'clip.mp4',caption:'标题 #摄影 #摄影\n＃城市'},
    {id:2, name:'other',caption:'#城市 #摄影师'},
    {id:3, name:'other',caption:''},
  ])
  assert.deepEqual(categories,['城市','摄影','摄影师'])
  assert.deepEqual(filterVideos(rows,'','摄影'),[rows[0]])
  assert.deepEqual(filterVideos(rows,'CLIP','城市'),[rows[0]])
  assert.equal(filterVideos(rows,'',null).length,3)
})
