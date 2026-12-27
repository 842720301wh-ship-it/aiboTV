export const sources = ['金鹰', '红牛', '如意', 'iKun'];

export const fallbackOrder = ['红牛', '如意', 'iKun', '金鹰'];
export const channels = [
  { name: '电视剧', title: '热播剧集', type: 20, latest: '最新内地剧' },
  { name: '电影', title: '精选电影', type: 12, latest: '最新科幻片' },
  { name: '动漫', title: '人气动漫', type: 25, latest: '最新日漫' },
  { name: '纪录片', title: '纪录片', type: 16, latest: '最新纪录片' },
];
export const categories = ['推荐', ...channels.map((c) => c.name)];
