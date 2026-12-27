import { computed, ref, watch } from 'vue';
import { asset, release, version } from './updates';
import { compareVersions } from './release';

export const progress = ref({ phase: 'idle' });
export const installing = computed(() =>
  ['download', 'verify', 'restart'].includes(progress.value.phase),
);
let request;
let readyTag;
watch(() => release.value?.tag_name, () => {
  if (!installing.value) progress.value = { phase: 'idle' };
});
window.addEventListener('update-invalid', () => {
  progress.value = { phase: 'error', message: '请重新下载安装包' };
});

export function cancel() {
  if (progress.value.phase === 'download') request?.abort();
}

async function waitForRestart() {
  for (let i = 0; i < 40; i++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    try {
      const res = await fetch('/api/version', { cache: 'no-store' });
      if (res.ok && compareVersions(await res.text(), version) === 1) {
        location.replace('/');
        return;
      }
    } catch {}
  }
  throw new Error('请重新打开看剧吧');
}

async function readProgress(response, signal) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (signal.aborted) return;
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (line) progress.value = JSON.parse(line);
    }
    if (done) return;
  }
}

export async function install() {
  if (installing.value) return;
  const tag = release.value.tag_name;
  if (progress.value.phase === 'android' && readyTag === tag) {
    location.assign('/__install_update');
    return;
  }
  request = new AbortController();
  const { signal } = request;
  progress.value = { phase: 'download', total: asset.value.size };
  try {
    const response = await fetch('/api/updates/install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Kanjuba': '1' },
      body: JSON.stringify({ tag, name: asset.value.name }),
      signal,
    });
    if (response.status === 409) throw new Error(await response.text());
    if (!response.ok) throw new Error('无法启动更新');
    await readProgress(response, signal);
    if (signal.aborted) throw new Error();
    switch (progress.value.phase) {
      case 'android':
        readyTag = tag;
        location.assign('/__install_update');
        return;
      case 'restart':
        await waitForRestart();
        return;
      case 'error':
        return;
      default:
        throw new Error('下载中断，请重试');
    }
  } catch (e) {
    progress.value = signal.aborted
      ? { phase: 'idle' }
      : { phase: 'error', message: e instanceof TypeError ? '连接中断，请重试' : e.message };
  } finally {
    request = undefined;
  }
}
