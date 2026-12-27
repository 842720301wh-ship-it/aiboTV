<script setup>
import { Play, X } from 'lucide-vue-next';
import { keyOf, toggle, removeRecord } from '@/stores/library';
import { clock } from '@/shared/time';
defineProps(['items', 'page', 'shelf']);
const emit = defineEmits(['play']);
function fallback(e) {
  e.target.src = '/logo.svg';
  e.target.classList.add('missing');
}
</script>
<template>
  <div class="grid">
    <article v-for="x in items" :key="keyOf(x)">
      <button class="card" @click="emit('play', x)">
        <div class="poster">
          <img
            :src="x.pic || '/logo.svg'"
            loading="lazy"
            referrerpolicy="no-referrer"
            @error.once="fallback"
          /><span>{{
            page === '观看历史'
              ? x.label + ' ' + clock(x.time)
              : x.remarks === '正片'
                ? x.year
                : x.remarks.replace(/^第(\d+)集完结$/, '全$1集')
          }}</span>
          <div class="hover"><Play fill="currentColor" /></div>
        </div>
        <strong>{{ x.name }}</strong
        ><small>{{ x.year }} · {{ x.type }}</small>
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
