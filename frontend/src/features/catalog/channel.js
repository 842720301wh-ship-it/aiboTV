export const channelHost = 'https://kanjuba-tg-check-7c381b.tg-stage.workers.dev';

export async function channelVideo(id, signal) {
  const response = await fetch(channelHost + '/play/' + id, {
    method: 'POST', signal, credentials: 'omit', referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw Error('视频暂不可用');
  const { path } = await response.json();
  if (!/^\/video\/[0-9a-f-]{36}$/.test(path)) throw Error('播放地址无效');
  return channelHost + path;
}
