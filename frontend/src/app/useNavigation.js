import { ref, watch, onUnmounted } from 'vue';
export function useNavigation() {
  const active = ref(null);
  function close() {
    history.back();
  }
  function open(x) {
    active.value = x;
    history.pushState({}, '', '#play');
  }
  const onBack = () => {
    active.value = null;
  };
  watch(active, (x) => (document.body.style.overflow = x ? 'hidden' : ''));

  window.addEventListener('popstate', onBack);
  onUnmounted(() => window.removeEventListener('popstate', onBack));
  return { active, open, close };
}
