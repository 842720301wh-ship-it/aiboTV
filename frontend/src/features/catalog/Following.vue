<script setup>
import { ref, computed, onUnmounted } from 'vue';
import { saved, records, toggle, keyOf } from '@/stores/library';
import { catalog } from '@/api';
import { same } from './identity';
import { clock } from '@/shared/time';
import { X, Play } from 'lucide-vue-next';
defineEmits(['play']);
const tab = ref('在追'),
  fresh = ref({}),
  pending = ref(0),
  failed = ref(0),
  day = ref('');
const ctrl = new AbortController();
onUnmounted(() => ctrl.abort());
async function refresh() {
  const queue = [...saved.value];
  pending.value = queue.length;
  failed.value = 0;
  async function worker() {
    while (queue.length && !ctrl.signal.aborted) {
      const x = queue.shift();
      try {
        const { items } = await catalog({ src: x.src, ids: x.id }, ctrl.signal);
        if (!items.length) throw Error();
        const { lines, intro, actor, ...meta } = items[0];
        fresh.value[keyOf(x)] = meta;
      } catch {
        failed.value++;
      } finally {
        pending.value--;
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
}
refresh();
const all = computed(() =>
  saved.value.map((x) => {
    const film = { ...x, ...fresh.value[keyOf(x)] },
      r = records.value.find((y) => same(x, y));
    return {
      film,
      r,
      done: r?.completed && r.index + 1 >= film.count,
      date: film.updated?.slice(0, 10),
      newer: film.count > (r?.count || x.count),
    };
  }),
);
const dates = computed(() =>
  [...new Set(all.value.map((x) => x.date).filter(Boolean))].sort().reverse(),
);
const rows = computed(() =>
  all.value.filter((x) =>
    tab.value === '更新日历'
      ? x.date === (day.value || dates.value[0])
      : tab.value === '已看完'
        ? x.done
        : !x.done,
  ),
);
</script>
<template>
  <div class="rail">
    <button
      v-for="p in ['在追', '已看完', '更新日历']"
      :class="{ on: p === tab }"
      @click="tab = p"
    >
      {{ p }}</button
    ><button :disabled="!!pending" @click="refresh">
      {{ pending ? '检查中' : '刷新' }}
    </button>
  </div>
  <p v-if="failed">{{ failed }} 部未能刷新，保留上次记录</p>
  <template v-if="tab === '更新日历'"
    ><small>按片源实际更新时间显示</small>
    <div class="rail">
      <button
        v-for="d in dates"
        :class="{ on: d === (day || dates[0]) }"
        @click="day = d"
      >
        {{ d }}
      </button>
    </div></template
  >
  <div v-for="{ film, r, newer } in rows" :key="keyOf(film)" class="follow">
    <img :src="film.pic" referrerpolicy="no-referrer" /><button
      @click="$emit('play', film)"
    >
      <b>{{ film.name }}</b
      ><small>{{ newer ? '有更新 · ' : '' }}{{ film.remarks }}</small
      ><small v-if="r"
        >{{ r.label }} · {{ r.completed ? '已看完' : clock(r.time) }}</small
      ><progress
        v-if="r?.duration"
        :value="r.completed ? r.duration : r.time"
        :max="r.duration"
      /></button
    ><button class="on" @click="$emit('play', film)">
      <Play />{{ r?.time ? '续播' : '播放' }}</button
    ><button aria-label="取消追剧" @click="toggle(film)"><X /></button>
  </div>
  <div v-if="!rows.length" class="state">
    暂无{{ tab === '更新日历' ? '更新记录' : tab + '的影片' }}
  </div>
</template>
