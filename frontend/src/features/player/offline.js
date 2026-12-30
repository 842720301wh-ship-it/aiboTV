import { ref } from 'vue';
import { stored } from '@/shared/storage';
export const downloads = stored('local-videos', []);
export const job = ref(null);
let controller;
export function cancelDownload() {
  controller?.abort();
}
export async function removeDownload(key) {
  await caches.delete(key);
  downloads.value = downloads.value.filter((x) => x.key !== key);
}
async function get(url, signal) {
  const res = await fetch(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!res.ok || res.status !== 200) throw Error('片源拒绝缓存');
  return res;
}
export async function saveEpisode(item, ep) {
  if (job.value) return;
  if (!window.caches) throw Error('当前系统不支持本地缓存');
  if (downloads.value.some((x) => x.url === ep.url)) throw Error('本集已缓存');
  const key = 'video-' + crypto.randomUUID();
  controller = new AbortController();
  const signal = controller.signal;
  job.value = { title: item.name + ' · ' + ep.name, progress: 0 };
  try {
    const cache = await caches.open(key);
    let url = ep.url;
    const response = await get(url, signal);
    if (/\.m3u8/i.test(url)) {
      let manifest = await response.text();
      if (manifest.includes('#EXT-X-STREAM-INF')) {
        const child = manifest
          .split(/\r?\n/)
          .find((l) => l.trim() && !l.startsWith('#'));
        url = new URL(child, response.url).href;
        manifest = await (await get(url, signal)).text();
      }
      if (
        !manifest.includes('#EXT-X-ENDLIST') ||
        /#EXT-X-(KEY|BYTERANGE|MAP|MEDIA:)/.test(manifest)
      )
        throw Error('只支持普通点播分片及直连视频');
      const parts = manifest
        .split(/\r?\n/)
        .filter((l) => l.trim() && !l.startsWith('#'));
      if (!parts.length) throw Error('片源没有可缓存分片');
      const urls = [...new Set(parts.map((x) => new URL(x.trim(), url).href))];
      let done = 0;
      async function worker() {
        while (urls.length && !signal.aborted) {
          const link = urls.shift();
          if (!/^https?:/.test(link)) throw Error('分片地址不受支持');
          const res = await get(link, signal);
          await cache.put(link, res);
          job.value.progress = Math.floor((100 * ++done) / total);
        }
      }
      const total = urls.length;
      await Promise.all([worker(), worker(), worker()]);
      await cache.put(url, new Response(manifest));
    } else {
      if (
        !/^(video\/|application\/octet-stream)/i.test(
          response.headers.get('content-type') || '',
        )
      )
        throw Error('片源未返回视频');
      await cache.put(url, response);
    }
    if (signal.aborted) throw Error('已取消');
    downloads.value = [
      { key, item, url: ep.url, media: url, label: ep.name },
      ...downloads.value,
    ];
  } catch (e) {
    const stopped = signal.aborted;
    controller.abort();
    await caches.delete(key);
    throw Error(stopped ? '已取消缓存' : e.message);
  } finally {
    job.value = null;
    controller = null;
  }
}
export function cacheLoader(Base, cache) {
  return class extends Base {
    load(context, config, callbacks) {
      this.context = context;
      this.stats.loading.start = performance.now();
      cache
        .match(context.url)
        .then(async (res) => {
          if (!res) throw Error('本地分片缺失');
          const data =
            context.responseType === 'arraybuffer'
              ? await res.arrayBuffer()
              : await res.text();
          if (this.stats.aborted) return;
          const stats = this.stats;
          stats.loaded = stats.total = data.byteLength || data.length;
          stats.loading.first = stats.loading.end = performance.now();
          callbacks.onSuccess(
            { url: context.url, data, code: 200 },
            stats,
            context,
            null,
          );
        })
        .catch((e) => {
          if (!this.stats.aborted)
            callbacks.onError(
              { code: 404, text: e.message },
              context,
              null,
              this.stats,
            );
        });
    }
    abort() {
      this.stats.aborted = true;
    }
    destroy() {
      this.abort();
    }
  };
}
