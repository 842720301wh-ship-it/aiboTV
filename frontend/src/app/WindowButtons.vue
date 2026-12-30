<script setup>
import { Minus, Square, Copy, X } from 'lucide-vue-next';
import { ref, onUnmounted } from 'vue';
const host = navigator.userAgent.includes('KanjubaDesktop') && window.chrome?.webview;
const maximized = ref(false);
function update({data}) {
  if (data === 'maximized' || data === 'normal') maximized.value = data === 'maximized';
}
if (host) {
  host.addEventListener('message', update);
  host.postMessage('window-state');
  onUnmounted(() => host.removeEventListener('message', update));
}
</script>
<template>
  <div class="window-buttons" v-if="host">
    <button title="最小化" @click="host.postMessage('minimize')"><Minus /></button>
    <button :title="maximized ? '还原' : '最大化'" @click="host.postMessage('maximize')">
      <Copy v-if="maximized" /><Square v-else />
    </button>
    <button title="关闭" @click="host.postMessage('close')"><X /></button>
  </div>
</template>
