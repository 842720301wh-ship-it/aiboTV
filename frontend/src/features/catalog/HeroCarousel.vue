<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { Play, Plus, Check, ChevronLeft, ChevronRight } from 'lucide-vue-next';
import { toggle, isSaved, records, keyOf } from '@/stores/library';
import { same } from './identity';
const props = defineProps({ items: Array, privateMode: Boolean });
defineEmits(['play']);
const slide = ref(0),
  broken = ref(new Set()),
  root = ref();
const artwork = (x) =>
  [x.banner, x.pic].find((url) => url && !broken.value.has(url));
function fitImage({ target }) {
  const ratio = target.naturalWidth / target.naturalHeight;
  target.parentElement.classList.toggle('portrait', ratio < 1.2);
  target.parentElement.classList.toggle('compact', ratio >= 1.2 && target.naturalWidth < 850);
}
const banners = computed(() => {
  const result = [];
  for (const item of props.items) {
    if (artwork(item)) result.push(item);
    if (result.length === 6) break;
  }
  return result;
});
const film = computed(() => banners.value[slide.value] || banners.value[0]);
const neighbor = (delta) =>
  banners.value[
    (slide.value + delta + banners.value.length) % banners.value.length
  ];
const resume = computed(() => !props.privateMode &&
  records.value.find((x) => same(x, film.value) && x.time > 0),
);
let timer,
  hover = false,
  touch = null,
  focused = false;
function schedule() {
  clearTimeout(timer);
  if (hover || focused || touch || document.hidden || banners.value.length < 2)
    return;
  timer = setTimeout(() => {
    if (
      !document.querySelector('.player') &&
      ![...document.querySelectorAll('.el-overlay')].some(
        (x) => x.getClientRects().length,
      ) &&
      root.value?.getBoundingClientRect().bottom > 0
    )
      change(1);
    else schedule();
  }, 6000);
}
function change(delta) {
  const n = banners.value.length;
  if (n) slide.value = (slide.value + delta + n) % n;
  schedule();
}
function pointer(e, inside) {
  if (e.pointerType === 'mouse') {
    hover = inside;
    schedule();
  }
}
function swipe(e) {
  const end = e.changedTouches[0];
  if (touch && end) {
    const dx = touch.clientX - end.clientX;
    if (
      Math.abs(dx) > 42 &&
      Math.abs(dx) > Math.abs(touch.clientY - end.clientY)
    )
      change(dx > 0 ? 1 : -1);
  }
  touch = null;
  schedule();
}
watch(
  () => banners.value.map(keyOf).join('|'),
  () => {
    if (slide.value >= banners.value.length) slide.value = 0;
    schedule();
  },
);
onMounted(() => {
  schedule();
  document.addEventListener('visibilitychange', schedule);
});
onUnmounted(() => {
  clearTimeout(timer);
  document.removeEventListener('visibilitychange', schedule);
});
</script>
<template>
  <section
    v-if="film"
    class="showcase"
    :class="{ solo: banners.length < 2 }"
    ref="root"
    aria-label="近期更新轮播"
    aria-roledescription="轮播"
    @pointerenter="pointer($event, true)"
    @pointerleave="pointer($event, false)"
    @focusin="
      focused = $event.target.matches(':focus-visible');
      schedule();
    "
    @focusout="
      focused = false;
      schedule();
    "
    @touchstart.passive="
      touch = $event.touches[0];
      schedule();
    "
    @touchend="swipe"
    @touchcancel="
      touch = null;
      schedule();
    "
    @keydown.left.prevent="change(-1)"
    @keydown.right.prevent="change(1)"
  >
    <template v-if="banners.length > 1">
      <button
        v-for="delta in [-1, 1]"
        :key="delta"
        class="peek"
        :class="delta < 0 ? 'before' : 'after'"
        :aria-label="(delta < 0 ? '上一部 ' : '下一部 ') + neighbor(delta).name"
        @click="change(delta)"
      >
        <img
          :src="artwork(neighbor(delta))"
          referrerpolicy="no-referrer"
          alt=""
          draggable="false"
        />
        <component :is="delta < 0 ? ChevronLeft : ChevronRight" />
      </button>
    </template>
    <div class="hero">
      <Transition name="cinema"
        ><div class="visual" :key="artwork(film)">
          <img
             :src="artwork(film)"
            fetchpriority="high"
            @load="fitImage"
            referrerpolicy="no-referrer"
            alt=""
            draggable="false"
            @error="broken.add($event.target.getAttribute('src'))"
          /></div
      ></Transition>
      <div class="copy">
        <div class="meta">
          {{ [film.type, film.year, film.area].filter(Boolean).join(' · ') }}
        </div>
        <h1>{{ film.name }}</h1>
        <p>{{ film.remarks }}　{{ film.genre }}</p>
        <div class="actions">
          <el-button
            class="primary"
            type="primary"
            round
            @click="$emit('play', film)"
            ><Play fill="currentColor" />{{
              resume ? '继续播放' : '立即播放'
            }}</el-button
          >
          <el-button v-if="!privateMode" class="secondary" round @click="toggle(film)"
            ><Check v-if="isSaved(film)" /><Plus v-else />{{
              isSaved(film) ? '已追剧' : '追剧'
            }}</el-button
          >
        </div>
      </div>
      <div v-if="banners.length > 1" class="controls">
        <button
          v-for="(x, i) in banners"
          :key="keyOf(x)"
          class="dot"
          :aria-label="'切换至' + x.name"
          :class="{ current: i === slide }"
          @click="change(i - slide)"
        />
      </div>
    </div>
  </section>
