export function kind(type = '') {
  if (/动漫|动画/.test(type)) return '动漫';
  if (/短剧|短片剧/.test(type)) return '短剧';
  if (/综艺/.test(type)) return '综艺';
  if (/纪录|记录片/.test(type)) return '纪录片';
  if (/剧$|连续剧/.test(type)) return '电视剧';
  if (/片$|电影/.test(type)) return '电影';
  return type;
}
const clean = (s) => s?.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
export function same(a, b) {
  if (a.src === b.src && a.id === b.id) return true;
  if (!a.name || clean(a.name) !== clean(b.name)) return false;
  if (a.year && b.year && a.year !== b.year) return false;
  if (a.db && b.db && a.db !== '0' && b.db !== '0') return a.db === b.db;
  return (
    /^\d{4}$/.test(a.year) &&
    a.year === b.year &&
    !!a.type &&
    kind(a.type) === kind(b.type)
  );
}
export function merge(rows, buckets = new Map()) {
  const out = [];
  for (const x of rows) {
    const key = clean(x.name);
    if (!buckets.has(key)) buckets.set(key, []);
    const bucket = buckets.get(key);
    const hit = bucket.find(
      (y) => same(y, x) && (!y.refs[x.src] || y.refs[x.src] === x.id),
    );
    if (hit) {
      hit.refs[x.src] = x.id;
      if (!hit.db || hit.db === '0') hit.db = x.db;
      if (!hit.pic) hit.pic = x.pic;
      continue;
    }
    const item = { ...x, refs: { ...x.refs, [x.src]: x.id } };
    bucket.push(item);
    out.push(item);
  }
  return out;
}
export function episodeIndex(list, label) {
  const norm = (s) =>
    clean(s)?.replace(/^(?:第|ep)?0*(\d+)(?:集|话|期)?$/, '$1');
  return list.findIndex((e) => norm(e.name) === norm(label));
}
