<script setup>
import { ref } from 'vue';
import { Download, MonitorPlay, X } from 'lucide-vue-next';
import { ElMessage } from 'element-plus';
import { mobile } from '@/shared/platform';
import { peer, sendPlayback } from '@/stores/sync';
import { job, saveEpisode, cancelDownload } from './offline';
const props = defineProps(['item', 'episode', 'video', 'record']);
const sending = ref(false);
async function save() {
  try {
    await saveEpisode(props.item, props.episode);
    ElMessage.success('已保存到「我的 · 本地缓存」');
  } catch (e) {
    ElMessage.warning(e.message);
  }
}
async function cast() {
  props.video.pause();
  props.record(true);
  sending.value = true;
  try {
    await sendPlayback(props.item);
    ElMessage.success('请在电脑端确认播放');
  } catch {
    ElMessage.error('发送失败，请检查配对连接');
  } finally {
    sending.value = false;
  }
}
</script>
<template>
  <div class="transfer">
    <button v-if="job" @click="cancelDownload">
      <X />取消缓存 {{ job.progress }}%
    </button>
    <button v-else @click="save"><Download />缓存本集</button>
    <button v-if="mobile && peer" :disabled="sending" @click="cast">
      <MonitorPlay />投到电脑
    </button>
  </div>
</template>
<style scoped>
.transfer {
  display: flex;
  gap: 20px;
  margin: 14px 0;
}
.transfer button {
  font-size: 13px;
  color: #c1cbd3;
  min-height: 34px;
}
.transfer svg {
  width: 17px;
}
</style>
