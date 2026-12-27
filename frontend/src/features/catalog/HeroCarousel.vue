<script setup>
import { ref, computed } from 'vue';
import { Play, Plus, Check, ChevronLeft, ChevronRight } from 'lucide-vue-next';
import { toggle, isSaved } from '@/stores/library';
import featured from './featured.json';
const emit = defineEmits(['play']);
const banners = [
  {
    id: '25907',
    image: '/art/tt0816692.jpg',
    genre: '科幻 · 冒险',
    duration: '2小时49分',
    caption: '爱是唯一可以穿越时间与空间的事物。',
  },
  {
    id: '62155',
    image: '/art/tt15239678.jpg',
    genre: '科幻 · 动作',
    duration: '2小时46分',
    caption: '保罗走入沙漠深处，寻找命运的答案。',
  },
  {
    id: '13410',
    image: '/art/tt0245429.jpg',
    genre: '动画 · 奇幻',
    duration: '2小时5分',
    caption: '穿过隧道，千寻踏入了神明的世界。',
  },
  {
    id: '23624',
    image: '/art/tt1375666.jpg',
    genre: '科幻 · 悬疑',
    duration: '2小时28分',
    caption: '梦境层层交叠，现实的边界逐渐消失。',
  },
]
  .map((b) => ({ ...b, film: featured.find((x) => x.id === b.id) }))
  .filter((b) => b.film);
const slide = ref(0);
const hero = computed(() => banners[slide.value]);
const film = computed(() => hero.value.film);
let start = 0;
function change(n) {
  slide.value = (slide.value + n + banners.length) % banners.length;
}
</script>
<template>
  <section
    v-if="hero"
    class="hero"
    @touchstart="start = $event.touches[0].clientX"
    @touchend="
      Math.abs(start - $event.changedTouches[0].clientX) > 45 &&
      change(start > $event.changedTouches[0].clientX ? 1 : -1)
    "
  >
    <img :key="slide" class="back" :src="hero.image" />
    <div class="copy">
      <div class="meta">
        {{ film.year }}<i />{{ hero.genre }}<i />{{ hero.duration }}
      </div>
      <h1>{{ film.name }}</h1>
      <p>{{ hero.caption }}</p>
      <div class="actions">
        <button class="primary" @click="emit('play', film)">
          <Play fill="currentColor" />立即播放
        </button>
        <button class="secondary" @click="toggle(film)">
          <Check v-if="isSaved(film)" /><Plus v-else />{{
            isSaved(film) ? '已收藏' : '收藏'
          }}
        </button>
      </div>
    </div>
    <div class="controls">
      <button aria-label="上一部" @click="change(-1)">
        <ChevronLeft /></button
      ><button
        v-for="(_, i) in banners"
        :aria-label="'切换至' + banners[i].film.name"
        class="dot"
        :class="{ current: slide === i }"
        @click="slide = i"
      /><button aria-label="下一部" @click="change(1)">
        <ChevronRight />
      </button>
    </div>
  </section>
</template>
