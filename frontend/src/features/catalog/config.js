import { ref } from 'vue';
import { catalog } from '@/api';
import { stored } from '@/shared/storage';

export const sources = ref([]),
  disabled = stored('disabledSources', []),
  names = ref({}),
  syncing = ref(false),
  syncStatus = ref('');

function apply(data) {
  const labels = Array.isArray(data)
    ? Object.fromEntries(data.map(id => [id, id]))
    : data.Names;
  const list = Object.keys(labels).sort();
  if (!list.length) throw Error('片源为空');
  if (list.every(id => disabled.value.includes(id)))
    disabled.value = disabled.value.filter(id => id !== list[0]);
  const priority = ['金鹰', '红牛', '如意', 'iKun'];
  names.value = labels;
  sources.value = [...new Set([...priority.filter(id => list.includes(id)), ...list])];
}

let initial;
export function initSources() {
  return initial ??= catalog({ providers: 1, meta: 1 }).then(apply).catch(error => {
    initial = null;
    throw error;
  });
}

export async function syncSources() {
  if (syncing.value) return;
  syncing.value = true;
  try {
    await initSources().catch(() => {});
    const response = await fetch('/api/catalog/sync', {
      method: 'POST', headers: { 'X-Kanjuba': '1' },
    });
    if (!response.ok) throw Error();
    const data = await response.json();
    apply(data);
    syncStatus.value = '已同步 · v' + data.Version + ' · ' + new Date().toLocaleTimeString();
  } catch {
    syncStatus.value = sources.value.length ? '同步失败，继续使用本地片源' : '加载失败，请重试';
  } finally {
    syncing.value = false;
  }
}
export const enabled = () =>
  sources.value.filter((s) => !disabled.value.includes(s));
