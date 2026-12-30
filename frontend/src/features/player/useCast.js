import { ref, computed, onBeforeUnmount } from 'vue';

let port, nextId = 0;
const pending = new Map();
window.addEventListener('message', (event) => {
  if (event.data !== 'kanjuba-dlna' || !event.ports.length || event.source) return;
  port = event.ports[0];
  port.onmessage = ({data}) => {
    const answer = JSON.parse(data);
    pending.get(answer.id)?.(answer);
  };
});

function send(command, params = {}) {
  return new Promise((resolve, reject) => {
    if (!port) return reject(Error('投屏尚未就绪，请稍后重试'));
    const id = ++nextId;
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(Error('电视响应超时，请检查网络'));
    }, command === 'scan' ? 30000 : 20000);
    pending.set(id, answer => {
      clearTimeout(timeout);
      pending.delete(id);
      if (answer.ok) resolve(answer);
      else reject(Error(command === 'scan' ? '搜索失败，请检查无线网络' :
        command === 'load' ? '电视无法播放该片源，请换源重试' : '电视未响应或不支持该操作'));
    });
    port.postMessage(JSON.stringify({command, id, ...params}));
  });
}
function seconds(value) {
  return /^\d+:\d+:\d+/.test(value || '') ?
    Math.floor(value.split(':').reduce((n, part) => n * 60 + Number(part), 0)) || 0 : 0;
}

export function useCast({item, episodes, index, video, detach, play}) {
  const panel = ref(false), names = ref([]), device = ref(-1);
  const casting = computed(() => device.value >= 0);
  const busy = ref(false), notice = ref(''), position = ref(0), length = ref(0);
  const state = ref(''), scanning = ref(false);
  let timer, generation = 0, polling = false, disposed = false;
  async function scan() {
    if (scanning.value || casting.value) return;
    panel.value = true;
    names.value = [];
    notice.value = '';
    scanning.value = true;
    try {
      names.value = (await send('scan')).names;
      if (!names.value.length) notice.value = '未找到电视，请确认已连接同一 Wi-Fi，并开启电视的 DLNA 功能';
    } catch (e) { notice.value = e.message; }
    finally { scanning.value = false; }
  }
  async function poll() {
    if (disposed || !casting.value || polling || busy.value || document.hidden) return;
    polling = true;
    const token = generation;
    try {
      const info = await send('status', {device: device.value});
      if (token !== generation) return;
      state.value = info.state;
      if (info.time) position.value = seconds(info.time);
      if (seconds(info.duration)) length.value = seconds(info.duration);
      if (notice.value === '连接中断，正在重试') notice.value = '';
    } catch {
      if (token === generation) notice.value = '连接中断，正在重试';
    } finally { polling = false; }
  }
  async function control(command, value = 0, target = device.value) {
    if (busy.value) return;
    busy.value = true;
    notice.value = '';
    generation++;
    try {
      if (command === 'load') {
        const ep = episodes.value[value];
        if (!ep || !/^https?:\/\//i.test(ep.url)) throw Error('请选择可在线播放的剧集');
        const start = casting.value ? 0 : Math.floor(video.value.currentTime || 0);
        await send('load', {device: target, url: ep.url, title: item.name+' '+ep.name});
        if (disposed) return;
        if (!casting.value) detach();
        index.value = value;
        device.value = target;
        state.value = 'PLAYING';
        panel.value = false;
        position.value = length.value = 0;
        clearInterval(timer);
        timer = setInterval(poll, 2500);
        if (start > 2) {
          try { await send('seek', {device: target, seconds: start}); }
          catch { notice.value = '电视未能续播，可手动调整进度'; }
        }
      } else {
        await send(command, {device: target, seconds: value});
        if (command === 'stop') {
          clearInterval(timer);
          device.value = -1;
          if (!disposed) play(index.value, position.value);
        } else if (command === 'seek') position.value = value;
        else state.value = command === 'pause' ? 'PAUSED_PLAYBACK' : 'PLAYING';
      }
    } catch (e) { notice.value = e.message; }
    finally { busy.value = false; }
  }
  function selectEpisode(n) {
    if (casting.value) control('load', n);
    else play(n);
  }
  document.addEventListener('visibilitychange', poll);
  onBeforeUnmount(() => {
    disposed = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', poll);
  });
  return {panel, names, device, casting, busy, notice, position, length, state, scanning, scan, control, selectEpisode};
}