</template>
<style scoped>
.showcase {
  display: grid;
  grid-template-columns: 11% minmax(0, 1fr) 11%;
  gap: 1.6%;
  align-items: stretch;
  touch-action: pan-y;
  isolation: isolate;
}
.showcase.solo {
  grid-template-columns: 1fr;
}
.showcase .hero {
  grid-column: 2;
  grid-row: 1;
  border-radius: 15px;
  min-width: 0;
}
.solo .hero {
  grid-column: 1;
}
.peek {
  position: relative;
  overflow: hidden;
  border-radius: 14px;
  isolation: isolate;
  background: #080b0e;
  min-width: 0;
}
.peek.before {
  grid-column: 1;
  grid-row: 1;
}
.peek.after {
  grid-column: 3;
  grid-row: 1;
}
.peek img,
.visual,
.visual img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.peek img {
  z-index: -1;
  opacity: 0.42;
  transition:
    opacity 0.3s,
    transform 0.45s;
}
.peek:hover img {
  opacity: 0.74;
  transform: scale(1.045);
}
.peek svg {
  width: 32px;
  height: 32px;
  background: #0b10167a;
  color: white;
  border-radius: 50%;
  padding: 6px;
}
.visual {
  z-index: -2;
}
.visual img {
  object-position: 50% 28%;
}
.showcase .hero:after {
  background:
    linear-gradient(
      90deg,
      #070d16ec 0%,
      #07101bb5 27%,
      #080e1738 60%,
      transparent 85%
    ),
    linear-gradient(0deg, #050a1399, transparent 50%);
}
.showcase .copy {
  width: 70%;
  max-width: 100%;
}
.showcase .copy p {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.showcase .actions button {
  margin: 0;
  border: 0;
}
.showcase .primary {
  background: var(--green);
  color: #08211b;
}
.showcase .secondary {
  background: #171e29ad;
  color: white;
  box-shadow: inset 0 0 0 1px #ffffff50;
}
.showcase .actions :deep(.el-button span) {
  gap: 6px;
}
.showcase .controls {
  display: flex;
  bottom: 10px;
  right: 20px;
}
.cinema-enter-active,
.cinema-leave-active {
  transition: opacity 0.48s;
}
.cinema-enter-from,
.cinema-leave-to {
  opacity: 0;
}
@media (max-width: 900px) {
  .showcase {
    grid-template-columns: 7% minmax(0, 1fr) 7%;
    gap: 1.5%;
  }
  .showcase .hero {
    height: clamp(215px, 52vw, 300px);
    border-radius: 12px;
    align-items: end;
  }
  .showcase .copy {
    width: 100%;
    padding: 14px 13px 32px;
  }
  .peek {
    border-radius: 8px;
  }
  .peek svg {
    display: none;
  }
  .showcase .hero:after {
    background: linear-gradient(
      0deg,
      #060b14ed 0%,
      #080f1a99 45%,
      transparent 95%
    );
  }
  .showcase .controls {
    inset: auto 0 0;
    justify-content: center;
  }
  .showcase .actions {
    gap: 7px;
    flex-wrap: nowrap;
  }
  .showcase .actions button {
    font-size: 12px;
    padding: 0 12px;
    height: 34px;
    min-height: 34px;
  }
  .showcase h1 {
    font-size: clamp(21px, 5vw, 29px);
  }
  .showcase .meta {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 11px;
  }
}
@media (max-width: 340px) {
  .showcase .actions button {
    padding: 0 6px;
  }
  .showcase .actions svg {
    width: 12px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .cinema-enter-active,
  .cinema-leave-active {
    transition: none;
  }
}

.visual.portrait, .visual.compact {
  background: radial-gradient(ellipse at 68% 35%, #345354, #152431 55%, #0b111c);
}
.visual.portrait img {
  object-fit: contain;
  object-position: center;
}
@media (min-width: 761px) {
  .visual.portrait img {
    left: 49%;
    width: 51%;
    filter: drop-shadow(0 8px 22px #0007);
  }
  .visual.compact img {
    left: 29%;
    width: 71%;
    mask-image: linear-gradient(90deg, transparent, black 32%);
  }
  .showcase .hero:has(.portrait) .copy { width: 57%; }
  .showcase .hero:has(.portrait):after {
    background: linear-gradient(90deg,#08101b99,transparent 63%),linear-gradient(0deg,#040a1444,transparent 24%);
  }
}
</style>

