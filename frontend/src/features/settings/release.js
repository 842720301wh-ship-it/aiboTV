export const repo = 'https://github.com/842720301wh-ship-it/aiboTV';
export function compareVersions(tag, current) {
  const parse = (v) =>
    /^v?(\d+)\.(\d+)(?:\.(\d+))?(?:\+[\w.-]+)?$/i.exec(String(v).trim());
  const a = parse(tag),
    b = parse(current);
  if (!a || !b) return null;
  for (let i = 1; i <= 3; i++) {
    const d = Number(a[i] || 0) - Number(b[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}
export function compare(tag, current) {
  const result = compareVersions(tag, current);
  if (result === null) return '已获取正式版本';
  if (result === 0) return '已是最新版本';
  return result > 0 ? '发现新版本' : '当前版本较新';
}
export function chooseAsset(assets, android, arm32 = false) {
  return assets
    ?.filter(
      (a) =>
        a.browser_download_url?.startsWith(repo + '/releases/download/') &&
        (android
          ? /\.apk$/i.test(a.name) &&
            !/x86/i.test(a.name) &&
            !(arm32 ? /arm64|aarch64/i : /armeabi|armv7/i).test(a.name)
          : /\.exe$/i.test(a.name) && !/arm64/i.test(a.name)),
    )
    .sort(
      (a, b) =>
        Number(/arm64|x64|amd64/i.test(b.name)) -
        Number(/arm64|x64|amd64/i.test(a.name)),
    )[0];
}
