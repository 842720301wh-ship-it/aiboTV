import { ref, shallowRef, computed, onActivated, onDeactivated, onMounted, onUnmounted } from 'vue';
import { catalog } from '@/api';
import { initSources, enabled } from './config';
import { merge } from './identity';
import { records, saved } from '@/stores/library';
const normalize = (s) => s.normalize('NFKC').toLowerCase().replace(/\s/g, '');
const cache = new Map();
export function useCatalog(initialPage = '首页', switchTab) {
  const desktop = navigator.userAgent.includes('KanjubaDesktop');
  let savedY = 0;
  let providers = '';
  const page = ref(initialPage),
    term = ref(''),
    q = ref(''),
    src = ref(''),
    category = ref(''),
    classes = ref([]),
    rows = shallowRef([]),
    errors = ref([]),
    loading = ref(false),
    more = ref(false);
  const buckets = new Map();
  const seen = new Map();
  const list = computed(() => {
    if (page.value === '观看历史') return records.value;
    if (page.value === '追剧') return saved.value;
    if (page.value !== '搜索') return rows.value;
    const query = normalize(term.value);
    const match = (x) => Number(normalize(x.name) === query);
    return rows.value.slice().sort((a, b) =>
      match(b) - match(a) || b.updated.localeCompare(a.updated),
    );
  });
  let ctrl,
    cursors = {};
  // Home and Discover share the same unfiltered first page per provider.
  const lifetime = new AbortController();
  function cachedCatalog(params, refresh = false) {
    const key = JSON.stringify(params);
    const cached = cache.get(key);
    if (!refresh && cached?.expires > Date.now()) return cached.promise;
    const entry = { expires: Date.now() + 60_000 };
    entry.promise = catalog(params, lifetime.signal).catch((error) => {
      if (cache.get(key) === entry) cache.delete(key);
      throw error;
    });
    cache.set(key, entry);
    return entry.promise;
  }
  // Pagination shares an idle slot across providers. A cached tab can finish
  // downloading, but must wait for activation before touching its list.
  let visible = true;
  let scheduled = false;
  const waiting = new Set();
  function scheduleAppend() {
    if (!visible || scheduled || !waiting.size) return;
    scheduled = true;
    const flush = () => {
      scheduled = false;
      if (!visible) return;
      for (const resume of waiting) resume();
    };
    if (window.requestIdleCallback) window.requestIdleCallback(flush, { timeout: 180 });
    else window.setTimeout(flush, 16);
  }
  function appendSlot(signal) {
    return new Promise((resolve) => {
      function resume() {
        waiting.delete(resume);
        signal.removeEventListener('abort', resume);
        resolve();
      }
      waiting.add(resume);
      signal.addEventListener('abort', resume, { once: true });
      scheduleAppend();
    });
  }
  onDeactivated(() => { visible = false; });

  async function load(reset = false, only, reuse = false) {
    if (loading.value && !reset) return;
    ctrl?.abort();
    const { signal } = (ctrl = new AbortController());
    if (reset) {
      buckets.clear();
      seen.clear();
      rows.value = [];
      cursors = {};
      errors.value = [];
      more.value = false;
    }
    loading.value = true;
    try {
      const pool = enabled();
      if (reset) providers = JSON.stringify(pool);
      const targets = only
        ? [only]
        : src.value
          ? [src.value]
          : page.value === '搜索'
            ? pool
            : pool.slice(0, 4);
      const queue = targets.filter((s) => cursors[s] !== false);
      const paginate = desktop && !reset && !only && page.value !== '搜索';
      async function worker() {
        while (queue.length && !signal.aborted) {
          const s = queue.shift(),
            pg = (cursors[s] || 0) + 1;
          try {
            const params = {
              src: s,
              pg,
              wd: page.value === '搜索' ? term.value : '',
              t: category.value,
            };
            const result = await (pg === 1 && !params.wd && !params.t
              ? cachedCatalog(params, !reuse)
              : catalog(params, signal));
            if (signal.aborted) return;
            if (paginate) {
              await appendSlot(signal);
              if (signal.aborted) return;
            }
            if (!seen.has(s)) seen.set(s, new Set());
            const known = seen.get(s);
            const fresh = result.items.filter((x) => {
              if (known.has(x.id)) return false;
              known.add(x.id);
              return true;
            });
            const added = page.value === '搜索'
              ? fresh.filter((x) => normalize(x.name).includes(normalize(term.value)))
              : fresh;
            if (added.length) {
              // Only sort incoming cards. Late providers must not move the
              // visible rows or change the current carousel when paginating.
              const batch = merge(added, buckets);
              batch.sort((a, b) => b.updated.localeCompare(a.updated));
              rows.value = rows.value.concat(batch);
            }
            cursors[s] = fresh.length && pg < Number(result.pages) ? pg : false;
            if (errors.value.includes(s)) errors.value = errors.value.filter((x) => x !== s);
          } catch {
            if (!signal.aborted && !errors.value.includes(s))
              errors.value.push(s);
          }
        }
      }
      await Promise.all(Array.from({ length: paginate ? 2 : 5 }, worker));
      if (!signal.aborted) more.value = Object.values(cursors).some(Boolean);
    } finally {
      if (!signal.aborted) loading.value = false;
    }
  }
  async function changeSource(s) {
    src.value = s;
    category.value = '';
    classes.value = [];
    load(true, undefined, true);

    if (s && page.value === '发现') {
      try {
        const data = await cachedCatalog({ src: s, categories: 1 });
        if (page.value === '发现' && src.value === s)
          classes.value = data.categories || [];
      } catch {}
    }
  }
  function go(p) {
    if (desktop && (p === '首页' || p === '发现') && p !== initialPage) {
      savedY = window.scrollY;
      q.value = '';
      switchTab(p);
      return;
    }
    ctrl?.abort();
    loading.value = false;
    more.value = false;
    errors.value = [];
    page.value = p;
    if (p !== '搜索') q.value = '';
    if (['首页', '发现', '搜索'].includes(p))
      changeSource(p === '发现' ? enabled()[0] || '' : '');
    window.scrollTo(0, 0);
  }
  function search() {
    if (!q.value.trim()) return;
    term.value = q.value.trim();
    document.activeElement.blur();
    go('搜索');
  }
  async function start() {
    try {
      if (!enabled().length) await initSources();
      go(page.value);
    } catch {
      errors.value = ['接口'];
    }
  }
  // Keep each desktop tab's feed mounted across switches. A secondary view
  // (search, history, etc.) must not replace the tab on return.
  let first = true;
  onActivated(() => {
    visible = true;
    scheduleAppend();
    if (first) {
      first = false;
      return;
    }
    if (page.value !== initialPage || providers !== JSON.stringify(enabled())) {
      go(initialPage);
    } else {
      window.scrollTo(0, savedY);
    }
  });
  onMounted(start);
  onUnmounted(() => {
    ctrl?.abort();
    lifetime.abort();
  });
  return {
    page,
    q,
    term,
    src,
    classes,
    category,
    list,
    errors,
    loading,
    more,
    load,
    go,
    search,
    changeSource,
    start,
  };
}
