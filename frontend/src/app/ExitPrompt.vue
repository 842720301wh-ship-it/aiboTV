<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { Minimize2 } from 'lucide-vue-next';
const open = ref(false);
const host = window.chrome?.webview;
function ask(e) {
  if (e.data === 'close-request') open.value = true;
}
function choose(action) {
  open.value = false;
  if (action === 'tray' || action === 'exit')
    document.querySelector('video')?.pause();
  host?.postMessage(action);
}
onMounted(() => {
  host?.addEventListener('message', ask);
  host?.postMessage('ready');
});
onUnmounted(() => host?.removeEventListener('message', ask));
</script>
<template>
  <el-dialog
    class="exit-dialog"
    modal-class="exit-mask"
    v-model="open"
    width="min(356px,92vw)"
    align-center
    :z-index="6000"
    :before-close="() => choose('cancel')"
    destroy-on-close
  >
    <template #header
      ><div class="exit-header">
        <img src="/logo.svg" alt="" />关闭看剧吧
      </div></template
    >
    <p>最小化到托盘后，已配对的设备仍可同步观看记录。退出程序将停止同步。</p>
    <template #footer
      ><el-button @click="choose('exit')">退出程序</el-button
      ><el-button type="primary" @click="choose('tray')"
        ><Minimize2 />最小化到托盘</el-button
      ></template
    >
  </el-dialog>
</template>
<style>
.exit-mask {
  background: #03070bc2;
  backdrop-filter: blur(5px);
}
.el-dialog.exit-dialog {
  border: 1px solid #ffffff18;
  background: #191e24;
  color: #f5f7fa;
  border-radius: 18px;
  box-shadow: 0 24px 80px #0008;
  padding: 24px;
}
.exit-header {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 17px;
  font-weight: 600;
}
.exit-header img {
  width: 28px;
}
.exit-dialog p {
  font-size: 13px;
  color: #abb5c2;
  margin: 0;
  line-height: 1.8;
}
.exit-dialog .el-dialog__footer {
  display: flex;
  padding-top: 22px;
}
.exit-dialog .el-button {
  height: 36px;
  flex: 1;
  border-radius: 9px;
  font-size: 13px;
}
.exit-dialog .el-button--primary {
  flex: 1.4;
  color: #031d16;
  font-weight: 600;
}
.exit-dialog .el-button svg {
  width: 16px;
  margin-right: 6px;
}
</style>
