import { ref, computed, onUnmounted } from 'vue';
import { keyOf, saved, records } from '@/stores/library';
import { catalog } from '@/api';
import { channels } from './config';
import featured from './featured.json';

const recommended = channels.map((c) => ({
  ...c,
  items: featured.filter((item) => item.type === c.name).slice(0, 6),
}));
export function useCatalog() {
  const page = ref('推荐'),
    q = ref(''),
    term = ref(''),
    src = ref('金鹰');
  const rows = ref([]),
    loading = ref(false),
    error = ref(false),
    pg = ref(0),
    more = ref(false),
    online = ref(false);
  const shelf = computed(() => ['我的收藏', '观看历史'].includes(page.value));
  const local = computed(() =>
    page.value === '我的收藏'
      ? saved.value
      : page.value === '观看历史'
        ? records.value
        : featured.filter((x) =>
            page.value === '搜索'
              ? x.name.includes(term.value)
              : x.type === page.value,
          ),
  );
  const list = computed(() =>
    online.value
      ? rows.value
      : [
          ...local.value,
          ...rows.value.filter(
            (x) => !local.value.some((y) => keyOf(x) === keyOf(y)),
          ),
        ],
  );

  const channel = computed(() => channels.find((c) => c.name === page.value));
  const sections = computed(() =>
    page.value === '推荐'
      ? recommended
      : [
          {
            title: page.value === '搜索' ? '“' + term.value + '”' : page.value,
            items: list.value,
          },
        ],
  );
  let request;
  onUnmounted(() => request?.abort());
  function go(p) {
    request?.abort();
    page.value = p;

    src.value = '金鹰';
    rows.value = [];
    pg.value = 0;
    online.value = loading.value = error.value = more.value = false;
    if (p !== '搜索') q.value = '';
    if (p === '搜索') load();
    window.scrollTo(0, 0);
  }
  function search() {
    if (!q.value.trim()) return;
    term.value = q.value.trim();
    document.activeElement.blur();
    go('搜索');
  }
  async function load(reset = false) {
    if (loading.value && !reset) return;
    request?.abort();
    const ctrl = (request = new AbortController());
    if (reset) {
      rows.value = [];
      pg.value = 0;
    }
    loading.value = true;
    error.value = false;
    try {
      const params =
        page.value === '搜索' ? { wd: term.value } : { t: channel.value.type };
      const result = await catalog(
        { ...params, pg: pg.value + 1, src: src.value },
        ctrl.signal,
      );
      if (ctrl.signal.aborted) return;
      rows.value.push(
        ...result.items.filter(
          (x) => !rows.value.some((y) => keyOf(x) === keyOf(y)),
        ),
      );
      more.value = ++pg.value < Number(result.pages) && result.items.length > 0;
    } catch {
      if (!ctrl.signal.aborted) error.value = true;
    } finally {
      if (!ctrl.signal.aborted) loading.value = false;
    }
  }

  function switchSource(name) {
    src.value = name;
    load(true);
  }
  function latest() {
    online.value = true;
    load(true);
  }
  return {
    page,
    q,
    src,
    loading,
    error,
    more,
    online,
    shelf,
    channel,
    sections,
    go,
    search,
    load,
    switchSource,
    latest,
  };
}
