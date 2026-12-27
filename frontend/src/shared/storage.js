import { ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
export function stored(key, value) {
  const data = ref(value);
  try {
    data.value = JSON.parse(localStorage.getItem(key)) ?? value;
  } catch {}
  watch(
    data,
    (v) => {
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {
        ElMessage.error('本机存储空间不足');
      }
    },
    { deep: true },
  );
  return data;
}
