<script setup>
import ExitPrompt from './app/ExitPrompt.vue';
import { ref, computed } from 'vue';
import { kind, same } from './features/catalog/identity';
const library = ref();
const catalogTab = ref('首页');
import UpdatePrompt from './features/settings/UpdatePrompt.vue';
import CatalogView from './features/catalog/CatalogView.vue';
import PlayerView from './features/player/PlayerView.vue';
import { useNavigation } from './app/useNavigation';
import { useSync, incoming } from './stores/sync';
useSync();
const { active, open, close } = useNavigation();
const related = computed(() =>
  active.value && (active.value.channelId || active.value.src !== 'r18')
    ? (library.value?.list || [])
        .filter(
          (x) =>
            !same(active.value, x) && (active.value.channelId
              ? x.categories?.some(tag => active.value.categories.includes(tag))
              : !x.channelId && kind(x.type) === kind(active.value.type)),
        )
        .slice(0, 6)
    : [],
);
import { records } from '@/stores/library';
import { catalog } from '@/api';
import { ElMessage } from 'element-plus';
async function accept() {
  const request = incoming.value;
  incoming.value = null;
  try {
    const item =
      records.value.find((x) => x.src === request.src && x.id === request.id) ||
      (await catalog({ src: request.src, ids: request.id })).items[0];
    if (!item) throw Error();
    const { lines, actor, intro, ...film } = item;
    if (active.value) active.value = film;
    else open(film);
  } catch {
    ElMessage.error('无法打开手机发送的影片');
  }
}
</script>
<template>
  <KeepAlive :max="2">
    <CatalogView
      :key="catalogTab"
      :initial-page="catalogTab"
      @switch-tab="catalogTab = $event"
      ref="library"
      @play="open"
    />
  </KeepAlive>
  <PlayerView
    :key="active?.src + active?.id"
    :related="related"
    @choose="active = $event"
    v-if="active"
    :item="active"
    @close="close"
  />
  <UpdatePrompt :blocked="!!active" :viewing="library?.section === '软件更新'" />
  <div class="handoff" v-if="incoming">
    <span>手机请求播放 · {{ incoming.name }}</span
    ><button @click="incoming = null">忽略</button
    ><button class="on" @click="accept">接收播放</button>
  </div>
  <ExitPrompt />
</template>
