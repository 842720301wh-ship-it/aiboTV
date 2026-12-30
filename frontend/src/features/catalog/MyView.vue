<script setup>
import {
  downloads,
  job,
  cancelDownload,
  removeDownload,
} from '../player/offline';
import {
  History,
  Bookmark,
  MonitorSmartphone, ShieldCheck,
  Settings2,
} from 'lucide-vue-next';
import PrivacyView from './PrivacyView.vue';
import Pair from '../settings/PairView.vue';
import About from '../settings/AboutView.vue';
import { support } from '../settings/support';
import { sources, disabled, enabled, names, syncing, syncStatus, syncSources } from './config';
import {
  autoNext,
  remember,
  intro,
  outro,
  quality,
  sleepUntil,
} from '@/stores/preferences';
import { computed, ref, onUnmounted } from 'vue';
defineEmits(['go', 'play']);
const section = ref('播放设置');
const content = ref(null);
function selectSection(name) {
  section.value = name;
  content.value.scrollTop = 0;
  window.scrollTo(0, 0);
}
defineExpose({ section });
const detail = computed(() => section.value === '隐私设置' || section.value === '设备配对' || support.some(([, name]) => name === section.value));

const now = ref(Date.now()),
  tick = setInterval(() => (now.value = Date.now()), 1000);
onUnmounted(() => clearInterval(tick));
function flip(s) {
  disabled.value = disabled.value.includes(s)
    ? disabled.value.filter((v) => v !== s)
    : [...disabled.value, s];
}
</script>
<template>
  <section class="personal group" :class="{ detail }">
    <div class="shortcuts">
      <strong class="section-nav">我的</strong>
      <button @click="$emit('go', '观看历史')"><History />观看历史</button
      ><button @click="$emit('go', '追剧')"><Bookmark />我的收藏</button
      ><button :class="{ selected: section === '设备配对' }" @click="selectSection('设备配对')"><MonitorSmartphone />设备配对</button
      >
      <small class="section-nav">应用设置</small>
      <button class="section-nav" v-for="name in ['播放设置','本地缓存','片源管理']"
        :key="name" :class="{selected: section === name}" @click="selectSection(name)">
        <Settings2 />{{ name }}
      </button>
      <button :class="{selected: section === '隐私设置'}" @click="selectSection('隐私设置')"><ShieldCheck />隐私设置</button><small class="support-heading">关于与支持</small>
      <button
        v-for="[icon, name] in support"
        :key="name"
        class="support-link"
        :class="{ selected: section === name }"
        @click="selectSection(name)"
      >
        <component :is="icon" />{{ name }}
      </button>
    </div>
    <div ref="content" class="personal-content">
      <h2 class="section-nav">{{ section }}</h2>
      <template v-if="detail">
        <div class="mobile-title detail-title">
          <button @click="selectSection('播放设置')">‹ 我的</button>
          <h2>{{ section }}</h2>
        </div>
        <PrivacyView v-if="section === '隐私设置'" /><Pair v-else-if="section === '设备配对'" />
        <About v-else :key="section" :page="section" @contact="selectSection('联系我们')" />
      </template>
      <template v-else>
        <h2 class="mobile-title">播放设置</h2>
        <div class="sheet" :class="{inactive: section !== '播放设置'}">
          <label>自动连播<el-switch v-model="autoNext" /></label>
          <label>记住倍速<el-switch v-model="remember" /></label>
          <label
            >跳过片头（秒）<el-input-number
              v-model="intro"
              :min="0"
              :max="300"
              size="small"
          /></label>
          <label
            >跳过片尾（秒）<el-input-number
              v-model="outro"
              :min="0"
              :max="300"
              size="small"
          /></label>
          <label
            >偏好画质<el-select v-model="quality"
              ><el-option :value="0" label="自动" /><el-option
                v-for="n in [480, 720, 1080, 2160]"
                :key="n"
                :value="n"
                :label="n + 'P'" /></el-select
          ></label>
          <label
            >睡眠定时<el-select
              :model-value="sleepUntil > now ? -1 : 0"
              @change="(n) => (sleepUntil = n > 0 ? Date.now() + 60000 * n : 0)"
            >
              <el-option
                v-if="sleepUntil > now"
                disabled
                :value="-1"
                :label="
                  '剩余 ' + Math.ceil((sleepUntil - now) / 60000) + ' 分钟'
                " />
              <el-option :value="0" label="关闭" /><el-option
                v-for="n in [15, 30, 45, 60, 90]"
                :key="n"
                :value="n"
                :label="n + ' 分钟'" /></el-select
          ></label>
        </div>
        <details class="sheet" :open="section === '本地缓存'" :class="{inactive: section !== '本地缓存'}">
          <summary>本地缓存　{{ downloads.length }}</summary>
          <label v-if="job"
            >{{ job.title }}　{{ job.progress }}%
            <button @click="cancelDownload">取消</button></label
          >
          <label v-for="x in downloads" :key="x.key"
            ><button @click="$emit('play', { ...x.item, localKey: x.key })">
              {{ x.item.name }} · {{ x.label }}</button
            ><button @click="removeDownload(x.key)">移除</button></label
          >
          <p v-if="!downloads.length && !job">暂无已缓存的影片</p>
        </details>
        <details class="sheet" :open="section === '片源管理'" :class="{inactive: section !== '片源管理'}">
          <summary>
            片源管理　已启用 {{ enabled().length }} / {{ sources.length }}
          </summary>
          <div class="source-sync">
            <span role="status">{{ syncing ? '正在同步片源…' : syncStatus }}</span>
            <button :disabled="syncing" @click="syncSources">立即同步</button>
          </div>
          <label v-for="s in sources" :key="s"
            >{{ names[s] }}<el-switch
              :model-value="!disabled.includes(s)"
              :disabled="enabled().length === 1 && !disabled.includes(s)"
              @change="flip(s)"
          /></label>
        </details>
      </template>
    </div>
  </section>
</template>

<style scoped>
.source-sync { display:flex; align-items:center; justify-content:space-between; gap:8px; color:#929ba8; font-size:14px; }
.source-sync button { color:#31dcb1; padding:10px 0; flex-shrink:0; }
.source-sync button:disabled { opacity:.5; }
</style>


