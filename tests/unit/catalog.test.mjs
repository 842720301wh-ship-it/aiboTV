import assert from 'node:assert/strict';
import test from 'node:test';
import {
  merge,
  episodeIndex,
  same,
} from '../../frontend/src/features/catalog/identity.js';
const a = {
  name: '星 河 第一季',
  year: '2024',
  type: '内地剧',
  src: 'a',
  id: '1',
};
const b = { ...a, name: '星河第一季', src: 'b', id: '2', type: '国产剧' };
test('跨源合并保留线路和分页去重', () => {
  const result = merge([a, b, a]);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].refs, { a: '1', b: '2' });
});
test('同名异年、异季、异类和外部编号冲突不合并', () => {
  for (const change of [
    { name: '星河第二季' },
    { year: '2025' },
    { type: '动作片' },
    { year: '' },
    { db: '2' },
  ])
    assert.equal(same({ ...a, db: '1' }, { ...b, ...change }), false);
});
test('换源重新匹配集名', () => {
  assert.equal(
    episodeIndex([{ name: '第09集' }, { name: '第08集' }], 'EP08'),
    1,
  );
  assert.equal(episodeIndex([{ name: '预告' }], '第1集'), -1);
});
test('追加新页只返回新增卡片，重复影片补充原卡片的片源', () => {
  const buckets = new Map();
  const [original] = merge([a], buckets);
  const later = merge([b, { ...a, id: '3', name: '新片' }], buckets);
  assert.deepEqual(later.map(x => x.id), ['3']);
  assert.deepEqual(original.refs, { a: '1', b: '2' });
  assert.equal(merge([b], buckets).length, 0);
});
