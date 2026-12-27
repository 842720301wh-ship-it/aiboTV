import { ref, computed, onMounted, onUnmounted, onBeforeUnmount } from 'vue';
import { keyOf, records } from '@/stores/library';
import { catalog } from '@/api';
import { fallbackOrder } from '@/features/catalog/config';
export function usePlayer(item, close) {
  const video = ref(),
    detail = ref(null),
    src = ref(item.src || '金鹰'),
    index = ref(0),
    line = ref(0),
    error = ref(''),
    loading = ref(false),
    rate = ref(1);
  const episodes = computed(() => detail.value?.lines[line.value] || []);
  let tried = new Set();
  let player,
    controller,
    version = 0,
    last = 0,
    seek = 0;
  const previous = () => records.value.find((x) => keyOf(x) === keyOf(item));
  function record(force = false) {
    const v = video.value;
    if (
      !v ||
      !episodes.value.length ||
      !v.currentTime ||
      (!force && Date.now() - last < 4000)
    )
      return;
    last = Date.now();
    const entry = {
      ...item,
      time: v.ended ? 0 : v.currentTime,
      index: index.value,
      label: episodes.value[index.value].name,
    };
    records.value = [
      entry,
      ...records.value.filter((x) => keyOf(x) !== keyOf(item)),
    ].slice(0, 100);
  }
  function reset() {
    version++;
    player?.destroy();
    player = null;
    video.value.removeAttribute('src');
    video.value.load();
  }
  async function switchSource(s, automatic = false) {
    if (!automatic) tried.clear();
    tried.add(s);
    record(true);
    reset();
    detail.value = null;
    line.value = 0;
    src.value = s;
    loading.value = true;
    error.value = '';
    controller?.abort();
    const ctrl = (controller = new AbortController());
    try {
      let id = item.id;
      if (s === '红牛' && item.alt) id = item.alt;
      else if (s !== (item.src || '金鹰')) {
        const name = item.name.split(/[（(]/)[0].trim();
        const { items } = await catalog({ src: s, wd: name }, ctrl.signal);
        const norm = (x) => x.replace(/\s/g, '');
        const candidates = items.filter(
          (x) => !item.year || x.year === item.year,
        );
        const match =
          candidates.find((x) => norm(x.name) === norm(name)) ||
          candidates.find(
            (x) =>
              norm(x.name).startsWith(norm(name)) &&
              /原声版|普通话版|国语版/.test(x.name),
          );
        if (!match) throw Error();
        id = match.id;
      }
      const result = await catalog({ src: s, ids: id }, ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (!result.items.length) throw Error();
      detail.value = result.items[0];
      const old = previous();
      play(old?.index || 0, old?.time || 0);
    } catch {
      if (!ctrl.signal.aborted) failed();
    } finally {
      if (!ctrl.signal.aborted) loading.value = false;
    }
  }
  async function play(i, t = 0, l = line.value) {
    record(true);
    reset();
    line.value = l;
    index.value = i < episodes.value.length ? i : 0;
    seek = index.value === i ? t : 0;
    const v = video.value,
      token = version;
    const url = episodes.value[index.value].url;
    error.value = '';
    if (/\.m3u8/i.test(url) && window.MediaSource) {
      try {
        const { default: Hls } = await import('hls.js');
        if (token !== version) return;
        player = new Hls({ maxBufferLength: 25, backBufferLength: 40 });
        player.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal && version === token) failed();
        });
        player.loadSource(url);
        player.attachMedia(v);
      } catch {
        failed();
        return;
      }
    } else v.src = url;
    v.play().catch(() => {});
  }
  function failed() {
    const next = fallbackOrder.find((s) => !tried.has(s));
    if (next && tried.size < fallbackOrder.length) {
      switchSource(next, true);
      return;
    }
    error.value = '播放失败，请切换片源';
  }
  function ready() {
    video.value.playbackRate = rate.value;
    if (seek && seek < video.value.duration - 3) video.value.currentTime = seek;
    seek = 0;
  }
  function end() {
    record(true);
    if (index.value + 1 < episodes.value.length) play(index.value + 1);
  }
  function escape(e) {
    if (e.key === 'Escape' && !document.fullscreenElement) close();
  }
  function save() {
    record(true);
  }
  onMounted(() => {
    switchSource(item.alt ? '红牛' : src.value);
    window.addEventListener('keydown', escape);
    window.addEventListener('pagehide', save);
  });

  onBeforeUnmount(() => {
    save();
    controller?.abort();
    reset();
  });
  onUnmounted(() => {
    window.removeEventListener('keydown', escape);
    window.removeEventListener('pagehide', save);
  });

  return {
    video,
    detail,
    src,
    index,
    line,
    error,
    loading,
    rate,
    episodes,
    switchSource,
    record,
    play,
    failed,
    ready,
    end,
  };
}
