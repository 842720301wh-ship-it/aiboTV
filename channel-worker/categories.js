export function indexCategories(rows) {
  const counts = new Map()
  for (const row of rows) {
    const tags = row.caption.matchAll(/[#＃]([\p{L}\p{M}\p{N}_]+)/gu)
    row.categories = [...new Set(Array.from(tags, match => match[1]).filter(tag => tag.length <= 80))]
    for (const tag of row.categories) counts.set(tag, (counts.get(tag) || 0) + 1)
  }
  return {
    rows,
    categories: [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a)),
  }
}

export function filterVideos(rows, query, category) {
  const needle = query.toLowerCase()
  return rows.filter(row => (!category || row.categories.includes(category)) &&
    (!needle || (row.name + ' ' + row.caption + ' ' + row.id).toLowerCase().includes(needle)))
}
