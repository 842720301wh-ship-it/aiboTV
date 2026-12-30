import { downloads, cacheLoader } from './offline';
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import { records } from '@/stores/library';
import { enabled } from '@/features/catalog/config';
import { same, episodeIndex } from '@/features/catalog/identity';
import { catalog } from '@/api';
import { channelVideo } from '@/features/catalog/channel';
import {
  autoNext,
  remember,
  speed,
  intro,
  outro,
  quality,
  sleepUntil,
} from '@/stores/preferences';
export function usePlayer(item, close) {
  const flight = item.src === 'r18';
  const stage = ref('');
  let stream;
  let channelPosition = 0;
  let lastRecovery = 0;
  function rememberPosition(position) {
    if (item.channelId && Number.isFinite(position)) channelPosition = position;
  }
  function releaseStream() {
    controller?.abort();
    if (stream && !item.channelId) {
      fetch('/api/ltx/stop?id=' + encodeURIComponent(stream), {
        method: 'POST', headers: { 'X-LTX': '1' }, keepalive: true,
      }).catch(() => {});
    }
    stream = null;
  }
  async function startFlight() {
    reset();
    releaseStream();
    const { signal } = controller = new AbortController();
    loading.value = true;
    error.value = '';
    stage.value = item.channelId ? '正在连接频道…' : '正在查找可用节点…';
    const params = item.code ? { code: item.code } : { q: item.query, id: item.path };
    const limit = setTimeout(() => {
      if (!signal.aborted) {
        controller.abort();
        loading.value = false;
        error.value = '连接超时';
      }
    }, 65000);
    try {
      if (item.channelId) {
        const url = await channelVideo(item.channelId, signal);
        if (signal.aborted) return;
        stream = url;
        episodes.value[0].url = url;
        stage.value = '正在缓冲视频…';
        return play(0, channelPosition);
      }
      const response = await fetch('/api/ltx/start?' + new URLSearchParams(params), {
        method: 'POST', headers: { 'X-LTX': '1' }, signal,
      });
      const id = (await response.text()).trim();
      if (signal.aborted) return;
      if (!response.ok || !id) {
        error.value = (response.status === 502 && id) || '片源不可用';
        loading.value = false;
        return;
      }
      stream = id;
      stage.value = '正在缓冲视频…';
      episodes.value[0].url = '/api/ltx/stream?id=' + encodeURIComponent(id);
      play(0);
    } catch {
      if (!signal.aborted) {
        loading.value = false;
        error.value = '连接播放服务失败';
      }
    } finally {
      clearTimeout(limit);
    }
  }
  const video = ref(),
    detail = ref(),
    src = ref(item.src),
    index = ref(0),
    line = ref(0),
    error = ref(''),
    loading = ref(false),
    rate = ref(remember.value ? speed.value : 1),
    levels = ref([]),
    level = ref(-1);
  const episodes = computed(() => detail.value?.lines?.[line.value] || []);
  const ids = ref({ ...item.refs, [item.src]: item.id });
  const candidates = computed(() =>
    enabled().sort((a, b) => Number(!!ids.value[b]) - Number(!!ids.value[a])),
  );
  const verified = ref(new Set());
  // Append newly discovered sources without moving options under a user's finger.
  const choices = computed(() => {
    const available = new Set(candidates.value);
    return [...verified.value].filter(s => available.has(s));
  });
  const checking = ref(false);
  const discovery = new AbortController();
  async function resolveSource(s, signal) {
    let id = ids.value[s];
    if (!id) {
      const result = await catalog({ src: s, wd: item.name }, signal);
      id = result.items.find(x => same(item, x))?.id;
      if (!id) throw Error();
    }
    const { items } = await catalog({ src: s, ids: id }, signal);
    const match = items.find(x => String(x.id) === String(id) && same(item, x));
    const lines = match?.lines?.map(line => line.filter(ep => {
      const url = ep?.url?.trim();
      return /^https?:\/\//i.test(url) && URL.canParse(url);
    })).filter(line => line.length);
    if (!lines?.length) throw Error();
    return { ...match, lines };
  }
  let searched = false;
  async function discover(open) {
    if (!open || searched || local || flight) return;
    searched = checking.value = true;
    const queue = candidates.value.filter(s => s !== src.value && !verified.value.has(s));
    const { signal } = discovery;
    async function worker() {
      while (queue.length && !signal.aborted) {
        const s = queue.shift();
        try {
          const match = await resolveSource(s, signal);
          if (signal.aborted) return;
          ids.value[s] = match.id;
          verified.value.add(s);
        } catch {
          // A missing or unavailable source stays out of the menu.
        }
      }
    }
    await Promise.all(Array.from({ length: 3 }, worker));
    checking.value = false;
  }
  const local = downloads.value.find((x) => x.key === item.localKey);
  let blobURL;
  let hls,
    controller,
    version = 0,
    last = 0,
    seek = 0,
    finished = false,
    timer,
    timeout;
  const tried = new Set();
  let allowFallback = true;
  const previous = () => records.value.find((x) => same(item, x));
  function record(force = false) {
    if (flight) return;
    const v = video.value,
      ep = episodes.value[index.value];
    if (!v || !ep || !v.currentTime || (!force && Date.now() - last < 4000))
      return;
    last = Date.now();
    const old = previous();
    const entry = {
      ...item,
      localKey: undefined,
      src: old?.src || item.src,
      id: old?.id || item.id,
      refs: ids.value,
      preferred: src.value,
      time: finished || v.ended ? 0 : v.currentTime,
      completed: finished || v.ended,
      duration: v.duration,
      count: local ? item.count : episodes.value.length,
      index: local ? old?.index || 0 : index.value,
      label: ep.name,
    };
    records.value = [
      entry,
      ...records.value.filter((x) => !same(x, item)),
    ].slice(0, 100);
  }
  function reset() {
    version++;
    if (blobURL) {
      URL.revokeObjectURL(blobURL);
      blobURL = null;
    }
    clearTimeout(timeout);
    hls?.destroy();
    hls = null;
    levels.value = [];
    level.value = -1;
    video.value.removeAttribute('src');
    video.value.load();
    finished = false;
  }
  async function switchSource(s, automatic = false) {
    if (flight) return startFlight();
    if (local) {
      play(0);
      return;
    }
    allowFallback = automatic;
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
    const { signal } = (controller = new AbortController());
    try {
      const match = await resolveSource(s, signal);
      if (signal.aborted) return;
      ids.value[s] = match.id;
      verified.value.add(s);
      detail.value = match;
      loading.value = false;
      const old = previous();
      let n = old?.label ? episodeIndex(episodes.value, old.label) : 0;
      if (n < 0) {
        error.value = '未匹配原集，请在下方选集';
        return;
      }
      if (old?.completed && n + 1 < episodes.value.length) n++;
      play(n, old?.time || 0);
    } catch {
      if (!signal.aborted) {
        verified.value.delete(s);
        failed();
      }
    }
  }
  async function play(n, t = 0, l = line.value) {
    if (flight && !stream) return startFlight();
    if (!detail.value?.lines[l]?.[n]) {
      error.value = '该线路缺少本集，请重新选集';
      return;
    }
    record(true);
    reset();
    line.value = l;
    index.value = n;
    seek = t;
    error.value = '';
    loading.value = true;
    const v = video.value,
      token = version,
      url = episodes.value[n].url;
    timeout = setTimeout(() => {
      if (token === version && v.readyState < 2) failed();
    }, flight ? 40000 : 18000);
    try {
      if (/\.m3u8/i.test(url) && window.MediaSource) {
        const { default: Hls } = await import('hls.js');
        if (token !== version) return;
        const extra = local
          ? {
              loader: cacheLoader(
                Hls.DefaultConfig.loader,
                await caches.open(local.key),
              ),
            }
          : {};
        if (token !== version) return;
        hls = new Hls({ ...extra, maxBufferLength: 25, backBufferLength: 40 });
        hls.on(Hls.Events.ERROR, (_, d) => {
          if (token === version && d.fatal) failed();
        });
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (token !== version) return;
          levels.value = hls.levels.map((x) => x.height);
          level.value = quality.value
            ? levels.value.indexOf(quality.value)
            : -1;
          if (level.value >= 0) hls.currentLevel = level.value;
        });
        hls.loadSource(url);
        hls.attachMedia(v);
      } else if (local) {
        const response = await caches.match(url, { cacheName: local.key });
        const data = await response.blob();
        if (token !== version) return;
        v.src = blobURL = URL.createObjectURL(data);
      } else v.src = url;
      v.play().catch(() => {
        if (token === version) loading.value = false;
      });
    } catch {
      if (token === version) failed();
    }
  }
  function failed() {
    clearTimeout(timeout);
    if (flight) {
      if (!stream) return;
      if (item.channelId && channelPosition > 0 && Date.now() - lastRecovery > 30000) {
        lastRecovery = Date.now();
        reset();
        releaseStream();
        loading.value = true;
        stage.value = '正在重新连接…';
        timeout = setTimeout(startFlight, 1500);
        return;
      }
      error.value = item.channelId && channelPosition > 0 ? '播放中断' : video.value.error ? '视频格式或数据不可用' : '视频缓冲超时';
      loading.value = false;
      reset();
      releaseStream();
      return;
    }
    if (local) {
      loading.value = false;
      error.value = '缓存失效，请重新缓存';
      return;
    }
    const next = candidates.value.find((s) => !tried.has(s));
    if (allowFallback && next && tried.size < 4) {
      switchSource(next, true);
      return;
    }
    loading.value = false;
    error.value = '播放失败，请换源或重试';
  }
  function canPlay() {
    // Once playback is possible, a later seek must not trigger the startup timeout.
    if (video.value?.readyState >= 2) clearTimeout(timeout);
  }
  function ready() {
    const v = video.value;
    v.playbackRate = rate.value;
    const pos = seek || Math.max(0, Math.min(300, Number(intro.value) || 0));
    if (pos && pos < v.duration - 3) v.currentTime = pos;
    seek = 0;
    loading.value = false;
  }
  function end() {
    if (finished) return;
    finished = true;
    record(true);
    if (autoNext.value && index.value + 1 < episodes.value.length)
      play(index.value + 1);
    else video.value.pause();
  }
  function update() {
    const v = video.value;
    if (!v || !v.currentTime) return;
    if (!v.error && !v.seeking) rememberPosition(v.currentTime);
    const tail = Math.min(300, +outro.value || 0);
    if (
      !finished &&
      tail > 0 &&
      v.duration > tail &&
      v.duration - v.currentTime <= tail
    )
      end();
    else record();
  }
  watch(rate, (r) => {
    video.value.playbackRate = r;
    if (remember.value) speed.value = r;
  });
  watch(level, (n) => {
    if (hls && hls.currentLevel !== n) hls.currentLevel = n;
  });
  function esc(e) {
    if (document.querySelector('.exit-dialog')?.getClientRects().length) return;
    if (e.key === 'Escape' && !document.fullscreenElement) {
      const el = document.querySelector('.expanded');
      if (el) el.classList.remove('expanded');
      else close();
    }
  }
  const save = () => record(true);
  onMounted(() => {
    if (sleepUntil.value < Date.now()) sleepUntil.value = 0;
    if (flight) {
      detail.value = {
        lines: [[{ name: '正片' }]],
        tags: item.categories?.map(Name => ({Kind:'category', ID:Name, Name})),
      };
      startFlight();
      if (item.code) {
        fetch('/api/ltx/detail?' + new URLSearchParams({id:item.code}), {
          method: 'POST', headers: { 'X-LTX': '1' }, signal: discovery.signal,
        }).then(r => r.json()).then(tags => {
          if (Array.isArray(tags)) detail.value.tags = tags;
        }).catch(() => {});
      }
    } else if (local) {
      detail.value = { lines: [[{ name: local.label, url: local.media }]] };
      const old = previous();
      play(0, old?.label === local.label ? old.time : 0);
    } else if (!candidates.value.length) {
      error.value = '暂无启用的片源';
      return;
    }
    const preferred = previous()?.preferred || item.src;
    if (!local && !flight)
      switchSource(
        candidates.value.includes(preferred) ? preferred : candidates.value[0],
        true,
      );
    window.addEventListener('keydown', esc);
    window.addEventListener('pagehide', save);
    timer = setInterval(() => {
      if (sleepUntil.value && Date.now() >= sleepUntil.value) {
        video.value.pause();
        sleepUntil.value = 0;
      }
    }, 1000);
  });
  onBeforeUnmount(() => {
    discovery.abort();
    clearInterval(timer);
    save();
    releaseStream();
    reset();
    window.removeEventListener('keydown', esc);
    window.removeEventListener('pagehide', save);
  });
  function detach() {
    record(true);
    video.value.pause();
    reset();
    loading.value = false;
    error.value = '';
  }
  return {
    stage,
    detach,
    video,
    detail,
    src,
    index,
    line,
    error,
    loading,
    rate,
    levels,
    level,
    episodes,
    checking,
    discover,
    choices,
    switchSource,
    record,
    play,
    failed,
    canPlay,
    ready,
    end,
    update,
    rememberPosition,
    replay: () => {
      if (finished) {
        finished = false;
        video.value.currentTime = 0;
      }
    },
  };
}
