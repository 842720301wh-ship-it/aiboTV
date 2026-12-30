export const terms = ['LTX模型破解', '新模型破解', '新模型无码破解'];

export function art(code) {
  const label = code.replace(/[^A-Za-z0-9_-]/g, '').slice(0,15) || 'R18';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 460">
    <defs><linearGradient id="g" x2=".5" y2="1"><stop stop-color="#253741"/><stop offset="1" stop-color="#10141c"/></linearGradient></defs>
    <rect width="320" height="460" fill="url(#g)"/>
    <g transform="translate(136 185)" stroke="#97b6bf" stroke-width="3" fill="none">
      <rect x="6" y="19" width="36" height="27" rx="6"/><path d="M14 19v-7a10 10 0 0 1 20 0v7M24 29v7"/>
    </g><text x="160" y="275" text-anchor="middle" fill="#d4e3e7" font-family="sans-serif" font-size="22">${label}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

export function mergeFilms(groups) {
  const films = new Map();
  const paths = new Set();
  for (const [index, group] of groups.entries()) {
    for (const row of group) {
      if (paths.has(row.Path)) continue;
      paths.add(row.Path);
      const parts = row.Title.toUpperCase().match(/\b([A-Z]{2,8})[-_ ](\d{2,5})\b/);
      const code = parts ? parts[1]+'-'+parts[2] : '';
      const key = code || row.Path;
      if (films.has(key)) continue;
      const cid = parts && parts[1].toLowerCase()+parts[2].padStart(5,'0');
      const fallback = art(code || 'R18');
      const pic = cid ? 'https://pics.dmm.co.jp/digital/video/'+cid+'/'+cid+'pl.jpg' : fallback;
      films.set(key, {
        src:'r18', id:key, name:code || row.Title, pic, fallback,
        type:'模型破解', remarks:row.Size, genre:'P2P', query:terms[index], path:row.Path,
      });
    }
  }
  return [...films.values()];
}


export function directoryFilm(row, type) {
  const fallback=art(row.Code);
  return {
    src:'r18', id:row.Code, code:row.Code, name:row.Title || row.Code,
    type, year:row.Date?.slice(0,4), date:row.Date || '', tags:row.Tags || [],
    remarks:row.Code, genre:row.Date, fallback, pic:row.Image || fallback,
  };
}
