<script setup>
import { watch } from 'vue';
import { ElDrawer } from 'element-plus';
import {
  MonitorSmartphone,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  FileText,
  Coffee,
  CircleCheck,
  MessageCircleMore,
} from 'lucide-vue-next';
import About from './AboutView.vue';
import Pair from './PairView.vue';
const { drawer, panel } = defineProps(['drawer', 'panel']);
const emit = defineEmits(['close', 'show']);
const close = () => emit('close');
const show = (page) => emit('show', page);
const support = [
  [RefreshCw, '软件更新'],
  [FileText, '源码许可'],
  [Coffee, '赞助'],
  [CircleCheck, '免责声明'],
  [MessageCircleMore, '联系我们'],
];
watch(
  () => panel,
  () => {
    const scroller = document.querySelector('.preferences .el-drawer__body');
    if (scroller) scroller.scrollTop = 0;
  },
);
</script>
<template>
  <ElDrawer
    :model-value="drawer"
    :before-close="close"
    :show-close="false"
    class="preferences"
    :size="panel ? 'min(390px,100vw)' : 'min(340px,90vw)'"
    destroy-on-close
  >
    <template #header="{ titleId }">
      <div class="page-bar">
        <button aria-label="返回" @click="close"><ChevronLeft /></button>
        <h2 :id="titleId">{{ panel || '设置' }}</h2>
      </div>
    </template>
    <Pair v-if="panel === '设备配对'" />
    <About
      v-else-if="panel"
      :page="panel"
      :key="panel"
      @contact="show('联系我们')"
    />
    <template v-else>
      <button class="entry" @click="show('设备配对')">
        <MonitorSmartphone />设备配对<ChevronRight />
      </button>
      <h4>关于与支持</h4>
      <button
        v-for="[icon, name] in support"
        :key="name"
        class="entry"
        @click="show(name)"
      >
        <component :is="icon" />{{ name }}<ChevronRight />
      </button>
    </template>
  </ElDrawer>
</template>
