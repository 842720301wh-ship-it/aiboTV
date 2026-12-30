<script setup>
import { Play, X } from 'lucide-vue-next';
import { keyOf, toggle, removeRecord } from '@/stores/library';
import { clock } from '@/shared/time';
import { usePosterWindow } from './usePosterWindow';
const props = defineProps(['items', 'page', 'shelf']);
const { grid, visible, range } = usePosterWindow(props);
const emit = defineEmits(['play']);
function fitCover(img, item) {
  // Landscape channel artwork pairs the back and front covers side by side.
  if (item.channelId && img.naturalWidth > img.naturalHeight && !img.classList.contains('missing'))
    img.classList.add('front-cover');
}
function fallback(e, x) {
  if (x.fallback) { e.target.src = x.fallback; return; }
  e.target.src = '/logo.svg';
  e.target.classList.add('missing');
}
</script>
<template>
  <div class="grid" ref="grid" :style="range?.padding">
    <article
      v-for="x in visible"
      :key="keyOf(x)"
      v-memo="[x, page, shelf, x.pic, x.label, x.time, x.remarks, Object.keys(x.refs || {}).length]"
    >
      <button class="card" @click="emit('play', x)">
        <div class="poster" :class="{ 'channel-poster': x.channelId }">
          <img
            :key="x.pic"
            :crossorigin="x.channelId ? 'anonymous' : undefined"
            :src="x.pic || '/logo.svg'"
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            @load="fitCover($event.target, x)"
            @error.once="fallback($event, x)"
          /><span>{{
            page === '观看历史' || page === '继续观看'
              ? x.label + ' ' + clock(x.time)
              : x.remarks === '正片'
                ? x.year
                : x.remarks.replace(/^第(\d+)集完结$/, '全$1集')
          }}</span>
          <progress
            v-if="page === '继续观看' && x.duration"
            :max="x.duration"
            :value="x.time"
          />
          <div class="hover"><Play fill="currentColor" /></div>
        </div>
        <strong>{{ x.name }}</strong
        ><small>{{
          [
            x.year,
            x.type,
            Object.keys(x.refs || {}).length > 1
              ? Object.keys(x.refs).length + ' 个片源'
              : '',
          ]
            .filter(Boolean)
            .join(' · ')
        }}</small
        ><small v-if="page === '搜索'" class="origin">{{
          Object.keys(x.refs || {}).join(' · ')
        }}</small>
      </button>
      <button
        class="remove"
        v-if="shelf"
        title="移除"
        @click="page === '我的收藏' ? toggle(x) : removeRecord(x)"
      >
        <X />
      </button>
    </article>
  </div>
</template>

