<script setup>
import { computed } from 'vue';
import { install, cancel, progress, installing } from './install';

const percent = computed(() => {
  const { received, total } = progress.value;
  return total ? Math.min(100, Math.floor(((received || 0) * 100) / total)) : null;
});
</script>

<template>
  <div v-if="installing || progress.phase === 'error'" class="update-status" role="status">
    <template v-if="progress.phase === 'download'">
      正在下载 {{ percent == null ? '' : percent + '%' }}
      <progress :value="percent" max="100" />
    </template>
    <template v-else-if="progress.phase === 'verify'">正在校验安装包…</template>
    <template v-else-if="progress.phase === 'restart'">正在重启…</template>
    <template v-else>{{ progress.message }}</template>
  </div>
  <button v-if="progress.phase === 'download'" class="cta cancel-update" @click="cancel">
    取消下载
  </button>
  <button v-else-if="!installing" class="cta install-btn" @click="install">
    {{ progress.phase === 'android' ? '继续安装' : progress.phase === 'error' ? '重试' : '立即更新' }}
  </button>
</template>

<style scoped>
.update-status,
.cancel-update {
  grid-column: 1 / -1;
  text-align: center;
  overflow-wrap: anywhere;
  color: #cbd8dc;
}
.update-status {
  grid-row: 1;
  padding: 10px;
}
progress {
  display: block;
  width: 100%;
  height: 6px;
  margin-top: 8px;
  accent-color: var(--green);
}
</style>
