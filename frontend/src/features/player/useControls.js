import { ref, onMounted, onBeforeUnmount } from 'vue';
import { stored } from '@/shared/storage';

export function useControls(video) {
  const screen = ref(),
    paused = ref(true),
    visible = ref(true),
    waiting = ref(false);
  const time = ref(0),
    duration = ref(0),
    buffered = ref(0),
    muted = ref(false);
  const volume = stored('playerVolume', 0.85);
  let timer;
  function reveal() {
    visible.value = true;
    clearTimeout(timer);
    if (!paused.value) timer = setTimeout(() => (visible.value = false), 3000);
  }
  function sync() {
    const v = video.value;
    time.value = v.currentTime || 0;
    duration.value = Number.isFinite(v.duration) ? v.duration : 0;
    buffered.value = 0;
    for (let i = 0; i < v.buffered.length; i++) {
      if (v.buffered.start(i) <= time.value && v.buffered.end(i) >= time.value)
        buffered.value = v.buffered.end(i);
    }
    muted.value = v.muted || !v.volume;
    if (paused.value !== v.paused) {
      paused.value = v.paused;
      reveal();
    }
  }
  function togglePlay() {
    const v = video.value;
    if (v.paused) v.play().catch(reveal);
    else v.pause();
    reveal();
  }
  function seekTo(t) {
    if (duration.value)
      video.value.currentTime = Math.max(0, Math.min(t, duration.value));
    reveal();
  }
  function mute() {
    const v = video.value;
    if (!v.volume) v.volume = volume.value = 0.5;
    v.muted = !muted.value;
    reveal();
  }
  async function expand() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await screen.value.requestFullscreen();
    } catch {
      screen.value.classList.toggle('expanded');
    }
    reveal();
  }
  function key(e) {
    if (document.querySelector('.exit-dialog')?.getClientRects().length) return;
    if (
      e.defaultPrevented ||
      e.isComposing ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.closest?.(
        'select,input:not([type="range"]),textarea,[contenteditable]'
      )
    )
      return;
    const space = e.key === ' ' || e.code === 'Space';
    if (space || e.key === 'f' || e.key === 'F' || e.code === 'KeyF') {
      if (!video.value || !screen.value?.getClientRects().length) return;
      e.preventDefault();
      if (e.repeat) return;
      if (space) togglePlay();
      else expand();
      return;
    }
    if (e.target.closest?.('input')) return;
    const action = {
      ArrowLeft: () => seekTo(time.value - 10),
      ArrowRight: () => seekTo(time.value + 10),
      m: mute,
    }[e.key];
    if (action) {
      e.preventDefault();
      action();
    }
  }
  const events = [
    'play',
    'pause',
    'timeupdate',
    'durationchange',
    'progress',
    'volumechange',
    'emptied',
  ];
  onMounted(() => {
    video.value.volume = volume.value;
    events.forEach((event) => video.value.addEventListener(event, sync));
    window.addEventListener('keydown', key);
  });
  onBeforeUnmount(() => {
    clearTimeout(timer);
    events.forEach((event) => video.value.removeEventListener(event, sync));
    window.removeEventListener('keydown', key);
  });
  return {
    screen,
    paused,
    visible,
    waiting,
    time,
    duration,
    buffered,
    volume,
    muted,
    reveal,
    togglePlay,
    seekTo,
    mute,
    expand,
  };
}
