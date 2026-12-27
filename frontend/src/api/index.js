async function request(path, options, message) {
  const res = await fetch('/api/' + path, options);
  if (!res.ok)
    throw Error(
      res.status === 403 && path === 'pair'
        ? '配对码无效或授权已取消'
        : message,
    );
  return res.json();
}
export function catalog(params, signal) {
  return request(
    'catalog?' + new URLSearchParams({ src: '金鹰', ...params }),
    { signal },
    '片源暂不可用',
  );
}
export function pairDevice(payload) {
  return request(
    'pair',
    {
      method: 'POST',
      headers: { 'X-Kanjuba': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    '无法连接设备，请检查局域网和防火墙',
  );
}
export function checkUpdates(force, signal) {
  return request(
    'updates' + (force ? '?refresh=1' : ''),
    { signal },
    '无法连接 GitHub',
  );
}
export const heartbeat = () => fetch('/api/alive').catch(() => {});
