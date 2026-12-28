<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
const emit = defineEmits(['scan', 'close', 'error']);
const video = ref();
let stream, timer, stopped = false;
function stop() {
  stopped = true;
  clearTimeout(timer);
  stream?.getTracks().forEach((track) => track.stop());
}
onUnmounted(stop);
onMounted(async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 960 } },
    });
    if (stopped) return stop();
    const camera = video.value;
    camera.srcObject = stream;
    await camera.play();
    const { default: decode } = await import('jsqr');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    function frame() {
      if (stopped) return;
      const size = Math.min(camera.videoWidth, camera.videoHeight);
      if (size && camera.readyState >= 2) {
        const n = Math.min(600, size);
        canvas.width = canvas.height = n;
        ctx.drawImage(camera, (camera.videoWidth-size)/2, (camera.videoHeight-size)/2, size, size, 0, 0, n, n);
        const hit = decode(ctx.getImageData(0, 0, n, n).data, n, n);
        if (hit) {
          stop();
          emit('scan', hit.data);
          return;
        }
      }
      timer = setTimeout(frame, 180);
    }
    frame();
  } catch {
    if (!stopped) emit('error');
    stop();
  }
});
</script>
<template>
  <video ref="video" muted playsinline style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:14px"></video>
  <button class="link" @click="emit('close')">取消扫码</button>
</template>
