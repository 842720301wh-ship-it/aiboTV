import { ref, watch, onUnmounted } from 'vue';
import { stored } from '@/shared/storage';
import { mobile } from '@/shared/platform';
import { keyOf, saved, records } from './library';
import { pairDevice as api } from '@/api';
export const peer = stored('pair-device', null);
export const state = ref({});
export const status = ref('');
export const last = ref('');
const journal = stored('watch-journal', {});
export const incoming = ref(null);
const received = stored('last-handoff', 0);
export async function sendPlayback(item) {
  if (!mobile || !peer.value) throw Error();
  const at = Date.now();
  const value = {
    id: item.id,
    src: item.src,
    name: item.name,
    pic: '',
    remarks: '',
  };
  const data = await api({
    op: 'sync',
    ...peer.value,
    log: { ...journal.value, 'cast:pc': { at, value } },
  });
  if (data['cast:pc']?.at !== at) throw Error();
}
const shelves = { r: records, s: saved };
let applying = false,
  locked = false,
  timer,
  revision = 0;

function track(prefix, values, old) {
  if (applying) return;
  const entries = journal.value;
  const now = Date.now();
  const before = new Map(old.map((x) => [keyOf(x), x]));
  function mark(key, value) {
    const id = prefix + ':' + key;
    entries[id] = { at: Math.max(now, (entries[id]?.at || 0) + 1), value };
  }
  for (const x of values) {
    const key = keyOf(x);
    if (before.get(key) !== x) mark(key, x);
    before.delete(key);
  }
  for (const key of before.keys()) mark(key);
  clearTimeout(timer);
  timer = setTimeout(() => sync(), 350);
}
function apply(remote) {
  if (!remote) return;
  let changed = false;
  for (const [id, event] of Object.entries(remote)) {
    if (id === 'cast:pc') {
      if (
        !mobile &&
        event.at > received.value &&
        Math.abs(Date.now() - event.at) < 60000 &&
        event.value?.name
      ) {
        received.value = event.at;
        incoming.value = event.value;
        setTimeout(() => {
          if (received.value === event.at) incoming.value = null;
        }, 60000);
      }
      continue;
    }
    const local = journal.value[id];
    if (
      local &&
      (event.at < local.at ||
        (event.at === local.at &&
          JSON.stringify(event.value) === JSON.stringify(local.value)))
    )
      continue;
    if (
      event.value &&
      (!event.value.name ||
        !event.value.id ||
        typeof event.value.remarks !== 'string' ||
        typeof event.value.pic !== 'string')
    )
      continue;
    journal.value[id] = event;
    changed = true;
  }
  if (!changed) return;
  applying = true;
  try {
    for (const [prefix, store] of Object.entries(shelves)) {
      const items = Object.entries(journal.value)
        .filter(([id, c]) => id.startsWith(prefix + ':') && c.value)
        .sort((a, b) => b[1].at - a[1].at)
        .map(([, c]) => c.value);
      store.value = prefix === 'r' ? items.slice(0, 100) : items;
    }
  } finally {
    applying = false;
  }
}
export async function sync(op = 'status') {
  if (locked && op === 'status') return;
  if (mobile && !peer.value) return;
  const current = ++revision;
  locked = true;
  try {
    const payload = mobile
      ? { op: 'sync', ...peer.value, log: journal.value }
      : { op, log: journal.value };
    const data = await api(payload);
    if (current !== revision) return;
    if (mobile) apply(data);
    else {
      state.value = data;
      if (data.paired) apply(data.log);
    }
    status.value = '';
    if (mobile || (data.paired && data.online))
      last.value = new Date().toLocaleTimeString('zh-CN', { hour12: false });
  } catch (e) {
    if (current === revision) status.value = e.message;
  } finally {
    if (current === revision) locked = false;
  }
}
export async function disconnect() {
  if (!mobile) return sync('stop');
  revision++;
  locked = false;
  const device = peer.value;
  peer.value = null;
  status.value = '';
  try {
    await api({ op: 'leave', ...device });
  } catch {
    status.value = '手机已断开，请在电脑上解除配对';
  }
}
export function useSync() {
  for (const [prefix, store] of Object.entries(shelves)) {
    store.value.forEach((x, i) => {
      const id = prefix + ':' + keyOf(x);
      journal.value[id] ??= { at: 1000000 - i, value: x };
    });
    watch(store, (v, o) => track(prefix, v, o), { flush: 'sync' });
  }
  sync();
  const interval = setInterval(() => {
    if (peer.value || state.value.paired || state.value.code) sync();
  }, 5000);
  const refresh = () => sync();
  window.addEventListener('focus', refresh);
  onUnmounted(() => {
    clearInterval(interval);
    clearTimeout(timer);
    window.removeEventListener('focus', refresh);
  });
}
