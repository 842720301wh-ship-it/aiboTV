<script setup>
import UpdateAction from './UpdateAction.vue';
import { installing } from './install';
import { ref, watch, onMounted, onUnmounted } from 'vue';
import { ElDialog } from 'element-plus';
import { ArrowUpCircle } from 'lucide-vue-next';
import 'element-plus/theme-chalk/el-dialog.css';
import { check, version, asset, release } from './updates';
import { compareVersions, repo } from './release';

const props = defineProps({ blocked: Boolean, viewing: Boolean });
const ready = ref(false);
const visible = ref(false);
let viewed = false;
function onBack() {
  if (visible.value && installing.value) {
    history.pushState({ update: true }, '', '#update');
    return;
  }
  visible.value = false;
}
function dismiss() {
  if (!visible.value || installing.value) return;
  visible.value = false;
  if (history.state?.update) history.back();
}
watch(
  () => [ready.value, props.blocked, props.viewing],
  () => {
    if (props.viewing) viewed = true;
    if (!ready.value || props.blocked || viewed) return;
    viewed = true;
    history.pushState({ update: true }, '', '#update');
    visible.value = true;
  },
);
onMounted(async () => {
  window.addEventListener('popstate', onBack);
  const data = await check(true);
  const latest = data?.release;
  if (!latest || data.stale || latest.prerelease || latest.draft) return;
  ready.value = compareVersions(latest.tag_name, version) === 1;
});
onUnmounted(() => window.removeEventListener('popstate', onBack));
</script>

<template>
  <ElDialog
    :model-value="visible"
    class="update-prompt"
    width="min(360px,90vw)"
    title="发现新版本"
    :show-close="false"
    :before-close="dismiss"
    align-center
    destroy-on-close
  >
    <template #header="{ titleId }">
      <div class="update-title">
        <ArrowUpCircle />
        <h2 :id="titleId">发现新版本</h2>
      </div>
    </template>
    <template v-if="release">
      <div class="versions">
        v{{ version }}　→　<b>{{ release.tag_name }}</b>
      </div>
      <div class="changelog" v-if="release.body?.trim()">
        {{ release.body.trim() }}
      </div>
    </template>
    <template #footer>
      <button v-if="!installing" @click="dismiss">稍后再说</button>
      <UpdateAction v-if="asset" />
      <a
        v-else
        :href="repo + '/releases/latest'"
        target="_blank"
        rel="noopener noreferrer"
        @click="dismiss"
        >查看发布</a
      >
    </template>
  </ElDialog>
</template>

<style>
.update-prompt.el-dialog {
  --el-dialog-padding-primary: 22px;
  --el-dialog-border-radius: 18px;
  --el-dialog-bg-color: #171c1f;
  max-height: 90vh;
  overflow: auto;
}
.update-prompt .update-title {
  display: flex;
  align-items: center;
  gap: 10px;
}
.update-title svg {
  color: var(--green);
  width: 26px;
  height: 26px;
}
.update-title h2 {
  font-size: 19px;
}
.update-prompt .versions {
  color: #b7c6cb;
}
.versions b {
  color: var(--green);
}
.update-prompt .changelog {
  margin-top: 14px;
  max-height: 32vh;
  line-height: 1.7;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: #d7dee0;
}
.update-prompt .el-dialog__footer {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  padding-top: 22px;
}
.update-prompt .el-dialog__footer > * {
  display: grid;
  place-items: center;
  min-height: 44px;
  background: #ffffff0b;
  border-radius: 12px;
  font-size: 15px;
}
.update-prompt .el-dialog__footer :is(a, .install-btn) {
  text-decoration: none;
  background: var(--green);
  color: #09261e;
  font-weight: 600;
}
</style>
